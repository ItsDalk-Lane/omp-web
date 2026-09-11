import { ApiResponse } from "@/server/http";
import { discoverAuthStorage, getAgentDir, ModelRegistry } from "@oh-my-pi/pi-coding-agent";
import { repairModelCacheIfShadowed } from "@/lib/live-discovery";
import { hasProviderDiscoveryEnabled, readProviderAddedModels } from "@/lib/models-config-store";
import { invalidateModelsCache } from "@/lib/models-cache";

export const dynamic = "force-dynamic";

/**
 * Live models of ONE provider for the model-manager dialog.
 *
 * Deliberately independent of /api/models: that endpoint is scoped by the
 * workspace cwd allow-list (it serves the chat selector), while this one is
 * settings-scoped and must work even with no session open. Cache-first
 * refresh — no network while the SQLite catalog row is fresh, a cheap local
 * probe / single listing fetch otherwise.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }

  try {
    const storage = await discoverAuthStorage(getAgentDir());
    let registry = new ModelRegistry(storage);
    // Skip omp's refresh for custom-model providers (bundled-catalog shadow
    // quirk); the cache still lists what the last successful fetch stored.
    if (hasProviderDiscoveryEnabled(name) || readProviderAddedModels(name).length === 0) {
      try {
        await registry.refreshProvider(name, "online-if-uncached");
      } catch {
        // Providers without any discovery wiring are a no-op; unreachable
        // servers surface as an empty list below, not an error.
      }
    }

    if (repairModelCacheIfShadowed(registry, name, getAgentDir())) {
      invalidateModelsCache();
      registry = new ModelRegistry(storage);
    }
    invalidateModelsCache();

    const models = registry
      .getAvailable()
      .filter((m) => m.provider === name)
      .map((m) => ({ id: m.id, name: (m.name as string | undefined) ?? m.id }));
    return ApiResponse.json({ ok: true, name, models });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}
