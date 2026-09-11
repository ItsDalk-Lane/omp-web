import { ApiResponse } from "@/server/http";
import { getBuiltinProviderDefaults } from "@/lib/builtin-providers";
import {
  mergeAddedModels,
  setProviderDiscoveryEnabled,
} from "@/lib/models-config-store";
import { fetchOpenAiStyleModelIds } from "@/lib/live-discovery";

export const dynamic = "force-dynamic";

function baseUrlSupportsOmpDiscovery(name: string): boolean {
  const base = (getBuiltinProviderDefaults(name)?.baseUrl ?? "").trim().replace(/\/+$/, "");
  return base.endsWith("/v1");
}

/**
 * Toggle "auto-fetch latest models" for a built-in provider.
 *
 * Enabling runs the pi-web snapshot fetch FIRST (correct URL shape for every
 * OpenAI-compatible base) and merges the fetched ids into the added-models
 * list, so the newest upstream models are immediately usable in sessions. For
 * /v1-shaped bases omp's own discovery is also written, giving continuous
 * background updates on top of the snapshot.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }

  let body: { enabled?: unknown } | null = null;
  try {
    body = (await request.json()) as { enabled?: unknown };
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body || typeof body.enabled !== "boolean") {
    return ApiResponse.json({ error: "`enabled` boolean is required" }, { status: 400 });
  }

  try {
    if (!body.enabled) {
      // Only the omp discovery field is removed; snapshot-fetched added
      // models stay until the user clears them in the manager.
      await setProviderDiscoveryEnabled(name, false);
      return ApiResponse.json({ ok: true, name, enabled: false });
    }

    const snap = await fetchOpenAiStyleModelIds(name);
    let added = 0;
    if (snap.ok) {
      const merged = await mergeAddedModels(name, snap.ids);
      added = merged.added;
    }

    const ompDiscovery = baseUrlSupportsOmpDiscovery(name);
    if (ompDiscovery) {
      await setProviderDiscoveryEnabled(name, true);
    }

    if (!snap.ok && !ompDiscovery) {
      return ApiResponse.json(
        { ok: false, name, error: snap.error, added: 0 },
        { status: 200 },
      );
    }

    return ApiResponse.json({
      ok: true,
      name,
      enabled: true,
      fetched: snap.ok ? snap.ids.length : 0,
      added,
      ompDiscovery,
      warning: snap.ok ? undefined : snap.error,
    });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 400 },
    );
  }
}
