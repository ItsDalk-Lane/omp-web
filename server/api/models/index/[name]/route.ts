import { ApiResponse } from "@/server/http";
import {
  removeProvider,
  upsertProvider,
  type ProviderConfigInput,
} from "@/lib/models-config-store";
import { removeApiKey, saveApiKey } from "@/lib/provider-secret";
import type { ProviderConfigPayload, UpsertProviderRequest } from "@/lib/api-types";

export const dynamic = "force-dynamic";

const VALID_APIS = new Set([
  "openai-completions",
  "openai-responses",
  "openai-codex-responses",
  "azure-openai-responses",
  "anthropic-messages",
  "bedrock-converse-stream",
  "google-generative-ai",
  "google-gemini-cli",
  "google-vertex",
]);

const VALID_AUTHS = new Set(["apiKey", "none", "oauth"]);

function normalizePayload(payload: ProviderConfigPayload): ProviderConfigInput {
  const result: ProviderConfigInput = {};
  if (typeof payload.baseUrl === "string" && payload.baseUrl.trim()) {
    result.baseUrl = payload.baseUrl.trim();
  }
  if (payload.api && VALID_APIS.has(payload.api)) {
    result.api = payload.api;
  }
  if (payload.auth && VALID_AUTHS.has(payload.auth)) {
    result.auth = payload.auth;
  }
  if (payload.headers && Object.keys(payload.headers).length > 0) {
    result.headers = payload.headers;
  }
  if (payload.discovery && typeof payload.discovery.type === "string") {
    result.discovery = { type: payload.discovery.type };
  }
  if (payload.disableStrictTools === true) {
    result.disableStrictTools = true;
  }
  if (payload.transport === "pi-native") {
    result.transport = "pi-native";
  }
  if (Array.isArray(payload.models) && payload.models.length > 0) {
    result.models = payload.models
      .filter((m): m is NonNullable<typeof m> => !!m && typeof m.id === "string" && m.id.trim().length > 0)
      .map((m) => ({
        id: m.id.trim(),
        name: typeof m.name === "string" ? m.name : undefined,
        contextWindow: typeof m.contextWindow === "number" ? m.contextWindow : undefined,
        maxTokens: typeof m.maxTokens === "number" ? m.maxTokens : undefined,
        reasoning: typeof m.reasoning === "boolean" ? m.reasoning : undefined,
        input: Array.isArray(m.input) ? m.input.filter((v): v is "text" | "image" => v === "text" || v === "image") : undefined,
        supportsTools: typeof m.supportsTools === "boolean" ? m.supportsTools : undefined,
        cost: m.cost && typeof m.cost === "object" ? {
          input: typeof m.cost.input === "number" ? m.cost.input : undefined,
          output: typeof m.cost.output === "number" ? m.cost.output : undefined,
          cacheRead: typeof m.cost.cacheRead === "number" ? m.cost.cacheRead : undefined,
          cacheWrite: typeof m.cost.cacheWrite === "number" ? m.cost.cacheWrite : undefined,
        } : undefined,
      }));
  }
  return result;
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json() as unknown;
  } catch {
    return null;
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    return ApiResponse.json(
      { error: "Provider name may only contain letters, digits, '_' and '-'" },
      { status: 400 },
    );
  }

  const body = (await readJson(request)) as UpsertProviderRequest | null;
  if (!body || typeof body !== "object" || !body.config) {
    return ApiResponse.json({ error: "Request body is required" }, { status: 400 });
  }

  const config = normalizePayload(body.config);
  if (config.models && config.models.length === 0) {
    return ApiResponse.json(
      { error: "At least one model is required when models[] is provided" },
      { status: 400 },
    );
  }

  try {
    upsertProvider(name, config);

    // API key lives in agent.db, not models.yml.
    if (config.auth === "none") {
      // Removing any prior key keeps state consistent with auth mode.
      await removeApiKey(name).catch(() => undefined);
    } else if (typeof body.apiKey === "string" && body.apiKey.trim()) {
      await saveApiKey(name, body.apiKey.trim());
    }

    return ApiResponse.json({ ok: true, name });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }

  try {
    removeProvider(name);
    // Also clear any SQLite key for the same provider so leftover credentials
    // can't authenticate as a deleted provider.
    await removeApiKey(name).catch(() => undefined);
    return ApiResponse.json({ ok: true, name });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 400 },
    );
  }
}