import { ApiResponse } from "@/server/http";
import {
  getDefaultModelRole,
  getEnabledModelPatterns,
  getModelsConfigPath,
  listDisabledProviderSettings,
  listProviderSummaries,
  migrateLegacyVisibleModelsIfNeeded,
  readModelsConfig,
  saveProvidersDocument,
  ModelsConfigValidationError,
  ProviderModelsNeedKeyError,
  type BuiltinAuthState,
  type ProviderConfigInput,
} from "@/lib/models-config-store";
import { getBuiltinProviderCatalog } from "@/lib/builtin-providers";
import {
  describeCredentialSource,
  getCredentialOrigins,
  listProvidersWithCredentials,
} from "@/lib/provider-secret";
import type {
  ModelsConfigResponse,
  ProviderConfigPayload,
  ProviderModelPayload,
  ProviderSummaryResponse,
  SaveModelsConfigRequest,
} from "@/lib/api-types";

export const dynamic = "force-dynamic";

const ALLOWED_MODEL_FIELDS = new Set([
  "baseUrl",
  "api",
  "auth",
  "headers",
  "compat",
  "modelOverrides",
  "models",
  "discovery",
  "disableStrictTools",
  "transport",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Raw yml entry → client-safe payload (inline apiKey values never leave). */
function documentEntryToPayload(entry: Record<string, unknown>): ProviderConfigPayload {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entry)) {
    if (!ALLOWED_MODEL_FIELDS.has(key)) continue;
    result[key] = value;
  }
  if (Array.isArray(result.models)) {
    result.models = (result.models as unknown[])
      .filter(isRecord)
      .map((m) => {
        const model: Partial<ProviderModelPayload> = {};
        if (typeof m.id === "string") model.id = m.id;
        if (typeof m.name === "string") model.name = m.name;
        if (typeof m.contextWindow === "number") model.contextWindow = m.contextWindow;
        if (typeof m.maxTokens === "number") model.maxTokens = m.maxTokens;
        if (typeof m.reasoning === "boolean") model.reasoning = m.reasoning;
        if (Array.isArray(m.input)) {
          model.input = m.input.filter((v): v is "text" | "image" => v === "text" || v === "image");
        }
        if (typeof m.supportsTools === "boolean") model.supportsTools = m.supportsTools;
        if (isRecord(m.cost)) {
          const cost: ProviderModelPayload["cost"] = {};
          for (const field of ["input", "output", "cacheRead", "cacheWrite"] as const) {
            if (typeof m.cost[field] === "number") cost[field] = m.cost[field] as number;
          }
          if (Object.keys(cost).length > 0) model.cost = cost;
        }
        return model;
      })
      .filter((m) => typeof m.id === "string" && m.id);
  }
  return result as unknown as ProviderConfigPayload;
}

