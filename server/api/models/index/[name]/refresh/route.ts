import { ApiResponse } from "@/server/http";
import { discoverAuthStorage, getAgentDir, ModelRegistry } from "@oh-my-pi/pi-coding-agent";
import { getBuiltinProviderDefaults, isBuiltinProvider, isLocalAutoDetectProvider } from "@/lib/builtin-providers";
import { fetchOpenAiStyleModelIds, repairModelCacheIfShadowed } from "@/lib/live-discovery";
import {
  hasProviderDiscoveryEnabled,
  mergeAddedModels,
  readProviderAddedModels,
} from "@/lib/models-config-store";
import { getStoredApiKeyForMirror } from "@/lib/provider-secret";
import { invalidateModelsCache } from "@/lib/models-cache";

export const dynamic = "force-dynamic";

const SNAPSHOT_APIS = new Set(["openai-completions", "openai-responses"]);

interface SnapshotOutcome {
  fetched: number;
  added: number;
  error?: string;
}

/**
 * Re-pull the live listing with pi-web's URL-shape-correct fetch and merge new
 * ids into the provider's added-models entry (locked read-modify-write — a
 * stale baseline here used to clobber concurrent editor saves). Failures are
 * reported, never thrown.
 */
async function refreshSnapshot(name: string): Promise<SnapshotOutcome | undefined> {
  const defaults = getBuiltinProviderDefaults(name);
  if (!defaults?.api || !SNAPSHOT_APIS.has(defaults.api)) return undefined;
  if (!(await getStoredApiKeyForMirror(name))) return undefined;

  const snap = await fetchOpenAiStyleModelIds(name);
  if (!snap.ok) return { fetched: 0, added: 0, error: snap.error };

  const { added } = await mergeAddedModels(name, snap.ids);
  return { fetched: snap.ids.length, added };
}

/**
 * Force a live refresh of one provider's model list (bypasses the SQLite
 * catalog cache). For ollama / llama.cpp / lm-studio this re-probes the local
 * server and drops stale cached rows (e.g. models deleted on disk); for
 * OpenAI-style providers it also re-pulls the remote listing and persists new
 * model ids.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }
  if (!isBuiltinProvider(name) && !isLocalAutoDetectProvider(name)) {
    return ApiResponse.json(
      { error: "Refresh applies to built-in providers only" },
      { status: 400 },
    );
  }

  try {
    const storage = await discoverAuthStorage(getAgentDir());
    let registry = new ModelRegistry(storage);

    // omp quirk: force-refreshing a provider that carries custom models in
    // models.yml (without omp discovery) drops its bundled catalog models and
    // poisons the model cache. Skip that path — the snapshot fetch below is
    // the live-update mechanism for those providers.
    const ompRefreshSafe = hasProviderDiscoveryEnabled(name) || readProviderAddedModels(name).length === 0;
    if (ompRefreshSafe) {
      await registry.refreshProvider(name, "online").catch(() => undefined);
    }

    if (repairModelCacheIfShadowed(registry, name, getAgentDir())) {
      invalidateModelsCache();
      registry = new ModelRegistry(storage);
    }
    invalidateModelsCache();

    const snapshot = await refreshSnapshot(name);
    if (snapshot) {
      invalidateModelsCache();
      registry = new ModelRegistry(storage);
    }

    const state = registry.getProviderDiscoveryState(name);
    const modelCount = registry.getAll().filter((m) => m.provider === name).length;

    const remoteFailed = ompRefreshSafe && !!state?.error;
    if (remoteFailed && !snapshot) {
      // Nothing succeeded — surface the reason instead of a fake ok.
      return ApiResponse.json({
        ok: false,
        name,
        error: state?.error ?? "refresh failed",
        modelCount,
      });
    }

    return ApiResponse.json({
      ok: true,
      name,
      status: state?.status ?? "ok",
      error: state?.error,
      modelCount,
      snapshot,
    });
  } catch (cause) {
    return ApiResponse.json(
      {
        ok: false,
        name,
        error: cause instanceof Error ? cause.message : String(cause),
      },
      { status: 200 },
    );
  }
}
