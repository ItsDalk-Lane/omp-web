import {
  createAgentSession,
  SessionManager,
} from "@oh-my-pi/pi-coding-agent";
import type { AgentSessionLike } from "../../pi-types";

export interface CreatePiSessionInput {
  cwd: string;
  sessionFile: string;
  toolNames?: string[];
}

export interface PiSessionFactoryResult {
  session: AgentSessionLike;
  realSessionId: string;
  realSessionFile: string | undefined;
  forceEmptySystemPrompt: boolean;
  dispose: () => void;
}

function resolveToolOption(toolNames: string[] | undefined): string[] | undefined {
  if (toolNames === undefined) return undefined;
  return toolNames.length === 0 ? [] : undefined;
}

export async function createPiSession(input: CreatePiSessionInput): Promise<PiSessionFactoryResult> {
  // omp 的 SessionManager.open 现在是 async（pi 0.82.1 是同步）。
  // pi-web 之前传 undefined 作为 sessionDir 第二参数；omp 签名是
  // (cwd, sessionDir?, storage?)，缺省即用 cwd 派生目录。
  const sessionManager = input.sessionFile
    ? await SessionManager.open(input.sessionFile)
    : SessionManager.create(input.cwd);

  const toolsOption = resolveToolOption(input.toolNames);

  // omp 的 CreateAgentSessionOptions 是扁平结构（pi 0.82.1 的
  // resourceLoaderOptions/resourceLoaderReloadOptions 嵌套已取消）。Web 端按
  // 决策禁用所有内置可选功能：MCP、扩展自动发现、subagents(spawns)。
  const { session } = await createAgentSession({
    cwd: input.cwd,
    sessionManager,
    ...(toolsOption !== undefined ? { toolNames: toolsOption } : {}),
    // 禁用内置 MCP / 扩展自动发现 / subagents。
    enableMCP: false,
    disableExtensionDiscovery: true,
    spawns: "",
  });

  return {
    session: session as unknown as AgentSessionLike,
    realSessionId: session.sessionId as string,
    realSessionFile: session.sessionFile as string | undefined,
    forceEmptySystemPrompt: input.toolNames?.length === 0,
    dispose: () => {
      // omp session 没有独立的事件总线订阅需要在这里拆除（上层
      // AgentSessionWrapper 已 subscribe 并持有 unsubscribe）。预留接口保持
      // 调用方签名稳定。
    },
  };
}
