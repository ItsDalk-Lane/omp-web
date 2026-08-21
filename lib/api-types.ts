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
  name: string;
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
  credentialSource?: string;
}

export interface ModelsConfigResponse {
  providers: ProviderSummaryResponse[];
  defaultModel: { provider: string; modelId: string } | null;
  modelsConfigPath: string;
}

export interface UpsertProviderRequest {
  config: ProviderConfigPayload;
  apiKey?: string;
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
