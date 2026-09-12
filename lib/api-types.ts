import type { SessionInfo } from "./types";
import type { UserToolSlot } from "./tool-presets";

export interface SuccessResponse {
  success: boolean;
}

export interface SessionsResponse {
  sessions: SessionInfo[];
  runningSessionIds?: string[];
}

export interface DeleteSessionsResponse {
  ok: boolean;
  deletedIds: string[];
}

export interface HomeResponse {
  home: string;
}

export interface CwdValidateResponse {
  success: boolean;
  cwd: string;
}

export interface DefaultCwdResponse {
  cwd: string;
}

export interface AppSettingsResponse {
  defaultCwd: string | null;
  userToolSlots: UserToolSlot[] | null;
  defaultToolSlotId: string | null;
  taskAgentModelOverrides: Record<string, string> | null;
}

export interface CwdQuickLink {
  name: string;
  path: string;
}

export interface CwdQuickLinksResponse {
  places: CwdQuickLink[];
  recents: string[];
}

export interface CwdMkdirResponse {
  cwd: string;
}

export interface CwdSystemPickResponse {
  cancelled: boolean;
  cwd: string | null;
}

export interface WorktreeEntry {
  path: string;
  branch: string | null;
  isMain: boolean;
}

export interface WorktreesResponse {
  projectRoot: string;
  isGit: boolean;
  isTopLevel: boolean;
  worktrees: WorktreeEntry[];
}

export interface CreateWorktreeResponse {
  path: string;
  branch: string | null;
}

export interface WorktreeDeleteErrorResponse {
  error?: string;
  dirty?: boolean;
}

// ─── Models config (provider management) ───

export type ProviderAuthMode = "apiKey" | "none" | "oauth";
export type ProviderApi =
  | "openai-completions"
  | "openai-responses"
  | "openai-codex-responses"
  | "azure-openai-responses"
  | "anthropic-messages"
  | "bedrock-converse-stream"
  | "google-generative-ai"
  | "google-gemini-cli"
  | "google-vertex";

export interface ProviderModelPayload {
  id: string;
  name?: string;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  input?: ("text" | "image")[];
  supportsTools?: boolean;
  cost?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
  };
}

export interface ProviderConfigPayload {
  /** Form payloads carry the name; document values are keyed by name instead. */
  name?: string;
  baseUrl?: string;
  api?: ProviderApi;
  auth?: ProviderAuthMode;
  headers?: Record<string, string>;
  discovery?: { type: string };
  disableStrictTools?: boolean;
  transport?: "pi-native";
  models?: ProviderModelPayload[];
}

export interface ProviderSummaryResponse {
  name: string;
  baseUrl?: string;
  api?: string;
  auth?: ProviderAuthMode;
  hasApiKey: boolean;
  discovery?: { type: string };
  models: ProviderModelPayload[];
  modelCount: number;
  isBuiltin: boolean;
  /** Built-in catalog display name (e.g. "DeepSeek"). */
  label?: string;
  /** Built-in bundled default model id. */
  defaultModel?: string;
  /** Env vars the built-in provider reads its key from. */
  envVars?: string[];
  /** True when the provider needs OAuth / cloud creds managed by the omp CLI. */
  cliManaged?: boolean;
  /** Backing of the active credential: stored in agent.db vs environment var. */
  authSource?: "stored" | "env";
  /** omp probes this provider's localhost port automatically. */
  localAutoDetect?: boolean;
  /** Excluded via the official disabledProviders setting. */
  providerDisabled?: boolean;
  /** Server exposes a standard GET /models listing usable as live discovery. */
  discoveryCapable?: boolean;
  /** pi-web snapshot fetch applies (OpenAI-compatible, credential-based). */
  snapshotCapable?: boolean;
  credentialSource?: string;
}

export interface ModelsConfigResponse {
  /** The raw user providers document (models.yml minus inline key values). */
  document: { providers: Record<string, ProviderConfigPayload> };
  providers: ProviderSummaryResponse[];
  defaultModel: { provider: string; modelId: string } | null;
  /** omp `enabledModels` selector-scope patterns; null/empty = show all. */
  enabledPatterns: string[] | null;
  modelsConfigPath: string;
}

export interface SaveModelsConfigRequest {
  /** The COMPLETE desired providers document. Absent names are deleted. */
  document: { providers: Record<string, ProviderConfigPayload> };
  /** Plaintext keys saved/rotated this request (agent.db first, then yml mirror). */
  apiKeys?: Record<string, string>;
  /** Provider credentials removed this request. */
  removeApiKeys?: string[];
}

export interface SelectorModelInfo {
  provider: string;
  id: string;
  name?: string;
  reasoning?: boolean;
  input?: ("text" | "image")[];
  contextWindow?: number;
}

export interface EnabledModelsResponse {
  /** Every model available before scoping — the visibility editor's rows. */
  allModels?: SelectorModelInfo[];
  patterns: string[] | null;
  warnings?: string[];
}

export interface TestConnectionRequest {
  baseUrl: string;
  api: ProviderApi;
  apiKey?: string;
  auth?: ProviderAuthMode;
  headers?: Record<string, string>;
}

export interface TestConnectionResponse {
  ok: boolean;
  status?: number;
  error?: string;
  models?: string[];
  latencyMs?: number;
}
