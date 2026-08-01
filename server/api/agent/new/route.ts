import { ApiResponse } from "@/server/http";
import { existsSync } from "fs";
import { randomUUID } from "crypto";
import { allowFileRoot } from "@/lib/file-access";
import { invalidateSessionListCache } from "@/lib/session-reader";
import { startRpcSession } from "@/lib/rpc-manager";
import { parseNewSessionCommand } from "@/lib/kernel";
// POST /api/agent/new  body: { cwd: string; type: string; message?: string; ... }
// Spawns a brand-new pi session. Most calls immediately send the first command;
// type:"ensure_session" only creates the runtime so clients can query commands.
// Returns { sessionId, data } where sessionId is pi's real session id.
export async function POST(req: Request) {
  try {
    const body = await req.json() as { cwd?: string; taskId?: string; [key: string]: unknown };
    const { cwd, taskId, ...command } = body;

    if (!cwd || typeof cwd !== "string") {
      return ApiResponse.json({ error: "cwd is required" }, { status: 400 });
    }
    if (!existsSync(cwd)) {
      return ApiResponse.json({ error: `Directory does not exist: ${cwd}` }, { status: 400 });
    }

    // Use a one-time key so startRpcSession's lock doesn't conflict with real session ids
    const { provider, modelId, toolNames, thinkingLevel, ...rawCommand } = command as { provider?: string; modelId?: string; toolNames?: string[]; thinkingLevel?: string; [key: string]: unknown };
    const parsedCommand = parseNewSessionCommand(rawCommand);
    if (!parsedCommand.ok) {
      return ApiResponse.json({ error: parsedCommand.error }, { status: 400 });
    }
    const parsed = parsedCommand.value;

    // Must be unique per request: startRpcSession coalesces concurrent callers
    // that share a key onto one session. Date.now() (ms resolution) collides for
    // requests in the same millisecond, merging two new sessions into one.
    const tempKey = `__new__${randomUUID()}`;
    const { session, realSessionId, runtimeContext } = await startRpcSession(tempKey, "", cwd, toolNames, {
      taskId: taskId as never,
    });

    // 同步文件路由的允许目录缓存（见 server/api/files/[...path]/route.ts），
    // 让新工作目录能立刻通过 /api/files 读取，否则缓存过期前可能短暂返回 403。
    allowFileRoot(cwd);
    invalidateSessionListCache();

    // Apply pre-selected model before sending the prompt
    if (provider && modelId) {
      await session.send({ type: "set_model", provider, modelId });
    }

    // Apply pre-selected thinking level before sending the prompt
    if (thinkingLevel) {
      await session.send({ type: "set_thinking_level", level: thinkingLevel });
    }

    if (parsed.type === "ensure_session") {
      return ApiResponse.json({
        success: true,
        sessionId: realSessionId,
        taskId: runtimeContext.taskId,
        runId: runtimeContext.runId,
        data: null,
      });
    }

    const result = await session.send(parsed);

    return ApiResponse.json({
      success: true,
      sessionId: realSessionId,
      taskId: runtimeContext.taskId,
      runId: runtimeContext.runId,
      data: result,
    });
  } catch (error) {
    return ApiResponse.json({ error: String(error) }, { status: 500 });
  }
}