export async function GET(): Promise<Response> {
  try {
    await migrateLegacyVisibleModelsIfNeeded();

    const credentialProviders = await listProvidersWithCredentials();
    const catalogIds = getBuiltinProviderCatalog().map((meta) => meta.id);
    const origins = await getCredentialOrigins([
      ...new Set([...credentialProviders, ...catalogIds]),
    ]);
    const disabledProviders = new Set(await listDisabledProviderSettings());

    const builtinAuthStates: Record<string, BuiltinAuthState | undefined> = {};
    for (const [name, origin] of Object.entries(origins)) {
      if (!origin) continue;
      builtinAuthStates[name] = { source: origin.kind === "env" ? "env" : "stored" };
    }

    const summary = listProviderSummaries(credentialProviders, builtinAuthStates);
    const providers: ProviderSummaryResponse[] = await Promise.all(
      summary.providers.map(async (entry) => ({
        name: entry.name,
        baseUrl: entry.baseUrl,
        api: entry.api,
        auth: entry.auth,
        hasApiKey: entry.hasApiKey,
        discovery: entry.discovery,
        models: entry.models,
        modelCount: entry.modelCount,
        isBuiltin: entry.isBuiltin,
        label: entry.label,
        defaultModel: entry.defaultModel,
        envVars: entry.envVars,
        cliManaged: entry.cliManaged,
        authSource: entry.authSource,
        localAutoDetect: entry.localAutoDetect,
        providerDisabled: disabledProviders.has(entry.name),
        discoveryCapable: entry.discoveryCapable,
        snapshotCapable: entry.snapshotCapable,
        credentialSource: entry.hasApiKey
          ? await describeCredentialSource(entry.name).catch(() => undefined)
          : undefined,
      })),
    );

    const raw = readModelsConfig() as { providers?: Record<string, unknown> };
    const document: Record<string, ProviderConfigPayload> = {};
    for (const [name, entry] of Object.entries(raw.providers ?? {})) {
      if (!isRecord(entry)) continue;
      document[name] = documentEntryToPayload(entry);
    }

    const body: ModelsConfigResponse = {
      document: { providers: document },
      providers,
      defaultModel: await getDefaultModelRole(),
      enabledPatterns: await getEnabledModelPatterns(),
      modelsConfigPath: getModelsConfigPath(),
    };
    return ApiResponse.json(body);
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}

function normalizeDocumentPayload(value: unknown): Record<string, ProviderConfigInput> | null {
  if (!isRecord(value) || !isRecord(value.providers)) return null;
  const providers: Record<string, ProviderConfigInput> = {};
  for (const [name, entry] of Object.entries(value.providers)) {
    if (!isRecord(entry)) continue;
    const input: Record<string, unknown> = {};
    if (typeof entry.baseUrl === "string") input.baseUrl = entry.baseUrl;
    if (typeof entry.api === "string") input.api = entry.api;
    if (entry.auth === "apiKey" || entry.auth === "none" || entry.auth === "oauth") input.auth = entry.auth;
    if (isRecord(entry.headers)) input.headers = entry.headers;
    if (isRecord(entry.compat)) input.compat = entry.compat;
    if (isRecord(entry.modelOverrides)) input.modelOverrides = entry.modelOverrides;
    if (isRecord(entry.discovery) && typeof entry.discovery.type === "string") {
      input.discovery = { type: entry.discovery.type };
    }
    if (entry.disableStrictTools === true) input.disableStrictTools = true;
    if (entry.transport === "pi-native") input.transport = "pi-native";
    if (Array.isArray(entry.models)) {
      input.models = entry.models.filter(isRecord) as unknown as ProviderModelPayload[];
    }
    providers[name] = input as ProviderConfigInput;
  }
  return providers;
}

/**
 * Replace the whole user-providers document in one locked write. Providers
 * missing from the body are deleted (credentials included); `apiKeys` saves /
 * rotates credentials before the yml write; `removeApiKeys` removes them.
 */
export async function PUT(request: Request): Promise<Response> {
  let body: SaveModelsConfigRequest | null = null;
  try {
    body = await request.json() as SaveModelsConfigRequest;
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !isRecord(body.document)) {
    return ApiResponse.json({ error: "document.providers is required" }, { status: 400 });
  }

  const providers = normalizeDocumentPayload(body.document);
  if (!providers) {
    return ApiResponse.json({ error: "document.providers is required" }, { status: 400 });
  }
  const apiKeys: Record<string, string> = {};
  if (isRecord(body.apiKeys)) {
    for (const [name, key] of Object.entries(body.apiKeys)) {
      if (typeof key === "string" && key.trim()) apiKeys[name] = key;
    }
  }
  const removeApiKeys = Array.isArray(body.removeApiKeys)
    ? body.removeApiKeys.filter((v): v is string => typeof v === "string")
    : [];

  try {
    await saveProvidersDocument({ providers, apiKeys, removeApiKeys });
    return ApiResponse.json({ ok: true });
  } catch (cause) {
    if (cause instanceof ProviderModelsNeedKeyError) {
      return ApiResponse.json({ error: cause.message }, { status: 409 });
    }
    if (cause instanceof ModelsConfigValidationError) {
      return ApiResponse.json({ error: cause.message }, { status: 400 });
    }
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 400 },
    );
  }
}
