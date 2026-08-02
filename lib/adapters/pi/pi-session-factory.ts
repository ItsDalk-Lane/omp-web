import {
  createAgentSessionFromServices,
  createAgentSessionServices,
  getAgentDir,
  initTheme,
  SessionManager,
} from "@earendil-works/pi-coding-agent";
import type { AgentSessionLike } from "../../pi-types";
import { projectTrustReloadOptions } from "../../project-trust";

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
}

function resolveToolOption(toolNames: string[] | undefined): string[] | undefined {
  if (toolNames === undefined) return undefined;
  return toolNames.length === 0 ? [] : undefined;
}

export async function createPiSession(input: CreatePiSessionInput): Promise<PiSessionFactoryResult> {
  initTheme();
  const agentDir = getAgentDir();
  const sessionManager = input.sessionFile
    ? SessionManager.open(input.sessionFile, undefined)
    : SessionManager.create(input.cwd, undefined);

  const services = await createAgentSessionServices({
    cwd: input.cwd,
    agentDir,
    resourceLoaderOptions: {
      noExtensions: true,
    },
    resourceLoaderReloadOptions: projectTrustReloadOptions(input.cwd, agentDir),
  });
  const toolsOption = resolveToolOption(input.toolNames);
  const { session } = await createAgentSessionFromServices({
    services,
    sessionManager,
    ...(toolsOption !== undefined ? { tools: toolsOption } : {}),
  });

  return {
    session: session as AgentSessionLike,
    realSessionId: session.sessionId as string,
    realSessionFile: session.sessionFile as string | undefined,
    forceEmptySystemPrompt: input.toolNames?.length === 0,
  };
}
