import type { AgentSessionLike, ToolInfo } from "../../pi-types";
import { applyThinkingLevelPatch } from "./compatibility/patches.ts";

export interface PiRuntimeState {
  sessionId: string;
  sessionFile: string;
  isStreaming: boolean;
  isPromptRunning: boolean;
  isBashRunning: boolean;
  isCompacting: boolean;
  autoCompactionEnabled: boolean;
  autoRetryEnabled: boolean;
  model: { id: string; provider: string } | undefined;
  pendingMessageCount: number;
  queuedMessages: { steering: string[]; followUp: string[] };
  contextUsage: { percent: number | null; contextWindow: number; tokens: number | null } | null;
  systemPrompt: string;
  thinkingLevel: string;
}

export class PiRuntimeAdapter {
  private readonly session: AgentSessionLike;

  constructor(session: AgentSessionLike) {
    this.session = session;
  }

  getState(promptRunning: boolean): PiRuntimeState {
    const model = this.session.model;
    const contextUsage = this.session.getContextUsage();
    // omp 的 AgentState.systemPrompt 是 string[]（pi 0.82.1 是 string）。
    // UI 侧需要单值用于展示/比较，这里 join 成字符串。
    const systemPromptParts = this.session.agent.state?.systemPrompt;
    return {
      sessionId: this.session.sessionId,
      sessionFile: this.session.sessionFile ?? "",
      isStreaming: this.session.isStreaming,
      isPromptRunning: promptRunning,
      isBashRunning: this.session.isBashRunning,
      isCompacting: this.session.isCompacting,
      autoCompactionEnabled: this.session.autoCompactionEnabled,
      autoRetryEnabled: this.session.autoRetryEnabled,
      model: model ? { id: model.id, provider: model.provider } : undefined,
      pendingMessageCount: this.session.pendingMessageCount,
      // omp 把 pi 的 getSteeringMessages()/getFollowUpMessages() 合并成单个
      // getQueuedMessages()，返回 { steering, followUp } 两个 readonly string[]。
      queuedMessages: (() => {
        const queued = this.session.getQueuedMessages();
        return {
          steering: [...queued.steering],
          followUp: [...queued.followUp],
        };
      })(),
      contextUsage: contextUsage
        ? { percent: contextUsage.percent, contextWindow: contextUsage.contextWindow, tokens: contextUsage.tokens }
        : null,
      systemPrompt: Array.isArray(systemPromptParts) ? systemPromptParts.join("\n") : (systemPromptParts ?? ""),
      thinkingLevel: this.resolveThinkingLevel(),
    };
  }

  /**
   * omp 暴露了 thinkingLevel / configuredThinkingLevel() 两个公开 getter。
   * configuredThinkingLevel() 返回用户配置的值（含 "auto"），thinkingLevel
   * 返回实际解析后的 Effort。优先用 resolved 值，回退到 agent.state.thinkingLevel
   *（pi 时代路径，作为 deepseek 兼容 patch 的读取面）。
   */
  private resolveThinkingLevel(): string {
    const stateLevel = this.session.agent.state?.thinkingLevel;
    return stateLevel ?? "off";
  }

  setThinkingLevel(level: string): void {
    this.session.setThinkingLevel(level);
    applyThinkingLevelPatch(this.session, level);
  }

  setTools(toolNames: string[]): void {
    void this.session.setActiveToolsByName(toolNames);
  }

  getTools(): Array<ToolInfo & { active: boolean }> {
    const all: ToolInfo[] = this.session.getAllTools();
    const active = new Set<string>(this.session.getActiveToolNames());
    return all.map((tool) => ({
      name: tool.name,
      description: tool.description,
      active: active.has(tool.name),
    }));
  }
}
