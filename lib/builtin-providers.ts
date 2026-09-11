/**
 * Built-in provider catalog metadata.
 *
 * omp 的打包目录（`@oh-my-pi/pi-catalog/provider-models`）是内置 Provider 的唯一
 * 权威来源：id、展示名、环境变量、以及哪些走 OAuth 而不是普通 API key。过去
 * models-config-store 里那份手写名单已经漂移（缺 openai/google，含过时的
 * anthropic-bedrock 等），所有内置判定都改为从这里派生。
 */
import "server-only";

import { CATALOG_PROVIDERS } from "@oh-my-pi/pi-catalog/provider-models";
import { getBundledModels } from "@oh-my-pi/pi-catalog/models";

export interface BuiltinProviderMeta {
  id: string;
  label: string;
  defaultModel: string;
  envVars: string[];
  /**
   * Web UI 只保存普通 API key；没有环境变量的内置 Provider 靠 OAuth 或云端凭据，
   * 仍归 omp CLI 管理。
   */
  cliManaged: boolean;
  modelCount: number;
}

// The raw table is a heterogeneous tuple (entries omit fields they don't
// need); collapse it to a structural shape for uniform access.
interface RawCatalogEntry {
  id: string;
  defaultModel?: string;
  envVars?: readonly string[];
  catalogDiscovery?: { label?: string };
}

let cachedCatalog: BuiltinProviderMeta[] | null = null;
let cachedIds: Set<string> | null = null;

function getBuiltinIds(): Set<string> {
  if (!cachedIds) cachedIds = new Set(getBuiltinProviderCatalog().map((meta) => meta.id));
  return cachedIds;
}

export function isBuiltinProvider(name: string): boolean {
  return getBuiltinIds().has(name);
}

export interface BuiltinProviderDefaults {
  api?: string;
  baseUrl?: string;
}

/**
 * Providers omp probes on localhost automatically (implicit keyless discovery
 * in the SDK registry — no user config involved). They can be turned off via
 * the official `disabledProviders` setting.
 */
export const LOCAL_AUTO_DETECT_PROVIDER_IDS = ["ollama", "llama.cpp", "lm-studio"] as const;

const localAutoDetectIds = new Set<string>(LOCAL_AUTO_DETECT_PROVIDER_IDS);

export function isLocalAutoDetectProvider(id: string): boolean {
  return localAutoDetectIds.has(id);
}

/** Discovery writing an explicit models list provider (GET {baseUrl}/models). */
export const OPENAI_STYLE_DISCOVERY_TYPE = "openai-models-list";

/** APIs whose servers expose a standard GET /v1/models listing. */
const DISCOVERY_CAPABLE_APIS = new Set(["openai-completions", "openai-responses"]);

/**
 * The runtime discovery URL is `${baseUrl}/v1/models`, or `${baseUrl}/models`
 * when the baseUrl already ends in /v1. Providers whose bundled baseUrl ends
 * in another version segment (e.g. zhipu's `/v4`) would 404 — no toggle.
 */
export function supportsOpenAiStyleDiscovery(meta: BuiltinProviderMeta): boolean {
  if (meta.cliManaged) return false;
  try {
    const first = getBundledModels(meta.id as never)[0] as { api?: string; baseUrl?: string } | undefined;
    if (!first || !DISCOVERY_CAPABLE_APIS.has(first.api ?? "")) return false;
    const base = (first.baseUrl ?? "").trim().replace(/\/+$/, "");
    return base.endsWith("/v1");
  } catch {
    return false;
  }
}

/**
 * Any OpenAI-compatible built-in can use the pi-web snapshot fetch (URL
 * candidates `${base}/models` then `${base}/v1/models`) regardless of whether
 * omp's own /v1-normalized discovery applies.
 */
export function supportsLiveModelSnapshot(meta: BuiltinProviderMeta): boolean {
  if (meta.cliManaged) return false;
  try {
    const first = getBundledModels(meta.id as never)[0] as { api?: string; baseUrl?: string } | undefined;
    return !!first && !!first.baseUrl && DISCOVERY_CAPABLE_APIS.has(first.api ?? "");
  } catch {
    return false;
  }
}

/** Bundled catalog size for a built-in provider id. */
export function getBundledModelCount(id: string): number {
  if (!isBuiltinProvider(id)) return 0;
  try {
    return getBundledModels(id as never).length;
  } catch {
    return 0;
  }
}

/** Bundled catalog model ids for a built-in provider id (may be empty). */
export function getBundledModelIds(id: string): Set<string> {
  if (!isBuiltinProvider(id)) return new Set();
  try {
    const models = getBundledModels(id as never) as Array<{ id?: string }>;
    return new Set(models.map((m) => m.id).filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

/**
 * Routing defaults of a built-in provider, taken from its first bundled model.
 * Needed when writing user-added models into `models.yml`: the registry only
 * materializes custom entries that carry an `api`, and entries without any
 * baseUrl would lose the bundled endpoint.
 */
export function getBuiltinProviderDefaults(id: string): BuiltinProviderDefaults | null {
  if (!isBuiltinProvider(id)) return null;
  try {
    const first = getBundledModels(id as never)[0] as { api?: string; baseUrl?: string } | undefined;
    if (!first) return null;
    return { api: first.api, baseUrl: first.baseUrl };
  } catch {
    return null;
  }
}

function buildCatalog(): BuiltinProviderMeta[] {
  const raw = CATALOG_PROVIDERS as unknown as readonly RawCatalogEntry[];
  const metas: BuiltinProviderMeta[] = raw.map((entry) => {
    const envVars = [...(entry.envVars ?? [])];
    let modelCount = 0;
    try {
      modelCount = getBundledModels(entry.id as never).length;
    } catch {
      modelCount = 0;
    }
    return {
      id: entry.id,
      label: entry.catalogDiscovery?.label ?? entry.id,
      defaultModel: entry.defaultModel ?? "",
      envVars,
      cliManaged: envVars.length === 0,
      modelCount,
    };
  });
  metas.sort((a, b) => a.label.localeCompare(b.label));
  return metas;
}

export function getBuiltinProviderCatalog(): BuiltinProviderMeta[] {
  if (!cachedCatalog) cachedCatalog = buildCatalog();
  return cachedCatalog;
}
