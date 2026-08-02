import {
  SessionManager,
  listAllSessions as ompListAllSessions,
  getAgentDir,
} from "@oh-my-pi/pi-coding-agent";
import { closeSync, openSync, readSync } from "fs";
import { normalize as normalizePath } from "path";
import type { AgentMessage, SessionEntry, SessionHeader, SessionInfo, SessionContext } from "./types";
import { normalizeToolCalls } from "./normalize";
import { sessionPathKey } from "./session-path";
import { resolveProject, type ProjectInfo } from "./worktree";

export { getAgentDir };

async function loadAllSessions(): Promise<SessionInfo[]> {
  // omp 的 SessionInfo 把 pi 的 `name` 重命名为 `title`（可选），并新增 size/
  // allMessagesText/status。listAllSessions 是独立函数（pi 0.82.1 是
  // SessionManager.listAll 静态方法）。
  const ompSessions = await ompListAllSessions();
  const pathToId = new Map<string, string>();
  for (const s of ompSessions) pathToId.set(sessionPathKey(s.path), s.id);

  // Resolve each unique cwd to its project root (main repo shared by all
  // worktrees). resolveProject caches per-cwd, so this is cheap after warmup.
  const uniqueCwds = [...new Set(ompSessions.map((s) => s.cwd).filter(Boolean))];
  const projectByCwd = new Map<string, ProjectInfo>();
  await Promise.all(uniqueCwds.map(async (cwd) => {
    projectByCwd.set(cwd, await resolveProject(cwd));
  }));

  return ompSessions.map((s) => {
    cacheSessionPath(s.id, s.path);
    const project = s.cwd ? projectByCwd.get(s.cwd) : undefined;
    return {
      path: s.path,
      id: s.id,
      cwd: s.cwd,
      name: s.title,
      created: s.created instanceof Date ? s.created.toISOString() : String(s.created),
      modified: s.modified instanceof Date ? s.modified.toISOString() : String(s.modified),
      messageCount: s.messageCount,
      firstMessage: s.firstMessage || "(no messages)",
      parentSessionId: s.parentSessionPath ? pathToId.get(sessionPathKey(s.parentSessionPath)) : undefined,
      projectRoot: project?.projectRoot ?? s.cwd,
      ...(project?.isWorktree && project.branch ? { worktreeBranch: project.branch } : {}),
    };
  });
}

export async function listAllSessions(): Promise<SessionInfo[]> {
  const generation = globalThis.__piSessionListGeneration ?? 0;

  // Return cached result if still fresh (avoids re-scanning session files
  // and re-spawning git processes on every page load).
  if (globalThis.__piSessionListCache && Date.now() - globalThis.__piSessionListCache.ts < SESSION_LIST_CACHE_TTL_MS) {
    return globalThis.__piSessionListCache.data;
  }

  // Coalescing dedup: concurrent callers share the same in-flight promise
  // only while it belongs to the current cache generation.
  if (globalThis.__piSessionListPromise && globalThis.__piSessionListPromiseGeneration === generation) {
    return globalThis.__piSessionListPromise;
  }

  const loadPromise = loadAllSessions().then((data) => {
    // An invalidation may happen while the scan is in flight. Do not let that
    // older result repopulate the cache after a session mutation.
    if ((globalThis.__piSessionListGeneration ?? 0) === generation) {
      globalThis.__piSessionListCache = { data, ts: Date.now() };
    }
    return data;
  });
  const trackedPromise = loadPromise.finally(() => {
    if (globalThis.__piSessionListPromise === trackedPromise) {
      globalThis.__piSessionListPromise = undefined;
      globalThis.__piSessionListPromiseGeneration = undefined;
    }
  });

  globalThis.__piSessionListPromise = trackedPromise;
  globalThis.__piSessionListPromiseGeneration = generation;
  return trackedPromise;
}

// ============================================================================
// Session path caches, stored in globalThis for hot-reload safety.
// ============================================================================
declare global {
  var __piSessionPathCache: Map<string, string> | undefined;
  var __piPathToSessionIdCache: Map<string, string> | undefined;
  var __piSessionListPromise: Promise<SessionInfo[]> | undefined;
  var __piSessionListPromiseGeneration: number | undefined;
  var __piSessionListGeneration: number | undefined;
  var __piSessionListCache: { data: SessionInfo[]; ts: number } | undefined;
}

const SESSION_LIST_CACHE_TTL_MS = 30_000;

