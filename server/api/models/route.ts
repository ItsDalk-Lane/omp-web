import { stat } from "fs/promises";
import { resolve } from "path";
import {
  ModelRegistry,
  Settings,
  discoverAuthStorage,
  getAgentDir,
} from "@oh-my-pi/pi-coding-agent";
import { filterAvailableModelsByEnabledPatterns } from "@oh-my-pi/pi-coding-agent/config/model-resolver";
import { loadModelsWithCache, withModelRuntimeError, type ModelsData } from "@/lib/models-cache";
import {
  getDefaultModelRole,
  migrateLegacyVisibleModelsIfNeeded,
} from "@/lib/models-config-store";
import { healShadowedProviders } from "@/lib/live-discovery";
import { getAllowedFileRoots, isExistingFilePathAllowed } from "@/lib/file-access";

export const dynamic = "force-dynamic";

const modelNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function compareModelEntries(
  a: { id: string; name: string; provider: string },
  b: { id: string; name: string; provider: string },
): number {
  return modelNameCollator.compare(a.name || a.id, b.name || b.id)
    || modelNameCollator.compare(a.provider, b.provider)
    || modelNameCollator.compare(a.id, b.id);
}

function modelToEntry(m: { id: string; name?: string; provider: string }) {
  return {
    id: m.id,
    name: (m.name as string | undefined) ?? m.id,
    provider: m.provider,
  };
}

// A poisoned/invalid models.yml used to make the route answer with an empty
// list and no explanation — the model selector went blank and user-added
// models "disappeared". Failures are reported through `modelError` instead.
const EMPTY_MODELS: ModelsData = {
  models: {},
  modelList: [],
  defaultModel: null,
  thinkingLevels: {},
  thinkingLevelMaps: {},
};

async function loadModels(_cwd: string): Promise<ModelsData> {
  await migrateLegacyVisibleModelsIfNeeded();

  const nameMap = new Map<string, string>();
  let modelList: { id: string; name: string; provider: string }[] = [];
  let defaultModel: { provider: string; modelId: string } | null = null;
  const thinkingLevels: Record<string, string[]> = {};
  const thinkingLevelMaps: Record<string, Record<string, string | null>> = {};

  const agentDir = getAgentDir();
  const authStorage = await discoverAuthStorage(agentDir);
  let registry = new ModelRegistry(authStorage);
  // Self-heal the SQLite model cache: a shadowed row drops bundled and/or
  // user-added models from every fresh registry until the cache is rebuilt.
  if (healShadowedProviders(registry, agentDir)) {
    registry = new ModelRegistry(authStorage);
  }
  const available = registry.getAvailable();

  // Selector scope = omp's native `enabledModels` (shared with the CLI and
  // live sessions, glob-aware). Delegate matching to the SDK's own resolver;
  // a non-empty scope that matches nothing falls back to every available
  // model instead of stranding the user with an empty selector.
  const settings = await Settings.loadReadOnly({ cwd: _cwd, agentDir });
  const rawPatterns = settings.get("enabledModels");
  const patterns = Array.isArray(rawPatterns)
    ? rawPatterns.filter((v): v is string => typeof v === "string")
    : [];
  let visible = patterns.length > 0
    ? filterAvailableModelsByEnabledPatterns(available, patterns, settings)
    : available;
  let warning: string | undefined;
  if (patterns.length > 0 && visible.length === 0) {
    visible = available;
    warning = "enabledModels 未匹配到任何可用模型，已暂时显示全部模型 / no models matched enabledModels; showing all";
  }

  modelList = visible.map(modelToEntry).sort(compareModelEntries);
  for (const m of visible) {
    const key = `${m.provider}:${m.id}`;
    nameMap.set(key, (m.name as string | undefined) ?? m.id);
  }

  const defaultRole = await getDefaultModelRole();
  if (
    defaultRole
    && visible.some((m) => m.provider === defaultRole.provider && m.id === defaultRole.modelId)
  ) {
    defaultModel = defaultRole;
  }

  const registryError = registry.getError();
  const data: ModelsData = {
    models: Object.fromEntries(nameMap),
    modelList,
    defaultModel,
    thinkingLevels,
    thinkingLevelMaps,
  };
  return withModelRuntimeError(
    warning ? { ...data, modelWarning: warning } : data,
    registryError ? String(registryError.message ?? registryError) : undefined,
  );
}

export async function GET(req: Request) {
  const requestedCwd = new URL(req.url).searchParams.get("cwd") || process.cwd();
  const cwd = resolve(requestedCwd);

  let cwdStat;
  try {
    cwdStat = await stat(cwd);
  } catch {
    return Response.json({ error: `Directory does not exist: ${cwd}` }, { status: 400 });
  }
  if (!cwdStat.isDirectory()) {
    return Response.json({ error: `Not a directory: ${cwd}` }, { status: 400 });
  }
  const allowedRoots = await getAllowedFileRoots();
  if (!isExistingFilePathAllowed(cwd, allowedRoots)) {
    return Response.json({ error: "Access denied" }, { status: 403 });
  }

  try {
    return Response.json(await loadModelsWithCache(cwd, () => loadModels(cwd)));
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return Response.json({
      ...EMPTY_MODELS,
      modelError: `模型列表加载失败 / failed to load models: ${message}`,
    });
  }
}
