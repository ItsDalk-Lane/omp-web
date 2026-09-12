import { ApiResponse } from "@/server/http";
import { statSync } from "fs";
import { readAppSettings, writeAppSettings } from "@/lib/app-settings";
import { isBuiltinSlotId, isKnownToolName, type UserToolSlot } from "@/lib/tool-presets";
import { normalizeDirectory } from "@/lib/directory-browser";
import { allowFileRoot } from "@/lib/file-access";

export const dynamic = "force-dynamic";

function sanitizeSlot(value: unknown): UserToolSlot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as { id?: unknown; name?: unknown; toolNames?: unknown };
  if (typeof record.id !== "string" || !record.id.trim()) return null;
  if (typeof record.name !== "string") return null;
  if (!Array.isArray(record.toolNames)) return null;
  const seen = new Set<string>();
  const toolNames: string[] = [];
  for (const entry of record.toolNames) {
    if (typeof entry !== "string" || !isKnownToolName(entry)) continue;
    if (!seen.has(entry)) {
      seen.add(entry);
      toolNames.push(entry);
    }
  }
  return { id: record.id, name: record.name, toolNames };
}

export async function GET() {
  const settings = readAppSettings();
  return ApiResponse.json({
    defaultCwd: settings.defaultCwd ?? null,
    userToolSlots: settings.userToolSlots ?? null,
    defaultToolSlotId: settings.defaultToolSlotId ?? null,
    taskAgentModelOverrides: settings.taskAgentModelOverrides ?? null,
  });
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as {
      defaultCwd?: unknown;
      userToolSlots?: unknown;
      defaultToolSlotId?: unknown;
      taskAgentModelOverrides?: unknown;
    };
    const updates: {
      defaultCwd?: string | null;
      userToolSlots?: UserToolSlot[] | null;
      defaultToolSlotId?: string | null;
      taskAgentModelOverrides?: Record<string, string> | null;
    } = {};

    if (body.defaultCwd !== undefined) {
      if (body.defaultCwd !== null && typeof body.defaultCwd !== "string") {
        return ApiResponse.json({ error: "defaultCwd must be string or null" }, { status: 400 });
      }
      if (body.defaultCwd === null) {
        updates.defaultCwd = null;
      } else {
        const rawPath = body.defaultCwd.trim();
        if (!rawPath) {
          return ApiResponse.json({ error: "Path is required" }, { status: 400 });
        }
        const normalized = normalizeDirectory(rawPath);
        let pathStat: ReturnType<typeof statSync>;
        try {
          pathStat = statSync(normalized);
        } catch {
          return ApiResponse.json({ error: `Directory does not exist: ${rawPath}` }, { status: 400 });
        }
        if (!pathStat.isDirectory()) {
          return ApiResponse.json({ error: `Path is not a directory: ${rawPath}` }, { status: 400 });
        }
        allowFileRoot(normalized);
        updates.defaultCwd = normalized;
      }
    }

    if (body.userToolSlots !== undefined) {
      if (body.userToolSlots !== null && !Array.isArray(body.userToolSlots)) {
        return ApiResponse.json({ error: "userToolSlots must be an array or null" }, { status: 400 });
      }
      if (body.userToolSlots === null) {
        updates.userToolSlots = null;
      } else {
        const sanitized: UserToolSlot[] = [];
        for (const entry of body.userToolSlots) {
          const slot = sanitizeSlot(entry);
          if (slot) sanitized.push(slot);
        }
        updates.userToolSlots = sanitized;
      }
    }

    if (body.defaultToolSlotId !== undefined) {
      if (body.defaultToolSlotId !== null && typeof body.defaultToolSlotId !== "string") {
        return ApiResponse.json({ error: "defaultToolSlotId must be string or null" }, { status: 400 });
      }
      updates.defaultToolSlotId = body.defaultToolSlotId as string | null;
    }

    if (body.taskAgentModelOverrides !== undefined) {
      if (body.taskAgentModelOverrides !== null && (typeof body.taskAgentModelOverrides !== "object" || Array.isArray(body.taskAgentModelOverrides))) {
        return ApiResponse.json({ error: "taskAgentModelOverrides must be an object or null" }, { status: 400 });
      }
      if (body.taskAgentModelOverrides === null) {
        updates.taskAgentModelOverrides = null;
      } else {
        const record = body.taskAgentModelOverrides as Record<string, unknown>;
        const sanitized: Record<string, string> = {};
        for (const [k, v] of Object.entries(record)) {
          if (typeof v === "string" && v.trim()) sanitized[k] = v.trim();
        }
        updates.taskAgentModelOverrides = Object.keys(sanitized).length > 0 ? sanitized : null;
      }
    }

    const current = readAppSettings();
    const next = {
      defaultCwd: updates.defaultCwd !== undefined ? updates.defaultCwd : current.defaultCwd ?? null,
      userToolSlots: updates.userToolSlots !== undefined ? updates.userToolSlots : current.userToolSlots ?? null,
      defaultToolSlotId: updates.defaultToolSlotId !== undefined ? updates.defaultToolSlotId : current.defaultToolSlotId ?? null,
      taskAgentModelOverrides: updates.taskAgentModelOverrides !== undefined ? updates.taskAgentModelOverrides : current.taskAgentModelOverrides ?? null,
    };

    // Drop defaultToolSlotId if it doesn't reference any known slot (built-in or user).
    let validDefaultId = next.defaultToolSlotId;
    if (validDefaultId !== null) {
      const isBuiltin = isBuiltinSlotId(validDefaultId);
      const isUser = (next.userToolSlots ?? []).some((slot) => slot.id === validDefaultId);
      if (!isBuiltin && !isUser) validDefaultId = null;
    }

    writeAppSettings({
      defaultCwd: next.defaultCwd,
      userToolSlots: next.userToolSlots,
      defaultToolSlotId: validDefaultId,
      taskAgentModelOverrides: next.taskAgentModelOverrides,
    });

    const after = readAppSettings();
    return ApiResponse.json({
      defaultCwd: after.defaultCwd ?? null,
      userToolSlots: after.userToolSlots ?? null,
      defaultToolSlotId: after.defaultToolSlotId ?? null,
      taskAgentModelOverrides: after.taskAgentModelOverrides ?? null,
    });
  } catch (error) {
    return ApiResponse.json({ error: String(error) }, { status: 500 });
  }
}
