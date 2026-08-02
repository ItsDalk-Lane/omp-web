import { ApiResponse } from "@/server/http";
import { resolveSessionPath, buildSessionContext } from "@/lib/session-reader";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(req.url);
  const leafId = url.searchParams.get("leafId") ?? undefined;
  const deferThinking = url.searchParams.has("deferThinking");
  const deferToolResultImages = url.searchParams.has("deferMedia");

  try {
    const filePath = await resolveSessionPath(id);
    if (!filePath) {
      return ApiResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // buildSessionContext 现在接受 filePath + leafId（内部 SessionManager.open
    // 是 async，且 omp 用 sm.branch(leafId) 定位历史 leaf）。
    const context = await buildSessionContext(filePath, leafId, {
      deferThinking,
      deferToolResultImages,
    });

    return ApiResponse.json({ context });
  } catch (error) {
    return ApiResponse.json({ error: String(error) }, { status: 500 });
  }
}
