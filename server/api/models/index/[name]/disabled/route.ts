import { ApiResponse } from "@/server/http";
import { setProviderDisabled } from "@/lib/models-config-store";

export const dynamic = "force-dynamic";

/**
 * Toggle a provider in omp's official `disabledProviders` setting
 * (`<agentDir>/settings.yml`). Disabled providers are skipped by the registry
 * entirely — for ollama / llama.cpp / lm-studio this stops the localhost
 * auto-detection from feeding models into the selector.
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

  let body: { disabled?: unknown } | null = null;
  try {
    body = (await request.json()) as { disabled?: unknown };
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body || typeof body.disabled !== "boolean") {
    return ApiResponse.json({ error: "`disabled` boolean is required" }, { status: 400 });
  }

  try {
    await setProviderDisabled(name, body.disabled);
    return ApiResponse.json({ ok: true, name, disabled: body.disabled });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}
