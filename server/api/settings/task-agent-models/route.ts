import { ApiResponse } from "@/server/http";
import {
  getTaskAgentModelOverrides,
  setTaskAgentModelOverrides,
} from "@/lib/models-config-store";

export const dynamic = "force-dynamic";

/**
 * GET/PUT the current `task.agentModelOverrides` setting (per-subagent model
 * overrides stored in omp's config.yml).
 *
 * The value is a map from agent name (e.g. "task", "scout", "sonic") to a
 * model pattern string (e.g. "openai/gpt-4o" or "anthropic/claude-haiku-4-5").
 */
export async function GET() {
  try {
    const overrides = await getTaskAgentModelOverrides();
    return ApiResponse.json(overrides);
  } catch (cause) {
    return ApiResponse.json({ error: String(cause) }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return ApiResponse.json({ error: "Request body must be a JSON object" }, { status: 400 });
    }
    const overrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === "string" && v.trim()) overrides[k] = v.trim();
    }
    await setTaskAgentModelOverrides(overrides);
    return ApiResponse.json({ ok: true });
  } catch (cause) {
    return ApiResponse.json({ error: String(cause) }, { status: 500 });
  }
}
