/**
 * omp runtime tool catalog + user-defined tool slots.
 *
 * The catalog below is the union of names that omp's BUILTIN_TOOLS registry
 * (see `node_modules/@oh-my-pi/pi-coding-agent/src/tools/index.ts`) can hand
 * back via `get_tools`. pi-web surfaces these to the user as per-tool
 * checkboxes inside a "Tools" tab in the Advanced Settings modal.
 *
 * Users define their own named tool slots (a slot = id + name + toolNames).
 * Slots are the only thing that shows up in the ChatInput preset dropdown —
 * there are no hardcoded system presets.
 *
 * Keep this file in sync when omp adds or renames a builtin tool.
 */

export type ToolCategory =
  | "files"
  | "search"
  | "exec"
  | "network"
  | "memory"
  | "system"
  | "subagent"
  | "dev";

export interface ToolMeta {
  /** omp tool name, e.g. "ast_edit" */
  name: string;
  /** grouping for the checklist UI */
  category: ToolCategory;
  /** i18n key suffix used to look up the title + desc under chat.toolsCatalog.<i18nKey> */
  i18nKey: string;
}

export interface UserToolSlot {
  id: string;
  name: string;
  toolNames: string[];
}

export const TOOL_CATEGORIES: readonly { id: ToolCategory; i18nKey: string }[] = [
  { id: "files", i18nKey: "files" },
  { id: "search", i18nKey: "search" },
  { id: "exec", i18nKey: "exec" },
  { id: "network", i18nKey: "network" },
  { id: "memory", i18nKey: "memory" },
  { id: "system", i18nKey: "system" },
  { id: "subagent", i18nKey: "subagent" },
  { id: "dev", i18nKey: "dev" },
];

export const OMP_BUILTIN_TOOL_CATALOG: readonly ToolMeta[] = [
  // files
  { name: "read", category: "files", i18nKey: "read" },
  { name: "write", category: "files", i18nKey: "write" },
  { name: "edit", category: "files", i18nKey: "edit" },
  { name: "ast_edit", category: "files", i18nKey: "astEdit" },
  // search
  { name: "grep", category: "search", i18nKey: "grep" },
  { name: "glob", category: "search", i18nKey: "glob" },
  { name: "ast_grep", category: "search", i18nKey: "astGrep" },
  { name: "lsp", category: "dev", i18nKey: "lsp" },
  // exec
  { name: "bash", category: "exec", i18nKey: "bash" },
  { name: "eval", category: "exec", i18nKey: "eval" },
  // network
  { name: "web_search", category: "network", i18nKey: "webSearch" },
  { name: "browser", category: "network", i18nKey: "browser" },
  { name: "github", category: "network", i18nKey: "github" },
  // memory
  { name: "memory_edit", category: "memory", i18nKey: "memoryEdit" },
  { name: "retain", category: "memory", i18nKey: "memoryRetain" },
  { name: "recall", category: "memory", i18nKey: "memoryRecall" },
  { name: "reflect", category: "memory", i18nKey: "memoryReflect" },
  { name: "learn", category: "memory", i18nKey: "learn" },
  { name: "manage_skill", category: "memory", i18nKey: "manageSkill" },
  // system
  { name: "ask", category: "system", i18nKey: "ask" },
  { name: "debug", category: "system", i18nKey: "debug" },
  { name: "inspect_image", category: "system", i18nKey: "inspectImage" },
  { name: "checkpoint", category: "system", i18nKey: "checkpoint" },
  { name: "rewind", category: "system", i18nKey: "rewind" },
  { name: "hub", category: "system", i18nKey: "hub" },
  { name: "computer", category: "system", i18nKey: "computer" },
  { name: "security_scan", category: "system", i18nKey: "securityScan" },
  { name: "todo", category: "system", i18nKey: "todo" },
  // subagent
  { name: "task", category: "subagent", i18nKey: "task" },
];

export const OMP_BUILTIN_TOOL_NAMES: readonly string[] = OMP_BUILTIN_TOOL_CATALOG.map(
  (tool) => tool.name,
);

const OMP_BUILTIN_TOOL_SET = new Set(OMP_BUILTIN_TOOL_NAMES);

export function getAllToolNames(): string[] {
  return [...OMP_BUILTIN_TOOL_NAMES];
}

export function isKnownToolName(name: string): boolean {
  return OMP_BUILTIN_TOOL_SET.has(name);
}

/**
 * Built-in slots ship with pi-web. They are read-only templates surfaced in
 * the composer dropdown. Users cannot edit or delete them, but can clone
 * any one into an editable user slot via the "Clone" button in Advanced
 * Settings. Slot ids are namespaced with `__builtin_` to avoid colliding
 * with user slot ids (which use `slot_<uuid>`).
 *
 * Display names come from i18n via chat.toolsCatalog.builtinSlots.<nameKey>;
 * the `name` field here is the i18n key suffix, not a translated string.
 */
export const BUILTIN_TOOL_SLOTS: readonly UserToolSlot[] = [
  {
    id: "__builtin_none",
    name: "none",
    toolNames: [],
  },
  {
    id: "__builtin_default",
    name: "default",
    toolNames: ["read", "bash", "edit", "write"],
  },
  {
    id: "__builtin_full",
    name: "full",
    toolNames: OMP_BUILTIN_TOOL_NAMES.slice(),
  },
];

export function isBuiltinSlotId(id: string): boolean {
  return id.startsWith("__builtin_");
}

/** Combine built-in + user slots. User slots always come after built-ins. */
export function getEffectiveSlots(userSlots: readonly UserToolSlot[]): UserToolSlot[] {
  return [...BUILTIN_TOOL_SLOTS, ...userSlots];
}

/**
 * Generate a fresh user-slot id (does not collide with the built-in prefix).
 * Falls back to a manual concatenation if `crypto.randomUUID` is unavailable.
 */
export function newUserSlotId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `slot_${crypto.randomUUID()}`;
  }
  return `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Stable string compare used by the UI to detect "does this slot exactly match". */
function canonicalize(names: readonly string[]): string {
  return [...names].sort().join(",");
}

/**
 * Find the slot whose toolNames exactly matches the given selection, or null
 * if the selection is a custom mix. Used to render the active label on the
 * ChatInput dropdown button.
 */
export function findActiveSlot(
  toolNames: readonly string[],
  slots: readonly UserToolSlot[],
): UserToolSlot | null {
  if (slots.length === 0) return null;
  const target = canonicalize(toolNames);
  for (const slot of slots) {
    if (canonicalize(slot.toolNames) === target) return slot;
  }
  return null;
}

/** i18n key for a built-in slot's display name, or null if the slot is user-defined. */
export function builtinSlotI18nKey(slot: UserToolSlot): string | null {
  return isBuiltinSlotId(slot.id) ? slot.name : null;
}

/** Resolve a localized name for a built-in slot via the caller's `t` function. */
export function builtinSlotLabel(
  slot: UserToolSlot,
  t: (key: string) => string,
): string {
  const key = builtinSlotI18nKey(slot);
  if (!key) return slot.name;
  return t(`chat.toolsCatalog.builtinSlots.${key}`);
}