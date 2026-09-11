import { ApiResponse } from "@/server/http";
import { ModelRegistry, Settings, discoverAuthStorage, getAgentDir } from "@oh-my-pi/pi-coding-agent";
import { filterAvailableModelsByEnabledPatterns } from "@oh-my-pi/pi-coding-agent/config/model-resolver";
import {
  getEnabledModelPatterns,
  migrateLegacyVisibleModelsIfNeeded,
  setEnabledModelPatterns,
} from "@/lib/models-config-store";

export const dynamic = "force-dynamic";

const modelNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Editor for the chat model-selector scope — omp's native `enabledModels`
 * patterns (config.yml, global scope). Same setting the CLI `--models` flag
 * and live sessions honor, so the selector and sessions can never disagree.
 */
export async function GET(): Promise<Response> {
  try {
    await migrateLegacyVisibleModelsIfNeeded();
    const patterns = await getEnabledModelPatterns();
    let warnings = await computeScopeWarnings(patterns);
    // Full available-model list so the visibility editor can render every
    // provider's rows without a second request.
    const authStorage = await discoverAuthStorage(getAgentDir());
    const registry = new ModelRegistry(authStorage);
    // A rejected models.yml (schema violations etc.) silently drops every
    // custom model — surface the loader error next to the list instead.
    const registryError = registry.getError();
    if (registryError) {
      warnings = [
        ...warnings,
        `models.yml 加载失败，自定义模型暂时不可见 / failed to load models.yml, custom models are hidden: ${registryError.message ?? String(registryError)}`,
      ];
    }
    const allModels = registry
      .getAvailable()
      .map((m) => ({
        provider: m.provider,
        id: m.id,
        name: (m.name as string | undefined) ?? m.id,
        reasoning: m.reasoning === true,
        input: Array.isArray(m.input) ? m.input.filter((v): v is "text" | "image" => v === "text" || v === "image") : undefined,
        contextWindow: typeof m.contextWindow === "number" ? m.contextWindow : undefined,
      }))
      .sort((a, b) => a.provider.localeCompare(b.provider) || a.id.localeCompare(b.id));
    return ApiResponse.json({
      allModels,
      patterns: patterns.length > 0 ? patterns : null,
      warnings,
    });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request): Promise<Response> {
  let body: { patterns?: unknown } | null = null;
  try {
    body = await request.json() as { patterns?: unknown };
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (body.patterns !== null && body.patterns !== undefined) {
    if (!Array.isArray(body.patterns) || body.patterns.some((p) => typeof p !== "string")) {
      return ApiResponse.json(
        { error: "patterns must be a list of strings or null" },
        { status: 400 },
      );
    }
  }

  const cleaned = body.patterns == null
    ? []
    : [...new Set((body.patterns as string[]).map((p) => p.trim()).filter(Boolean))]
      .sort((a, b) => modelNameCollator.compare(a, b));

  try {
    // Dry-run before saving: a pattern matching zero models is almost always
    // a typo'd provider id — surface it instead of silently hiding models.
    const warnings = await computeScopeWarnings(cleaned);
    await setEnabledModelPatterns(cleaned.length > 0 ? cleaned : null);
    return ApiResponse.json({ ok: true, patterns: cleaned.length > 0 ? cleaned : null, warnings });
  } catch (cause) {
    return ApiResponse.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 500 },
    );
  }
}

async function computeScopeWarnings(patterns: string[]): Promise<string[]> {
  if (patterns.length === 0) return [];
  try {
    const authStorage = await discoverAuthStorage(getAgentDir());
    const registry = new ModelRegistry(authStorage);
    const available = registry.getAvailable();
    const settings = await Settings.loadReadOnly({ agentDir: getAgentDir() });
    const warnings: string[] = [];
    for (const pattern of patterns) {
      const matched = filterAvailableModelsByEnabledPatterns(available, [pattern], settings);
      if (matched.length === 0) {
        warnings.push(`enabledModels 条目 "${pattern}" 没有匹配到任何可用模型 / matched no available models`);
      }
    }
    return warnings;
  } catch {
    return [];
  }
}
