import "server-only";

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { resolvePiWebDataDir } from "@/lib/persistence/data-directory";
import { isKnownToolName, type UserToolSlot } from "@/lib/tool-presets";

export interface AppSettings {
  defaultCwd?: string | null;
  userToolSlots?: UserToolSlot[] | null;
  defaultToolSlotId?: string | null;
  /** task.agentModelOverrides from omp config.yml — maps agent name to model pattern. */
  taskAgentModelOverrides?: Record<string, string> | null;
}

function normalizeSlot(value: unknown): UserToolSlot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as { id?: unknown; name?: unknown; toolNames?: unknown };
  if (typeof record.id !== "string" || !record.id.trim()) return null;
  if (typeof record.name !== "string") return null;
  if (!Array.isArray(record.toolNames)) return null;
  const filtered = record.toolNames
    .filter((entry): entry is string => typeof entry === "string" && isKnownToolName(entry));
  // Dedup while preserving order
  const seen = new Set<string>();
  const toolNames: string[] = [];
  for (const name of filtered) {
    if (!seen.has(name)) {
      seen.add(name);
      toolNames.push(name);
    }
  }
  return { id: record.id, name: record.name, toolNames };
}

function normalizeSlots(value: unknown): UserToolSlot[] | null | undefined {
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  const result: UserToolSlot[] = [];
  for (const entry of value) {
    const slot = normalizeSlot(entry);
    if (slot) result.push(slot);
  }
  return result;
}

function normalizeAgentModelOverrides(value: unknown): Record<string, string> | null | undefined {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(record)) {
    if (typeof v === "string" && v.trim()) result[k] = v.trim();
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function getSettingsPath(): string {
  return join(resolvePiWebDataDir(), "settings.json");
}

export function readAppSettings(): AppSettings {
  const path = getSettingsPath();
  if (!existsSync(path)) return {};

  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const record = parsed as {
      defaultCwd?: unknown;
      userToolSlots?: unknown;
      defaultToolSlotId?: unknown;
      taskAgentModelOverrides?: unknown;
    };

    const result: AppSettings = {};
    if (record.defaultCwd === null) result.defaultCwd = null;
    else if (typeof record.defaultCwd === "string") result.defaultCwd = record.defaultCwd;

    const slots = normalizeSlots(record.userToolSlots);
    if (slots !== undefined) result.userToolSlots = slots;

    if (record.defaultToolSlotId === null) result.defaultToolSlotId = null;
    else if (typeof record.defaultToolSlotId === "string") result.defaultToolSlotId = record.defaultToolSlotId;

    const overrides = normalizeAgentModelOverrides(record.taskAgentModelOverrides);
    if (overrides !== undefined) result.taskAgentModelOverrides = overrides;

    return result;
  } catch {
    return {};
  }
}

export function writeAppSettings(settings: AppSettings): void {
  const path = getSettingsPath();
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const payload: AppSettings = {};
  if (settings.defaultCwd === null || typeof settings.defaultCwd === "string") {
    payload.defaultCwd = settings.defaultCwd;
  }
  if (Array.isArray(settings.userToolSlots)) {
    payload.userToolSlots = settings.userToolSlots.map((slot) => ({
      id: slot.id,
      name: slot.name,
      toolNames: [...slot.toolNames],
    }));
  } else if (settings.userToolSlots === null) {
    payload.userToolSlots = null;
  }
  if (settings.defaultToolSlotId === null || typeof settings.defaultToolSlotId === "string") {
    payload.defaultToolSlotId = settings.defaultToolSlotId;
  }
  if (settings.taskAgentModelOverrides === null) {
    payload.taskAgentModelOverrides = null;
  } else if (typeof settings.taskAgentModelOverrides === "object" && settings.taskAgentModelOverrides !== null) {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(settings.taskAgentModelOverrides)) {
      if (typeof v === "string" && v.trim()) normalized[k] = v.trim();
    }
    payload.taskAgentModelOverrides = Object.keys(normalized).length > 0 ? normalized : null;
  }

  writeFileSync(path, JSON.stringify(payload, null, 2), "utf8");
}
