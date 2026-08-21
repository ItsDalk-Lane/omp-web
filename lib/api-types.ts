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