export function invalidateSessionListCache(): void {
  globalThis.__piSessionListGeneration = (globalThis.__piSessionListGeneration ?? 0) + 1;
  globalThis.__piSessionListCache = undefined;
}

function getPathCache(): Map<string, string> {
  if (!globalThis.__piSessionPathCache) globalThis.__piSessionPathCache = new Map();
  return globalThis.__piSessionPathCache;
}

function getPathToIdCache(): Map<string, string> {
  if (!globalThis.__piPathToSessionIdCache) globalThis.__piPathToSessionIdCache = new Map();
  return globalThis.__piPathToSessionIdCache;
}

export async function resolveSessionPath(sessionId: string): Promise<string | null> {
  const cached = getPathCache().get(sessionId);
  if (cached) return cached;

  // Cache miss: scan all sessions to populate cache, then retry
  await listAllSessions();
  return getPathCache().get(sessionId) ?? null;
}

export async function resolveSessionIdByPath(filePath: string): Promise<string | undefined> {
  const pathKey = sessionPathKey(filePath);
  const cached = getPathToIdCache().get(pathKey);
  if (cached) return cached;

  await listAllSessions();
  return getPathToIdCache().get(pathKey);
}

export function cacheSessionPath(sessionId: string, filePath: string): void {
  const normalizedPath = normalizePath(filePath);
  const pathKey = sessionPathKey(normalizedPath);
  const pathCache = getPathCache();
  const reverseCache = getPathToIdCache();
  const previousPath = pathCache.get(sessionId);
  const previousPathKey = previousPath ? sessionPathKey(previousPath) : undefined;
  const previousSessionId = reverseCache.get(pathKey);
  const previousOwnerPath = previousSessionId ? pathCache.get(previousSessionId) : undefined;
  if (previousPathKey && previousPathKey !== pathKey && reverseCache.get(previousPathKey) === sessionId) {
    reverseCache.delete(previousPathKey);
  }
  if (
    previousSessionId &&
    previousSessionId !== sessionId &&
    previousOwnerPath &&
    sessionPathKey(previousOwnerPath) === pathKey
  ) {
    pathCache.delete(previousSessionId);
  }
  pathCache.set(sessionId, normalizedPath);
  reverseCache.set(pathKey, sessionId);
}

export function invalidateSessionPathCache(sessionId: string): void {
  const pathCache = getPathCache();
  const reverseCache = getPathToIdCache();
  const filePath = pathCache.get(sessionId);
  pathCache.delete(sessionId);
  const pathKey = filePath ? sessionPathKey(filePath) : undefined;
  if (pathKey && reverseCache.get(pathKey) === sessionId) {
    reverseCache.delete(pathKey);
  }
}

export function readSessionHeader(filePath: string): SessionHeader | null {
  const fd = openSync(filePath, "r");
  try {
    const chunks: Buffer[] = [];
    const maxHeaderBytes = 64 * 1024;
    let position = 0;
    let foundNewline = false;

    while (position < maxHeaderBytes && !foundNewline) {
      const buffer = Buffer.allocUnsafe(Math.min(4096, maxHeaderBytes - position));
      const bytesRead = readSync(fd, buffer, 0, buffer.length, position);
      if (bytesRead === 0) break;
      const data = buffer.subarray(0, bytesRead);
      const newlineIndex = data.indexOf(0x0a);
      chunks.push(newlineIndex === -1 ? data : data.subarray(0, newlineIndex));
      position += bytesRead;
      foundNewline = newlineIndex !== -1;
    }

    if (!foundNewline && position >= maxHeaderBytes) return null;
    const firstLine = Buffer.concat(chunks).toString("utf8").trimEnd();
    if (!firstLine) return null;
    try {
      const header = JSON.parse(firstLine) as SessionHeader;
      return header.type === "session" ? header : null;
    } catch {
      return null;
    }
  } finally {
    closeSync(fd);
  }
}

// omp 的 SessionManager.open 是 async（pi 0.82.1 同步）。
export async function getSessionEntries(filePath: string): Promise<SessionEntry[]> {
  const sm = await SessionManager.open(filePath);
  return sm.getEntries() as unknown as SessionEntry[];
}

export async function getSessionCwd(filePath: string): Promise<string | undefined> {
  const sm = await SessionManager.open(filePath);
  return sm.getHeader()?.cwd;
}

