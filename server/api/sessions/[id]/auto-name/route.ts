import { ApiResponse } from "@/server/http";
import { SessionManager } from "@oh-my-pi/pi-coding-agent";
import { getRpcSession, startRpcSession } from "@/lib/rpc-manager";
import { invalidateSessionListCache, resolveSessionPath } from "@/lib/session-reader";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const filePath = await resolveSessionPath(id);
    if (!filePath) {
      return ApiResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // omp 的 SessionManager.open 是 async。
    const sm = await SessionManager.open(filePath);
    const cwd = sm.getHeader()?.cwd ?? process.cwd();
    const existing = getRpcSession(id);
    const { session } = existing?.isAlive()
      ? { session: existing }
      : await startRpcSession(id, filePath, cwd);

    // omp 内置 generateTitle(firstMessage) 取代了 pi-web 自实现的影子 Agent
    // 标题生成（pi 0.82.1 的 AgentOptions 字段 transport/toolExecution 在 omp 已
    // 移除，systemPrompt 变 string[]，自实现维护成本高；omp 官方实现与内部状态
    // 对齐且尊重 titleSource）。
    const firstUserMessage = session.inner.agent.state.messages
      .find((m: { role: string }) => m.role === "user");
    const firstMessageText = typeof firstUserMessage?.content === "string"
      ? firstUserMessage.content
      : Array.isArray(firstUserMessage?.content)
        ? (firstUserMessage.content.find((b: { type: string }) => b.type === "text") as { text?: string } | undefined)?.text ?? ""
        : "";
    if (!firstMessageText) {
      return ApiResponse.json(
        { error: "The session has no user messages to name" },
        { status: 409 },
      );
    }

    const title = await session.inner.generateTitle(firstMessageText);

    if (!session.isAlive()) {
      return ApiResponse.json(
        { error: "The session was closed while its title was being generated. Please try again." },
        { status: 409 },
      );
    }

    if (title) {
      await session.inner.setSessionName(title, "user");
      invalidateSessionListCache();
    }
    return ApiResponse.json({ title: title ?? null, usage: null });
  } catch (error) {
    return ApiResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
