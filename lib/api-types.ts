import type { SessionInfo } from "./types";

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

export interface ProjectTrustStatus {
  requiresTrust: boolean;
  trusted: boolean;
}

export interface OAuthProviderInfo {
  id: string;
  name: string;
  usesCallbackServer: boolean;
  loggedIn: boolean;
}

export interface ApiKeyProviderInfo {
  id: string;
  displayName: string;
  configured: boolean;
  source?: string;
  modelCount: number;
}

export interface OAuthProvidersResponse {
  providers: OAuthProviderInfo[];
}

export interface ApiKeyProvidersResponse {
  providers: ApiKeyProviderInfo[];
}

export interface AuthActionResponse {
  ok?: boolean;
  success?: boolean;
  provider?: string;
}

export interface ModelTestResponse {
  ok?: boolean;
  error?: string;
  latencyMs?: number;
  status?: number;
  responseText?: string;
}
