import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { ApiResponse } from "@/server/http";
import { getAgentDir } from "@oh-my-pi/pi-coding-agent";
import { invalidateModelsCache } from "@/lib/models-cache";

export const dynamic = "force-dynamic";

interface DefaultModelBody {
  provider?: string;
  modelId?: string;
}

function resolveSettingsPath(): string {
  const dir = getAgentDir();
  const yml = join(dir, "settings.yml");
  const yaml = join(dir, "settings.yaml");
  if (existsSync(yml)) return yml;
  return yaml;
}

export async function PUT(request: Request): Promise<Response> {
  let body: DefaultModelBody | null = null;
  try {
    body = (await request.json()) as DefaultModelBody;
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body) return ApiResponse.json({ error: "Request body is required" }, { status: 400 });

  const { provider, modelId } = body;
  if (typeof provider !== "string" || typeof modelId !== "string") {
    return ApiResponse.json({ error: "provider and modelId are required" }, { status: 400 });
  }
  if (!provider.trim() || !modelId.trim()) {
    return ApiResponse.json({ error: "provider and modelId must be non-empty" }, { status: 400 });
  }

  const path = resolveSettingsPath();
  let raw: Record<string, unknown> = {};
  if (existsSync(path)) {
    try {
      const text = readFileSync(path, "utf8").trim();
      raw = text ? ((Bun.YAML.parse(text) as Record<string, unknown>) ?? {}) : {};
    } catch (cause) {
      return ApiResponse.json(
        { error: `Failed to read ${path}: ${String(cause)}` },
        { status: 500 },
      );
    }
  }

  const modelRoles = { ...((raw.modelRoles as Record<string, unknown> | undefined) ?? {}) };
  modelRoles.default = `${provider.trim()}/${modelId.trim()}`;
  raw.modelRoles = modelRoles;

  try {
    writeFileSync(path, Bun.YAML.stringify(raw, null, 2), "utf8");
  } catch (cause) {
    return ApiResponse.json(
      { error: `Failed to write ${path}: ${String(cause)}` },
      { status: 500 },
    );
  }
  invalidateModelsCache();
  return ApiResponse.json({ ok: true, defaultModel: modelRoles.default });
}