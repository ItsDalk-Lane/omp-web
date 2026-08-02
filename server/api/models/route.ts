import { stat } from "fs/promises";
import { resolve } from "path";
import {
  ModelRegistry,
  Settings,
  discoverAuthStorage,
  getAgentDir,
} from "@oh-my-pi/pi-coding-agent";
import { loadModelsWithCache, withModelRuntimeError, type ModelsData } from "@/lib/models-cache";
import { getAllowedFileRoots, isExistingFilePathAllowed } from "@/lib/file-access";

export const dynamic = "force-dynamic";

const modelNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function compareModelEntries(
  a: { id: string; name: string; provider: string },
  b: { id: string; name: string; provider: string }
): number {
  return modelNameCollator.compare(a.name || a.id, b.name || b.id)
    || modelNameCollator.compare(a.provider, b.provider)
    || modelNameCollator.compare(a.id, b.id);
}

const THINKING_SUFFIXES = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);

function stripThinkingSuffix(modelRef: string): string {
  const trimmed = modelRef.trim();
  const colonIndex = trimmed.lastIndexOf(":");
  if (colonIndex === -1) return trimmed;
  const suffix = trimmed.substring(colonIndex + 1);
  return THINKING_SUFFIXES.has(suffix) ? trimmed.substring(0, colonIndex) : trimmed;
}

function filterByExactEnabledModels<T extends { id: string; provider: string }>(
  available: readonly T[],
  enabledModels: string[] | undefined,
): readonly T[] {
  if (!enabledModels || enabledModels.length === 0) return available;

  const refs = new Set(enabledModels.map(stripThinkingSuffix).filter(Boolean));
  const visible = available.filter((m) => refs.has(`${m.provider}/${m.id}`) || refs.has(m.id));
  return visible.length > 0 ? visible : available;
}

// omp 的 Model 形状：name/id/provider 直接属性。thinking level 信息由
// session.getAvailableThinkingLevels() 提供（per-session），此处只做只读列表，
// thinking levels 暂返回空 map（前端按需通过 set_thinking_level/get_state 取）。
function modelToEntry(m: { id: string; name?: string; provider: string }) {
  return {
    id: m.id,
    name: (m.name as string | undefined) ?? m.id,
    provider: m.provider,
  };
}

async function loadModels(_cwd: string): Promise<ModelsData> {
  const nameMap = new Map<string, string>();
  let modelList: { id: string; name: string; provider: string }[] = [];
  let defaultModel: { provider: string; modelId: string } | null = null;
  // omp 没有 pi 的 getSupportedThinkingLevels；列表阶段返回空 map。
  const thinkingLevels: Record<string, string[]> = {};
  const thinkingLevelMaps: Record<string, Record<string, string | null>> = {};

  const agentDir = getAgentDir();
  const authStorage = await discoverAuthStorage(agentDir);
  const modelRegistry = new ModelRegistry(authStorage);
  const settings = await Settings.loadReadOnly({ cwd: _cwd, agentDir });

  const available = modelRegistry.getAvailable();
  // omp Settings 通过 model role 键读默认/启用的模型；getEnabledModels/
  // getDefaultProvider/getDefaultModel 这类 pi 0.82.1 方法已不存在。enabledModels
  // 与 defaultModel 的解析在 omp 下需读 settings schema，本阶段保守返回全集 +
  // 无默认（前端取列表第一个或用户已存 session 的模型）。
  const enabledModels: string[] | undefined = undefined;
  const visible = filterByExactEnabledModels(available, enabledModels);
  modelList = visible.map(modelToEntry).sort(compareModelEntries);
  for (const m of visible) {
    const key = `${m.provider}:${m.id}`;
    nameMap.set(key, (m.name as string | undefined) ?? m.id);
  }

  // 尝试从 settings 读默认模型（role="default"）。omp Settings.get 是类型路径，
  // 取不到时安静退化为 null。
  try {
    const defaultRoleModel = settings.getModelRole?.("default");
    if (typeof defaultRoleModel === "string" && defaultRoleModel.includes("/")) {
      const [provider, modelId] = defaultRoleModel.split("/");
      if (provider && modelId && visible.some((m) => m.provider === provider && m.id === modelId)) {
        defaultModel = { provider, modelId };
      }
    }
  } catch {
    // settings schema 路径未稳定，取不到就无默认。
  }

  return withModelRuntimeError(
    { models: Object.fromEntries(nameMap), modelList, defaultModel, thinkingLevels, thinkingLevelMaps },
    undefined,
  );
}

const EMPTY_MODELS: ModelsData = {
  models: {},
  modelList: [],
  defaultModel: null,
  thinkingLevels: {},
  thinkingLevelMaps: {},
};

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
  } catch {
    return Response.json(EMPTY_MODELS);
  }
}
