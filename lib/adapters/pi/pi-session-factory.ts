import {
  createAgentSessionFromServices,
  createAgentSessionServices,
  getAgentDir,
  initTheme,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import {
  bundledExtensionSpecs,
  isExtensionInstalledAsPackage,
  resolveBundledExtensionDir,
} from "../../bundled";
import type { AgentSessionLike } from "../../pi-types";
import { getProjectTrustStatus, projectTrustReloadOptions } from "../../project-trust";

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
  initTheme();
  const agentDir = getAgentDir();
  const sessionManager = input.sessionFile
    ? SessionManager.open(input.sessionFile, undefined)
    : SessionManager.create(input.cwd, undefined);

  let settingsProbe: SettingsManager | null = null;
  let settingsProbeError: unknown;
  try {
    const trustStatus = getProjectTrustStatus(input.cwd, agentDir);
    settingsProbe = SettingsManager.create(input.cwd, agentDir, {
      projectTrusted: trustStatus.trusted,
    });
  } catch (err) {
    settingsProbeError = err;
  }

  const bundledExtensionPaths: string[] = [];
  for (const spec of bundledExtensionSpecs) {
    let installedAsPackage = false;
    try {
      if (settingsProbeError) throw settingsProbeError;
      installedAsPackage = settingsProbe
        ? isExtensionInstalledAsPackage(settingsProbe, spec.packageName)
        : false;
    } catch (err) {
      console.warn(`[pi-web] failed to check installed packages for ${spec.packageName}:`, err instanceof Error ? err.message : err);
    }
    if (installedAsPackage) continue;

    const extensionDir = resolveBundledExtensionDir(spec.packageName);
    if (!extensionDir) continue;
    spec.setup?.({ cwd: input.cwd });
    bundledExtensionPaths.push(extensionDir);
  }

  const services = await createAgentSessionServices({
    cwd: input.cwd,
    agentDir,
    resourceLoaderOptions: {
      ...(bundledExtensionPaths.length > 0
        ? { additionalExtensionPaths: bundledExtensionPaths }
        : {}),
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
    dispose: () => {},
  };
}
