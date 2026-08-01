import { existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import type { SettingsManager } from "@earendil-works/pi-coding-agent";

// ============================================================================
// Bundled pi-mcp-adapter extension
//
// pi-web vendors pi-mcp-adapter in this repository under extensions/ (see
// extensions/pi-mcp-adapter/PROVENANCE.md) and injects its package directory
// into every AgentSession via resourceLoaderOptions.additionalExtensionPaths —
// the same code path `pi install npm:pi-mcp-adapter` uses, so behavior matches
// the pi CLI exactly.
// ============================================================================

/** Event-bus channel the adapter publishes read-only status snapshots on. */
export const MCP_STATUS_EVENT = "pi-mcp-adapter/status/v1";

// ============================================================================
// pi-web control channel (vendored adapter build)
//
// The vendored adapter (extensions/pi-mcp-adapter, see its PROVENANCE.md) drops
// the upstream /mcp and /mcp-auth slash commands and instead exposes
// reconnect/OAuth operations through these event-bus channels so the MCP
// settings UI can drive them. Requests are answered with a result correlated
// by requestId; progress and user-facing messages (including OAuth
// authorization URLs) arrive as notices.
// ============================================================================

/** Emitted by the adapter once its control-channel listener is installed. */
export const MCP_CONTROL_READY_EVENT = "pi-mcp-adapter/control-ready/v1";
/** pi-web → adapter: { requestId, action, server? } */
export const MCP_CONTROL_REQUEST_EVENT = "pi-mcp-adapter/control-request/v1";
/** adapter → pi-web: { requestId, ok, message?, started? } */
export const MCP_CONTROL_RESULT_EVENT = "pi-mcp-adapter/control-result/v1";
/** adapter → pi-web: { requestId, text, level } */
export const MCP_CONTROL_NOTICE_EVENT = "pi-mcp-adapter/control-notice/v1";

export type McpControlAction = "reconnect" | "auth" | "logout";

export interface McpControlRequest {
  readonly requestId: string;
  readonly action: McpControlAction;
  readonly server?: string;
}

export interface McpControlResult {
  readonly requestId: string;
  readonly ok: boolean;
  readonly message?: string;
  readonly started?: boolean;
}

export interface McpControlNotice {
  readonly requestId: string;
  readonly text: string;
  readonly level: "info" | "warning" | "error";
}

export type McpServerRuntimeStatus =
  | "connected"
  | "cached"
  | "failed"
  | "needs-auth"
  | "not-connected"
  | "disabled";

export interface McpServerStatusSnapshot {
  readonly name: string;
  readonly status: McpServerRuntimeStatus;
  readonly toolCount: number;
  readonly resourceCount?: number;
  readonly failedAgoSeconds?: number;
  readonly disabled: boolean;
}

export interface McpStatusSnapshot {
  readonly version: number;
  readonly servers: ReadonlyArray<McpServerStatusSnapshot>;
  readonly totalTools: number;
  readonly totalResources: number;
  readonly connectedCount: number;
  readonly disabledCount: number;
}

const cachedExtensionDirs = new Map<string, string | null>();

/**
 * Resolve a bundled extension package directory.
 * Returns null (with a one-time warning) when the package cannot be found so
 * session startup never fails because of the bundled extension.
 */
/**
 * Walk up from `startDir` looking for the vendored `extensions/<packageName>`
 * directory. Returns null when the filesystem root is reached without a match.
 */
function findVendoredExtensionDir(startDir: string, packageName: string): string | null {
  let dir = startDir;
  for (;;) {
    const candidate = join(dir, "extensions", packageName);
    if (existsSync(join(candidate, "package.json"))) {
      return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function resolveBundledExtensionDir(packageName: string): string | null {
  if (cachedExtensionDirs.has(packageName)) {
    return cachedExtensionDirs.get(packageName) ?? null;
  }

  // 主路径：从本模块自身位置向上定位仓库根的 extensions/<packageName>，
  // 兼容 npm 包安装（extensions 随 files 发布）与 Electron 打包（asar=false）。
  try {
    const moduleDir = dirname(fileURLToPath(import.meta.url));
    const vendored = findVendoredExtensionDir(moduleDir, packageName);
    if (vendored) {
      cachedExtensionDirs.set(packageName, vendored);
      return vendored;
    }
  } catch { /* fall through to cwd walk */ }

  // 兜底：从 cwd 向上做同样的查找，覆盖模块位置不可靠的运行方式。
  const fromCwd = findVendoredExtensionDir(process.cwd(), packageName);
  if (fromCwd) {
    cachedExtensionDirs.set(packageName, fromCwd);
    return fromCwd;
  }

  const supportName = packageName === "pi-mcp-adapter" ? "MCP" : packageName;
  console.warn(`[pi-web] bundled ${packageName} not found; ${supportName} support disabled for new sessions`);
  cachedExtensionDirs.set(packageName, null);
  return null;
}

type PackageSourceLike = string | { source: string };

function packageSourceMatchesExtension(entry: PackageSourceLike, packageName: string): boolean {
  const source = typeof entry === "string" ? entry : entry.source;
  const escapedPackageName = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // The trailing boundary group is mandatory: without it, a package named
  // e.g. "pi-mcp-adapter-pro" should not match bundled "pi-mcp-adapter".
  const packagePattern = new RegExp(`(^|[/:@\\\\])${escapedPackageName}(@|$|[/\\\\])`);
  return packagePattern.test(source) || source === packageName;
}

/**
 * True when the user already installed an extension as a pi package (global or
 * project scope). The bundled copy is skipped so the extension is not loaded
 * twice.
 */
export function isExtensionInstalledAsPackage(
  settingsManager: SettingsManager,
  packageName: string,
): boolean {
  const globalPackages = (settingsManager.getGlobalSettings().packages ?? []) as PackageSourceLike[];
  const projectPackages = (settingsManager.getProjectSettings().packages ?? []) as PackageSourceLike[];
  return [...globalPackages, ...projectPackages].some((entry) =>
    packageSourceMatchesExtension(entry, packageName));
}