/**
 * Build the UI-facing session context for a given leaf.
 *
 * omp 的 SessionContext 把 pi 的单一 `model` 字段换成 `models: Record<string,
 * string>`（role -> "provider/modelId"）。pi-web 的 SessionContext.model 期望
 * `{ provider, modelId }`；这里从 context.models["default"] 解析回这个 shape。
 *
 * UI 需要的是"从根到 leaf 的路径上的 entry（compaction 剪枝后）"。omp 的
 * SessionManager.getBranch(fromId) 返回从 leaf 到根的路径（全部 entry 类型）；
 * 这里反转成时间序，应用 compaction 剪枝（保留最后一个 compaction 及其
 * firstKeptEntryId 及之后的 entry，丢弃被压缩的历史），再用 entryToUiMessage
 * 转换成 UI 消息。
 */
export async function buildSessionContext(
  filePath: string,
  leafId?: string | null,
  options: { deferThinking?: boolean; deferToolResultImages?: boolean } = {},
): Promise<SessionContext> {
  const sm = await SessionManager.open(filePath);
  // omp 的 SessionManager.getBranch(fromId) 返回从根到指定 entry 的时间序路径
  //（含全部 entry 类型）；缺省用当前 leaf。
  const branchTarget = leafId ?? sm.getLeafId() ?? undefined;
  const pathEntries = branchTarget ? sm.getBranch(branchTarget) : sm.getEntries();

  // 应用 compaction 剪枝：找到路径上最后一个 compaction，丢弃被它压缩的历史，
  // 保留 compaction 摘要条目 + firstKeptEntryId 及之后的 entry。
  const visibleEntries = applyCompactionPruning(pathEntries as Array<{ id: string; type: string; firstKeptEntryId?: string }>);

  const messages: AgentMessage[] = [];
  const entryIds: string[] = [];
  for (const entry of visibleEntries) {
    const m = entryToUiMessage(entry as unknown as SessionEntry, options);
    if (m) {
      messages.push(m);
      entryIds.push(entry.id);
    }
  }

  // omp 的 SessionContext.models 是 role -> "provider/modelId" 映射；用
  // buildSessionContext() 拿到它来解析 model（也得到 thinkingLevel）。
  const ctx = sm.buildSessionContext();
  const defaultModelRef = ctx.models?.["default"];
  const model = defaultModelRef && typeof defaultModelRef === "string" && defaultModelRef.includes("/")
    ? (() => {
        const [provider, modelId] = defaultModelRef.split("/");
        return { provider, modelId };
      })()
    : null;

  return {
    messages,
    entryIds,
    thinkingLevel: ctx.thinkingLevel ?? "off",
    model,
  };
}

/**
 * Compaction 剪枝：在时间序（根→leaf）的 entry 列表上，找到最后一个 compaction，
 * 丢弃它之前的历史（被压缩），但保留 compaction 条目本身作为摘要 + 它的
 * firstKeptEntryId（在 compaction 的祖先链上）及之后的全部 entry。
 * 没有 compaction 时返回原列表。复刻 pi 0.82.1 buildContextEntries 的可见性语义：
 * UI 只展示最新 compaction 摘要 + 保留的历史，不重复显示已压缩内容。
 */
function applyCompactionPruning(entries: Array<{ id: string; type: string; firstKeptEntryId?: string }>): Array<{ id: string; type: string; firstKeptEntryId?: string }> {
  let lastCompactionIndex = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].type === "compaction") {
      lastCompactionIndex = i;
      break;
    }
  }
  if (lastCompactionIndex === -1) return entries;

  const compaction = entries[lastCompactionIndex];
  const firstKeptId = compaction.firstKeptEntryId;
  if (!firstKeptId) return entries.slice(lastCompactionIndex);

  // firstKeptEntryId 在 compaction 的祖先链上（时间上更早）。从完整路径找它的
  // 位置，保留它及之后的 entry，再插入 compaction 条目（在它的 parent 即
  // firstKeptEntryId 处之后）。最终序列：[...firstKeptId 及之后...] 但把
  // compaction 条目插在 firstKeptId 之后、compaction 原本位置之前被压缩的部分丢弃。
  const firstKeptIndex = entries.findIndex((e) => e.id === firstKeptId);
  if (firstKeptIndex === -1) {
    // firstKeptEntryId 不在路径上（异常），保守返回 compaction 及之后。
    return entries.slice(lastCompactionIndex);
  }
  // pi 的 UI 约定：compaction 摘要条目显示在它保留的历史之前。
  // 序列：[compaction, ...firstKeptId 到 compaction 之间的 entry, ...compaction 之后的 entry]。
  // firstKeptId 到 compaction 之间的 entry 没被这个 compaction 压缩（它们在 firstKeptId
  // 之后），需要保留；compaction 自身已在开头，从中间序列里排除。
  const between = entries.slice(firstKeptIndex, lastCompactionIndex);
  const afterCompaction = entries.slice(lastCompactionIndex + 1);
  return [compaction, ...between, ...afterCompaction];
}

