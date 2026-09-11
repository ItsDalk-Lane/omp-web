import { ApiResponse } from "@/server/http";
import { getRpcSession } from "@/lib/rpc-manager";
import type { AskDialogResultItemPayload, AskUiResolution } from "@/lib/rpc/ask-bridge";

// POST /api/agent/[id]/ask - Answer a pending interactive request (ask tool)
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = getRpcSession(id);
  if (!session || !session.isAlive()) {
    return ApiResponse.json({ error: "Session not running" }, { status: 404 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return ApiResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const body = rawBody as { requestId?: unknown; action?: unknown; results?: unknown; value?: unknown; confirmed?: unknown };
  if (typeof body.requestId !== "string" || body.requestId.length === 0) {
    return ApiResponse.json({ error: "Missing requestId" }, { status: 400 });
  }
  const action = body.action;
  let resolution: AskUiResolution;
  if (action === "cancel" || action === "chat") {
    resolution = { action };
  } else if (action === "submit") {
    const results = Array.isArray(body.results)
      ? body.results.filter(
          (item): item is AskDialogResultItemPayload =>
            !!item && typeof item === "object" &&
            typeof (item as AskDialogResultItemPayload).id === "string" &&
            Array.isArray((item as AskDialogResultItemPayload).selectedOptions),
        )
      : undefined;
    resolution = {
      action: "submit",
      ...(results !== undefined ? { results } : {}),
      ...(typeof body.value === "string" ? { value: body.value } : {}),
      ...(typeof body.confirmed === "boolean" ? { confirmed: body.confirmed } : {}),
    };
  } else {
    return ApiResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const resolved = session.resolveAskRequest(body.requestId, resolution);
  if (!resolved) {
    // 已被其它标签页回答 / 服务端超时自动处理。
    return ApiResponse.json({ error: "Unknown or already-resolved requestId" }, { status: 409 });
  }
  return ApiResponse.json({ success: true });
}
