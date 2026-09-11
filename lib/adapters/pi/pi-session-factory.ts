import {
  createAgentSession,
  SessionManager,
  type ExtensionUIContext,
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
  /**
   * omp 的嵌入式宿主 UI 注入点（rpc-ui/ACP 同款）。传 hasUI: true 让 ask
   * 等交互工具注册进工具表；运行期的 select/editor/askDialog 回调由
   * 调用方随后通过本函数注入（pi-web 的实现在 lib/rpc/ask-bridge.ts）。
   */
  setToolUIContext?: (uiContext: ExtensionUIContext, hasUI: boolean) => void;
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
  // hasUI: true 对齐 omp rpc-ui 模式：注册 ask 等交互工具，运行期交互经
  // setToolUIContext 桥接到浏览器。
  const { session, setToolUIContext } = await createAgentSession({
    cwd: input.cwd,
    sessionManager,
    ...(toolsOption !== undefined ? { toolNames: toolsOption } : {}),
    // 禁用内置 MCP / 扩展自动发现 / subagents。
    enableMCP: false,
    disableExtensionDiscovery: true,
    spawns: "",
    hasUI: true,
  });

  return {
    session: session as unknown as AgentSessionLike,
    realSessionId: session.sessionId as string,
    realSessionFile: session.sessionFile as string | undefined,
    forceEmptySystemPrompt: input.toolNames?.length === 0,
    setToolUIContext,
    dispose: () => {
      // omp session 没有独立的事件总线订阅需要在这里拆除（上层
      // AgentSessionWrapper 已 subscribe 并持有 unsubscribe）。预留接口保持
      // 调用方签名稳定。
    },
  };
}
