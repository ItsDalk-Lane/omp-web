/**
 * pi-web-managed live model listing for OpenAI-style providers.
 *
 * omp's `openai-models-list` discovery force-normalizes the baseUrl to end in
 * `/v1` before appending `/models`, which 404s for providers like zhipu whose
 * base already carries another version segment (`/v4`). This module fetches
 * the listing with the URL shape the provider actually exposes — `${base}/models`
 * first, `${base}/v1/models` as fallback — and returns bare model ids so the
 * discovery route can persist them as added models.
 */
import "server-only";

import { existsSync, unlinkSync } from "fs";
import { join } from "path";
import {
  getBuiltinProviderDefaults,
  getBundledModelIds,
  isBuiltinProvider,
} from "@/lib/builtin-providers";
import { getProviderConfiguredBaseUrl, readModelsConfig, readProviderAddedModels } from "@/lib/models-config-store";
import { getStoredApiKeyForMirror } from "@/lib/provider-secret";

const DISCOVERY_APIS = new Set(["openai-completions", "openai-responses"]);
const FETCH_TIMEOUT_MS = 10_000;

export type SnapshotResult =
  | { ok: true; ids: string[]; url: string }
  | { ok: false; error: string };

function collectIds(payload: unknown): string[] {
  let entries: unknown[] | null = null;
  if (Array.isArray(payload)) {
    entries = payload;
  } else if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["data", "models", "result", "items"]) {
      if (Array.isArray(record[key])) {
        entries = record[key] as unknown[];
        break;
      }
    }
  }
  if (!entries) return [];

  const ids: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const id = typeof entry === "string"
      ? entry
      : entry && typeof entry === "object" && typeof (entry as { id?: unknown }).id === "string"
        ? (entry as { id: string }).id
        : "";
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

export async function fetchOpenAiStyleModelIds(name: string): Promise<SnapshotResult> {
  if (!isBuiltinProvider(name)) return { ok: false, error: `${name} is not a built-in provider` };
  const defaults = getBuiltinProviderDefaults(name);
  // A user-configured baseUrl (proxy / private gateway) wins over the bundled one.
  const base = (getProviderConfiguredBaseUrl(name) ?? defaults?.baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!defaults?.api || !DISCOVERY_APIS.has(defaults.api) || !base) {
    return { ok: false, error: "该服务不是 OpenAI 兼容接口，无法在线拉取模型列表 / not an OpenAI-compatible provider" };
  }
  const apiKey = await getStoredApiKeyForMirror(name);
  if (!apiKey) {
    return { ok: false, error: "尚未保存该 Provider 的 API Key，无法在线拉取 / save a key first" };
  }

  const candidates = [`${base}/models`];
  const fallback = `${base}/v1/models`;
  if (fallback !== candidates[0]) candidates.push(fallback);

  const attempts: string[] = [];
  for (const url of candidates) {
    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const ids = collectIds(payload);
        if (ids.length > 0) return { ok: true, ids, url };
        attempts.push(`${url} → 200 (empty list)`);
        continue;
      }
      attempts.push(`${url} → HTTP ${response.status}`);
    } catch (cause) {
      attempts.push(`${url} → ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  return { ok: false, error: attempts.join("; ") };
}


/**
 * omp quirk guard: force-refreshing a provider whose models.yml entry carries
 * custom models can shadow its bundled catalog models in the SQLite model
 * cache (fresh registries then only see the custom rows). Detect the shortfall
 * and heal it by dropping the cache — it rebuilds from bundled + yml on next
 * load.
 */
export function repairModelCacheIfShadowed(
  registry: { getAll(): Array<{ provider: string }> },
  name: string,
  agentDir: string,
): boolean {
  const added = readProviderAddedModels(name);
  if (added.length === 0) return false;

  // Same-id yml entries PATCH bundled rows instead of appending — expected
  // count is the distinct union, never bundled + added.
  const bundledIds = getBundledModelIds(name);
  const expected = new Set([...bundledIds, ...added.map((m) => m.id)]).size;
  const actual = registry.getAll().filter((m) => m.provider === name).length;
  if (actual >= expected) return false;

  dropModelCache(agentDir);
  return true;
}

function dropModelCache(agentDir: string): void {
  for (const suffix of ["", "-shm", "-wal"]) {
    const file = join(agentDir, `models.db${suffix}`);
    try {
      if (existsSync(file)) unlinkSync(file);
    } catch {
      // best-effort heal
    }
  }
}

/**
 * Sweep EVERY provider that carries user-added models in models.yml and heal
 * the SQLite cache when any of them is shadowed. Called on selector reads —
 * a poisoned cache row used to make previously-added models vanish from
 * `/api/models` until the manager dialog happened to be opened.
 */
export function healShadowedProviders(
  registry: { getAll(): Array<{ provider: string }> },
  agentDir: string,
): boolean {
  const raw = readModelsConfig() as { providers?: Record<string, unknown> };
  const providers = raw.providers ?? {};
  let healed = false;
  for (const name of Object.keys(providers)) {
    if (readProviderAddedModels(name).length === 0) continue;
    if (repairModelCacheIfShadowed(registry, name, agentDir)) healed = true;
  }
  return healed;
}
