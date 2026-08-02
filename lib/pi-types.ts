// 与 oh-my-pi (omp) SDK 对齐的本地结构化契约。
// omp 的 AgentSession 表面与 pi 0.82.1 有多处不同：
//   - Settings 取代 SettingsManager（settingsManager 仍作 legacy 别名，但本层统一用 Settings）
//   - ModelRegistry 取代 modelRuntime，方法名 getAll/getAvailable/find
//   - skills 直接挂在 session 上（session.skills），不再走 resourceLoader.getSkills()
//   - agent.state.systemPrompt 是 string[]（omp AgentState）
//   - 新增 getAvailableThinkingLevels()
//   - fork() 返回 Promise<boolean>，原地改 sessionId
import type {
  AgentSessionEvent,
  SessionManager,
  Settings,
  ModelRegistry,
  PromptTemplate,
  Skill,
} from "@oh-my-pi/pi-coding-agent";

// omp 的 Model / Effort 类型经 @oh-my-pi/pi-catalog 透传，主 barrel 未直接
// re-export。pi-web 在适配层只用最小子集（id/provider/thinking levels），这里
// 定义本地结构化别名，避免强拉 pi-catalog 作为直接依赖。
export type Effort = string;

export interface ContextUsage {
  percent: number | null;
  contextWindow: number;
  tokens: number | null;
}

export interface ModelLike {
  id: string;
  provider: string;
}

export interface ToolInfo {
  name: string;
  description: string;
}

export interface NavigateTreeResult {
  editorText?: string;
  cancelled: boolean;
  aborted?: boolean;
}

export interface SessionStatsInfo {
  sessionFile?: string;
  sessionId: string;
  sessionName?: string;
  userMessages: number;
  assistantMessages: number;
  toolCalls: number;
  toolResults: number;
  totalMessages: number;
  tokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
  };
  cost: number;
  contextUsage?: ContextUsage;
}

interface PromptTemplateLike {
  name: string;
  description?: string;
  sourceInfo?: unknown;
}

interface SkillLike {
  name: string;
  description?: string;
  sourceInfo?: unknown;
}

// omp AgentState.systemPrompt 是 string[]；其余字段在适配层按需读取。
interface AgentStateLike {
  systemPrompt: string[];
  thinkingLevel?: string;
  messages: Array<{ role: string; content: string | Array<{ type: string; text?: string }> }>;
}

export interface AgentSessionLike {
  readonly sessionId: string;
  readonly sessionFile: string | undefined;
  readonly isStreaming: boolean;
  readonly isCompacting: boolean;
  readonly autoCompactionEnabled: boolean;
  readonly autoRetryEnabled: boolean;
  readonly model: ModelLike | undefined;
  readonly modelRegistry: ModelRegistry;
  readonly sessionManager: SessionManager;
  readonly settings: Settings;
  readonly agent: { state: AgentStateLike };
  readonly promptTemplates: readonly PromptTemplateLike[];
  readonly skills: readonly SkillLike[];

  reload(): Promise<void>;
  subscribe(listener: (event: AgentSessionEvent) => void): () => void;
  prompt(text: string, options?: {
    images?: Array<{ type: "image"; data: string; mimeType: string }>;
    streamingBehavior?: "steer" | "followUp";
    source?: "interactive" | "rpc";
  }): Promise<void>;
  abort(): Promise<void>;
  executeBash(command: string, onChunk?: (chunk: string) => void, options?: { excludeFromContext?: boolean }): Promise<{ output: string; exitCode?: number; cancelled?: boolean; truncated?: boolean; fullOutputPath?: string }>;
  abortBash(): void;
  readonly isBashRunning: boolean;
  setModel(model: ModelLike): Promise<void>;
  navigateTree(targetId: string, options?: { summarize?: boolean }): Promise<NavigateTreeResult>;
  fork(): Promise<boolean>;
  branch(entryId: string): Promise<{ selectedText?: string; cancelled: boolean }>;
  setThinkingLevel(level: string): void;
  getAvailableThinkingLevels(): ReadonlyArray<Effort>;
  compact(customInstructions?: string): Promise<unknown>;
  setSessionName(name: string, source?: "auto" | "user"): Promise<boolean>;
  generateTitle(firstMessage: string): Promise<string | null>;
  getSessionStats(): Omit<SessionStatsInfo, "sessionName">;
  getLastAssistantText(): string | undefined;
  setAutoCompactionEnabled(enabled: boolean): void;
  setAutoRetryEnabled(enabled: boolean): void;
  steer(text: string, images?: Array<{ type: "image"; data: string; mimeType: string }>): Promise<void>;
  followUp(text: string, images?: Array<{ type: "image"; data: string; mimeType: string }>): Promise<void>;
  readonly pendingMessageCount: number;
  // omp 合并了 pi 的 getSteeringMessages()/getFollowUpMessages() 为单个方法。
  getQueuedMessages(): { steering: readonly string[]; followUp: readonly string[] };
  clearQueue(): { steering: string[]; followUp: string[] };
  getAllTools(): ToolInfo[];
  getActiveToolNames(): string[];
  setActiveToolsByName(names: string[]): Promise<void>;
  abortCompaction(): void;
  getContextUsage(): ContextUsage | undefined;
}

// 导出 omp 类型别名，供调用方按需引用而无需重复 import SDK。
export type {
  AgentSessionEvent,
  SessionManager,
  Settings,
  ModelRegistry,
  PromptTemplate,
  Skill,
};