function parseEntryTimestamp(timestamp: string): number | undefined {
  const parsed = Date.parse(timestamp);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function base64ImageInfo(block: unknown): { bytes: number; mime?: string } | null {
  if (!isRecord(block) || block.type !== "image") return null;

  let data: string | undefined;
  let mime: string | undefined;
  if (typeof block.data === "string") {
    data = block.data;
    mime = typeof block.mimeType === "string" ? block.mimeType : undefined;
  } else if (isRecord(block.source) && block.source.type === "base64" && typeof block.source.data === "string") {
    data = block.source.data;
    mime = typeof block.source.media_type === "string" ? block.source.media_type : undefined;
  }
  if (!data) return null;

  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return { bytes: Math.max(0, Math.floor(data.length * 3 / 4) - padding), mime };
}

function omitToolResultBase64Images(message: AgentMessage): AgentMessage {
  if (message.role !== "toolResult") return message;

  let omitted = 0;
  let bytes = 0;
  const mimes = new Set<string>();
  const content = message.content.filter((block) => {
    const image = base64ImageInfo(block);
    if (!image) return true;
    omitted += 1;
    bytes += image.bytes;
    if (image.mime) mimes.add(image.mime);
    return false;
  });
  if (omitted === 0) return message;

  const mimeText = mimes.size > 0 ? `: ${[...mimes].join(", ")}` : "";
  content.push({
    type: "text",
    text: `[${omitted} tool result image${omitted === 1 ? "" : "s"} omitted from initial history payload${mimeText}, ~${bytes} bytes]`,
  });
  return { ...message, content };
}

// Convert a session entry on the active branch into a UI message.
// Returns null for entries that do not map to chat history (metadata, non-message types).
// omp 新增的 entry 类型（session_init/mode_change/credential_pin/ttsr_injection/
// label/title_change/service_tier_change/thinking_level_change）落入 default 分支
// 安全跳过，不破坏 UI。
function entryToUiMessage(
  entry: SessionEntry,
  options: { deferThinking?: boolean; deferToolResultImages?: boolean },
): AgentMessage | null {
  // Supported message roles: user, assistant, toolResult, bashExecution.
  // bashExecution messages enter the case "message" branch (entry.type === "message").
  // The early return at line below ("!options.deferThinking || message.role !== "assistant"")
  // passes non-assistant messages — including bashExecution — through unchanged.
  // normalizeToolCalls is a secondary guard (returns non-assistant messages as-is).
  switch (entry.type) {
    case "message": {
      const message = options.deferToolResultImages
        ? omitToolResultBase64Images(normalizeToolCalls(entry.message))
        : normalizeToolCalls(entry.message);
      if (!options.deferThinking || message.role !== "assistant") return message;
      return {
        ...message,
        content: message.content.map((block) => (
          block.type === "thinking" && block.thinking.trim() !== ""
            ? { ...block, thinking: "", deferred: true }
            : block
        )),
      };
    }
    case "compaction":
      return {
        role: "custom",
        customType: "compaction",
        content: entry.summary,
        display: true,
        details: {
          tokensBefore: entry.tokensBefore,
          firstKeptEntryId: entry.firstKeptEntryId,
        },
        timestamp: parseEntryTimestamp(entry.timestamp),
      };
    case "branch_summary":
      if (!entry.summary) return null;
      return {
        role: "user",
        content: `*The conversation briefly explored another branch and returned with this summary:*\n\n${entry.summary}`,
        timestamp: parseEntryTimestamp(entry.timestamp),
      };
    case "custom_message":
      return {
        role: "custom",
        customType: entry.customType,
        content: entry.content,
        display: entry.display,
        details: entry.details,
        timestamp: parseEntryTimestamp(entry.timestamp),
      };
    default:
      return null;
  }
}
