import { ApiResponse } from "@/server/http";
import { setDefaultModelRole } from "@/lib/models-config-store";

export const dynamic = "force-dynamic";

interface DefaultModelBody {
  provider?: string;
  modelId?: string;
}

/**
 * Set or clear the default model (`modelRoles.default` in omp's config.yml,
 * via the Settings API). Empty strings / null clear the role — an earlier
 * revision rejected the empty form, so the UI's "取消默认" always errored.
 */
export async function PUT(request: Request): Promise<Response> {
  let body: DefaultModelBody | null = null;
  try {
    body = await request.json() as DefaultModelBody;
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body) return ApiResponse.json({ error: "Request body is required" }, { status: 400 });

  const provider = typeof body.provider === "string" ? body.provider.trim() : "";
  const modelId = typeof body.modelId === "string" ? body.modelId.trim() : "";
  const clearing = !provider || !modelId;
  if (!clearing && (!provider || !modelId)) {
    return ApiResponse.json(
      { error: "provider and modelId must be non-empty (or both empty to clear)" },
      { status: 400 },
    );
  }

  try {
    await setDefaultModelRole(clearing ? null : { provider, modelId });
    return ApiResponse.json({
      ok: true,
      defaultModel: clearing ? null : `${provider}/${modelId}`,
    });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}
