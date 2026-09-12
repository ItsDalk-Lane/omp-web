/**
 * Single owner of the web-managed model/provider configuration.
 *
 * Storage layout (pi-Desktop-style "one file, wholesale document" discipline):
 * - `~/.omp/agent/models.yml` — user providers incl. added models and the
 *   inline-key mirror required by omp's validator. ALL writes go through
 *   {@link mutateModelsDocument}: an in-process mutex plus omp's `withFileLock`
 *   guard the read-modify-write cycle, and every mutation validates against
 *   the SDK schema before an atomic replace. The editor PUTs the WHOLE
 *   providers document (see {@link saveProvidersDocument}) — there are no
 *   per-provider incremental merges left to race or drop data.
 * - `~/.omp/agent/agent.db` (AuthStorage) — API keys. The db write happens
 *   BEFORE the yml write so the yml mirror always reflects the newest key.
 * - `~/.omp/agent/config.yml` (omp `Settings`) — `enabledModels` (selector
 *   scope, glob-aware, shared with CLI/sessions), `disabledProviders`, and
 *   `modelRoles.default`. ALWAYS via the Settings API; never raw-file writes
 *   (an earlier revision wrote `settings.yml`, a file omp never reads — those
 *   two features silently no-opped until this was found).
 */
import "server-only";

import { existsSync, readFileSync, writeFileSync, renameSync, chmodSync } from "fs";
import { dirname, join } from "path";
import { ModelsConfigFile } from "@oh-my-pi/pi-coding-agent/config/models-config";
import { withFileLock } from "@oh-my-pi/pi-utils/file-lock";
import { Settings, getAgentDir } from "@oh-my-pi/pi-coding-agent";
import { resolvePiWebDataDir } from "@/lib/persistence/data-directory";
import { invalidateModelsCache } from "@/lib/models-cache";
import {
  LOCAL_AUTO_DETECT_PROVIDER_IDS,
  OPENAI_STYLE_DISCOVERY_TYPE,
  getBuiltinProviderCatalog,
  getBuiltinProviderDefaults,
  isBuiltinProvider,
  isLocalAutoDetectProvider,
  supportsLiveModelSnapshot,
  supportsOpenAiStyleDiscovery,
  type BuiltinProviderMeta,
} from "@/lib/builtin-providers";
import { getStoredApiKeyForMirror, removeApiKey, saveApiKey } from "@/lib/provider-secret";

export interface ProviderSummary {
  name: string;
  baseUrl?: string;
  api?: string;
  auth?: "apiKey" | "none" | "oauth";
  hasApiKey: boolean;
  discovery?: { type: string };
  models: ProviderModelSummary[];
  modelCount: number;
  isBuiltin: boolean;
  /** Present on built-in catalog providers. */
  label?: string;
  defaultModel?: string;
  envVars?: string[];
  /** Built-ins that need OAuth / cloud credentials stay CLI-managed (no web key save). */
  cliManaged?: boolean;
  /** How the provider's active credential is backed: stored credential vs env var. */
  authSource?: "stored" | "env";
  /** omp probes this provider on localhost automatically (ollama, llama.cpp, lm-studio). */
  localAutoDetect?: boolean;
  /** Provider is excluded via the official `disabledProviders` setting. */
  providerDisabled?: boolean;
  /** Server exposes a standard GET /models listing usable as live discovery. */
  discoveryCapable?: boolean;
  /** pi-web snapshot fetch applies (OpenAI-compatible, credential-based). */
  snapshotCapable?: boolean;
}

export interface ProviderModelSummary {
  id: string;
  name?: string;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  input?: ("text" | "image")[];
  supportsTools?: boolean;
  cost?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
  };
}

export interface ModelsConfigSummary {
  providers: ProviderSummary[];
  defaultModel: { provider: string; modelId: string } | null;
}

export interface ProviderConfigInput {
  baseUrl?: string;
  api?: string;
  auth?: "apiKey" | "none" | "oauth";
  headers?: Record<string, string>;
  compat?: Record<string, unknown>;
  models?: ProviderModelSummary[];
  modelOverrides?: Record<string, unknown>;
  discovery?: { type: string };
  disableStrictTools?: boolean;
  transport?: "pi-native";
}

// ─── errors ─────────────────────────────────────────────────────────────────

export class ModelsConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelsConfigValidationError";
  }
}

/**
 * An entry that defines custom models needs a credential (inline key mirror)
 * to satisfy omp's validator. Removing the key would silently delete the
 * models — refuse instead and let the user decide (clear the models first).
 */
export class ProviderModelsNeedKeyError extends Error {
  constructor(provider: string) {
    super(
      `Provider ${provider}: 自定义模型需要一个已保存的 API Key（否则无法写入 models.yml）/ added models require a saved API key`,
    );
    this.name = "ProviderModelsNeedKeyError";
  }
}

// ─── models.yml document IO ─────────────────────────────────────────────────

function resolveModelsPath(): string {
  return ModelsConfigFile.path();
}

function resolveModelsAltPath(): string | null {
  const base = resolveModelsPath();
  if (base.endsWith(".yml")) return `${base.slice(0, -4)}.yaml`;
  if (base.endsWith(".yaml")) return null;
  return null;
}

function readRawConfig(): Record<string, unknown> {
  const basePath = resolveModelsPath();
  const altPath = resolveModelsAltPath();

  let content: string | null = null;
  for (const candidate of [basePath, altPath]) {
    if (!candidate) continue;
    if (!existsSync(candidate)) continue;
    content = readFileSync(candidate, "utf8");
    break;
  }
  if (content === null) return {};
  const trimmed = content.trim();
  if (!trimmed) return {};

  try {
    const parsed = Bun.YAML.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, unknown>;
  } catch (cause) {
    throw new Error(`Failed to parse ${basePath}: ${String(cause)}`);
  }
}

export function readModelsConfig(): unknown {
  return readRawConfig();
}

function validateConfig(config: unknown): void {
  const schema = ModelsConfigFile.schema;
  const checked = schema(config);
  if (checked instanceof Error) {
    const summary = (checked as { summary?: string; message?: string }).summary
      ?? (checked as { message?: string }).message
      ?? String(checked);
    throw new ModelsConfigValidationError(`models.yml 校验失败：${summary}`);
  }
}

function atomicWrite(path: string, content: string): void {
  const dir = dirname(path);
  if (!existsSync(dir)) {
    throw new Error(`Agent dir not found: ${dir}`);
  }
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, content, "utf8");
  renameSync(tmp, path);
}

function writeRawConfig(config: unknown): void {
  validateConfig(config);
  const serialized = Bun.YAML.stringify(config, null, 2);
  atomicWrite(resolveModelsPath(), serialized);
  chmodSync(resolveModelsPath(), 0o600);
  // omp's ModelsConfigFile is a module-level singleton whose tryLoad() caches
  // the parse FOREVER (config-file.ts: `if (this.#cache) return this.#cache`).
  // We write around it, so every in-process ModelRegistry would keep seeing
  // the boot-time snapshot until the process restarts. Invalidate explicitly
  // after each write so subsequent registries re-read from disk.
  try {
    ModelsConfigFile.invalidate();
  } catch {
    // Older SDK revisions may not expose the instance method.
  }
}

/**
 * Serialize every models.yml mutation. Two layers:
 * 1. In-process promise chain — concurrent route handlers in this Hono server
 *    queue up instead of interleaving their read-modify-write cycles.
 * 2. omp's `withFileLock` — cross-process safety against the omp CLI editing
 *    the same file (lock file `<path>.lock`, stale-holder reaping built in).
 */
let writeChain: Promise<unknown> = Promise.resolve();

export function mutateModelsDocument<T>(
  fn: (doc: Record<string, unknown>) => Promise<T> | T,
): Promise<T> {
  const run = async (): Promise<T> => {
    const path = resolveModelsPath();
    return withFileLock(path, async () => {
      const doc = readRawConfig();
      const result = await fn(doc);
      invalidateModelsCache();
      return result;
    });
  };
  const next = writeChain.then(run, run);
  writeChain = next.catch(() => undefined);
  return next;
}

/** Write the full providers map (document root preserved otherwise). */
function writeProvidersDocument(
  doc: Record<string, unknown>,
  providers: Record<string, unknown>,
): void {
  doc.providers = providers;
  writeRawConfig(doc);
}

// ─── model entry normalization ──────────────────────────────────────────────

function normalizeAddedModelEntries(models: NonNullable<ProviderConfigInput["models"]>): Record<string, unknown>[] {
  return models
    .filter((m) => !!m && typeof m.id === "string" && m.id.trim().length > 0)
    .map((m) => {
      const entry: Record<string, unknown> = { id: m.id.trim() };
      if (m.name) entry.name = m.name;
      if (typeof m.contextWindow === "number") entry.contextWindow = m.contextWindow;
      if (typeof m.maxTokens === "number") entry.maxTokens = m.maxTokens;
      if (typeof m.reasoning === "boolean") entry.reasoning = m.reasoning;
      if (Array.isArray(m.input)) entry.input = [...m.input];
      if (typeof m.supportsTools === "boolean") entry.supportsTools = m.supportsTools;
      if (m.cost && typeof m.cost === "object") {
        // omp's validator requires ALL FOUR cost keys as numbers; a partial
        // object makes it reject the whole file and silently drop every
        // custom model of the provider. Fill gaps with 0 instead.
        const hasAny = (["input", "output", "cacheRead", "cacheWrite"] as const).some(
          (key) => typeof m.cost?.[key] === "number",
        );
        if (hasAny) {
          entry.cost = {
            input: typeof m.cost.input === "number" ? m.cost.input : 0,
            output: typeof m.cost.output === "number" ? m.cost.output : 0,
            cacheRead: typeof m.cost.cacheRead === "number" ? m.cost.cacheRead : 0,
            cacheWrite: typeof m.cost.cacheWrite === "number" ? m.cost.cacheWrite : 0,
          };
        }
      }
      return entry;
    });
}

function isProviderEntry(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// ─── wholesale document save (PUT /api/models-config) ───────────────────────

export interface SaveProvidersDocumentInput {
  /** The COMPLETE desired set of user-configured providers, keyed by name. */
  providers: Record<string, ProviderConfigInput>;
  /** Plaintext keys being saved/rotated this request (written to agent.db first). */
  apiKeys?: Record<string, string>;
  /** Providers whose credential should be removed this request. */
  removeApiKeys?: string[];
}

/**
 * Replace the whole user-providers section of models.yml in one locked,
 * validated write. Providers present in the current file but absent from
 * `providers` are deleted (their agent.db credentials are removed too);
 * untouched providers keep their existing inline key mirror.
 *
 * Mirroring rule: any entry that defines `models` with auth ≠ "none" must
 * carry an inline apiKey (omp's validator rejects it otherwise, poisoning the
 * whole file). Key resolution order: `apiKeys[name]` → stored db key → the
 * entry's current yml value. Missing everywhere → ProviderModelsNeedKeyError.
 */
export async function saveProvidersDocument(input: SaveProvidersDocumentInput): Promise<void> {
  const names = Object.keys(input.providers);
  for (const name of names) {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
      throw new ModelsConfigValidationError(
        `Provider name may only contain letters, digits, '_' and '-': ${name}`,
      );
    }
  }
  const removing = new Set(input.removeApiKeys ?? []);

  // Phase 1 — validate + normalize every desired entry (no IO yet).
  const normalized: Record<string, Record<string, unknown>> = {};
  for (const name of names) {
    const raw = input.providers[name] ?? {};
    const models = Array.isArray(raw.models) ? raw.models : [];
    const normalizedModels = normalizeAddedModelEntries(models);

    if (!isBuiltinProvider(name) && normalizedModels.length === 0) {
      throw new ModelsConfigValidationError(
        `Provider ${name}: 自定义 Provider 至少需要一个模型 / at least one model is required`,
      );
    }

    if (removing.has(name) && normalizedModels.length > 0 && raw.auth !== "none") {
      throw new ProviderModelsNeedKeyError(name);
    }

    const entry: Record<string, unknown> = {};
    if (typeof raw.baseUrl === "string" && raw.baseUrl.trim()) entry.baseUrl = raw.baseUrl.trim();
    if (typeof raw.api === "string" && raw.api) entry.api = raw.api;
    if (raw.auth === "apiKey" || raw.auth === "none" || raw.auth === "oauth") entry.auth = raw.auth;
    if (raw.headers && Object.keys(raw.headers).length > 0) entry.headers = raw.headers;
    if (raw.compat && Object.keys(raw.compat).length > 0) entry.compat = raw.compat;
    if (raw.modelOverrides && Object.keys(raw.modelOverrides).length > 0) entry.modelOverrides = raw.modelOverrides;
    if (raw.discovery && typeof raw.discovery.type === "string") entry.discovery = { type: raw.discovery.type };
    if (raw.disableStrictTools === true) entry.disableStrictTools = true;
    if (raw.transport === "pi-native") entry.transport = "pi-native";

    if (normalizedModels.length > 0) {
      // Added models must stay routable: the registry drops custom entries
      // without an `api`; without a baseUrl they lose the bundled endpoint.
      const defaults = isBuiltinProvider(name) ? getBuiltinProviderDefaults(name) : undefined;
      if (!entry.api && defaults?.api) entry.api = defaults.api;
      if (!entry.baseUrl && defaults?.baseUrl) entry.baseUrl = defaults.baseUrl;
      if (entry.auth !== "none") entry.auth = "apiKey";
      entry.models = normalizedModels;
    } else if (isBuiltinProvider(name)) {
      // A built-in configured with just an API key needs no models.yml
      // footprint — the bundled catalog already knows everything, and a bare
      // {auth:"apiKey"} shell is rejected by omp's validator (poisoning the
      // whole file). Keep the entry only when it carries a field the
      // validator accepts for model-less entries.
      const validatorField = ["baseUrl", "headers", "compat", "modelOverrides", "discovery", "disableStrictTools", "transport"]
        .some((k) => k in entry);
      const authNone = entry.auth === "none";
      if (!validatorField && !authNone) continue;
    }

    normalized[name] = entry;
  }

  // Phase 2 — credential writes (agent.db) BEFORE the yml write, so the yml
  // mirror is computed from the freshest key. Failures abort before any yml
  // mutation; credentials are never left half-applied silently.
  for (const [name, key] of Object.entries(input.apiKeys ?? {})) {
    if (typeof key === "string" && key.trim()) await saveApiKey(name, key.trim());
  }
  const currentDoc = readRawConfig() as { providers?: Record<string, unknown> };
  const currentProviders = currentDoc.providers ?? {};
  const deletions = Object.keys(currentProviders).filter((name) => !(name in input.providers));
  for (const name of [...removing, ...deletions]) {
    await removeApiKey(name).catch(() => undefined);
  }

  // Phase 3 — resolve inline key mirrors, then replace the section under lock.
  const mirrors: Record<string, string> = {};
  for (const [name, entry] of Object.entries(normalized)) {
    const entryModelCount = Array.isArray(entry.models) ? (entry.models as unknown[]).length : 0;
    if (entryModelCount === 0 || entry.auth === "none") continue;
    const rotated = input.apiKeys?.[name]?.trim();
    if (rotated) {
      mirrors[name] = rotated;
      continue;
    }
    const stored = await getStoredApiKeyForMirror(name);
    if (stored) {
      mirrors[name] = stored;
      continue;
    }
    const existing = currentProviders[name];
    const existingKey = isProviderEntry(existing) && typeof existing.apiKey === "string"
      ? existing.apiKey
      : undefined;
    if (existingKey) {
      mirrors[name] = existingKey;
    } else {
      throw new ProviderModelsNeedKeyError(name);
    }
  }

  await mutateModelsDocument((doc) => {
    const prior = (doc.providers as Record<string, unknown> | undefined) ?? {};
    const next: Record<string, unknown> = {};
    for (const [name, entry] of Object.entries(normalized)) {
      const merged: Record<string, unknown> = { ...entry };
      if (mirrors[name]) merged.apiKey = mirrors[name];
      else if (removing.has(name)) delete merged.apiKey;
      else if (isProviderEntry(prior[name]) && typeof prior[name].apiKey === "string") {
        // Untouched providers keep whatever inline key omp/CLI put there.
        merged.apiKey = prior[name].apiKey;
      }
      for (const [key, value] of Object.entries(merged)) {
        if (value === undefined || value === null) delete merged[key];
      }
      next[name] = merged;
    }
    writeProvidersDocument(doc, next);
  });
}

// ─── per-feature locked mutations (refresh / discovery routes) ──────────────

/**
 * Merge fetched model ids into a provider's added-model list under the lock
 * (a plain read-modify-write here used to lose concurrent editor saves).
 * Existing rows are preserved; new ids append as tool-capable entries.
 */
export async function mergeAddedModels(
  name: string,
  fetchedIds: string[],
): Promise<{ added: number; total: number }> {
  if (!isBuiltinProvider(name)) throw new Error(`${name} is not a built-in provider`);
  const mirrorKey = await getStoredApiKeyForMirror(name);
  if (fetchedIds.length > 0 && !mirrorKey) throw new ProviderModelsNeedKeyError(name);

  return mutateModelsDocument((doc) => {
    const providers = { ...((doc.providers as Record<string, unknown>) ?? {}) };
    const existing = isProviderEntry(providers[name]) ? providers[name] : {};
    const current = summarizeModels(existing.models).map((m) => ({
      id: m.id,
      name: m.name,
      contextWindow: m.contextWindow,
      maxTokens: m.maxTokens,
      reasoning: m.reasoning,
      input: m.input,
      supportsTools: m.supportsTools,
    }));
    const currentIds = new Set(current.map((m) => m.id));
    const additions: string[] = [];
    for (const id of fetchedIds) {
      if (id && !currentIds.has(id)) {
        currentIds.add(id);
        additions.push(id);
      }
    }
    const mergedModels = [...current, ...additions.map((id) => ({ id, supportsTools: true }))];
    if (additions.length === 0) return { added: 0, total: current.length };

    const defaults = getBuiltinProviderDefaults(name);
    const next: Record<string, unknown> = { ...existing };
    if (!next.api && defaults?.api) next.api = defaults.api;
    if (!next.baseUrl && defaults?.baseUrl) next.baseUrl = defaults.baseUrl;
    next.auth = "apiKey";
    next.models = normalizeAddedModelEntries(mergedModels as ProviderModelSummary[]);
    if (mirrorKey) next.apiKey = mirrorKey;
    providers[name] = next;
    writeProvidersDocument(doc, providers);
    return { added: additions.length, total: mergedModels.length };
  });
}

/** Whether omp's own discovery is currently enabled for the provider. */
export function hasProviderDiscoveryEnabled(name: string): boolean {
  const raw = readRawConfig() as { providers?: Record<string, unknown> };
  const entry = (raw.providers ?? {})[name];
  if (!isProviderEntry(entry)) return false;
  const discovery = entry.discovery;
  return isProviderEntry(discovery) && typeof discovery.type === "string";
}

/** Provider-level baseUrl from models.yml when the user configured one. */
export function getProviderConfiguredBaseUrl(name: string): string | undefined {
  const raw = readRawConfig() as { providers?: Record<string, unknown> };
  const entry = (raw.providers ?? {})[name];
  if (!isProviderEntry(entry)) return undefined;
  const baseUrl = entry.baseUrl;
  return typeof baseUrl === "string" && baseUrl.trim() ? baseUrl.trim() : undefined;
}

/** Currently persisted added-model rows for a provider (yml entry only). */
export function readProviderAddedModels(name: string): ProviderModelSummary[] {
  const raw = readRawConfig() as { providers?: Record<string, unknown> };
  const entry = (raw.providers ?? {})[name];
  return isProviderEntry(entry) ? summarizeModels(entry.models) : [];
}

function summarizeModels(models: unknown): ProviderModelSummary[] {
  if (!Array.isArray(models)) return [];
  return models
    .filter((m): m is Record<string, unknown> => isProviderEntry(m))
    .map((m) => ({
      id: typeof m.id === "string" ? m.id : "",
      name: typeof m.name === "string" ? m.name : undefined,
      contextWindow: typeof m.contextWindow === "number" ? m.contextWindow : undefined,
      maxTokens: typeof m.maxTokens === "number" ? m.maxTokens : undefined,
      reasoning: typeof m.reasoning === "boolean" ? m.reasoning : undefined,
      input: Array.isArray(m.input) ? (m.input.filter((v): v is "text" | "image" => v === "text" || v === "image")) : undefined,
      supportsTools: typeof m.supportsTools === "boolean" ? m.supportsTools : undefined,
    }))
    .filter((m) => m.id.length > 0);
}

function summarizeProvider(name: string, raw: unknown, hasApiKey: boolean): ProviderSummary {
  const entry = isProviderEntry(raw) ? raw : {};
  const discovery = entry.discovery;
  return {
    name,
    baseUrl: typeof entry.baseUrl === "string" ? entry.baseUrl : undefined,
    api: typeof entry.api === "string" ? entry.api : undefined,
    auth: entry.auth === "apiKey" || entry.auth === "none" || entry.auth === "oauth" ? entry.auth : undefined,
    hasApiKey,
    discovery: isProviderEntry(discovery) && typeof discovery.type === "string"
      ? { type: discovery.type }
      : undefined,
    models: summarizeModels(entry.models),
    modelCount: summarizeModels(entry.models).length,
    // Upgraded by enrichWithCatalog against the bundled catalog.
    isBuiltin: false,
  };
}

/** Active-credential backing for a provider, derived from AuthStorage cascade. */
export interface BuiltinAuthState {
  source: "stored" | "env";
}

function enrichWithCatalog(
  summary: ProviderSummary,
  meta: BuiltinProviderMeta | undefined,
  authState: BuiltinAuthState | undefined,
): ProviderSummary {
  if (!meta) return { ...summary, isBuiltin: false };
  const modelCount = Math.max(summary.modelCount, meta.modelCount);
  return {
    ...summary,
    isBuiltin: true,
    label: meta.label,
    defaultModel: meta.defaultModel || undefined,
    envVars: [...meta.envVars],
    cliManaged: meta.cliManaged,
    authSource: authState?.source,
    localAutoDetect: isLocalAutoDetectProvider(meta.id),
    discoveryCapable: supportsOpenAiStyleDiscovery(meta),
    snapshotCapable: supportsLiveModelSnapshot(meta),
    modelCount,
  };
}

let catalogByIdCache: Map<string, BuiltinProviderMeta> | null = null;

function getCatalogById(): Map<string, BuiltinProviderMeta> {
  if (!catalogByIdCache) {
    catalogByIdCache = new Map(getBuiltinProviderCatalog().map((meta) => [meta.id, meta]));
  }
  return catalogByIdCache;
}

export function listProviderSummaries(
  knownCredentialProviders: string[],
  builtinAuthStates?: Record<string, BuiltinAuthState | undefined>,
): ModelsConfigSummary {
  const raw = readRawConfig() as { providers?: Record<string, unknown> };
  const providersRaw = raw.providers ?? {};
  const credentialSet = new Set(knownCredentialProviders);
  const catalogById = getCatalogById();

  // One row per name: yml entries merge into their catalog meta when the user
  // overrides a built-in; the rest are custom providers.
  const seen = new Set<string>();
  const userRows: ProviderSummary[] = Object.entries(providersRaw)
    .filter(([, value]) => isProviderEntry(value))
    .map(([name, value]) => {
      seen.add(name);
      const state = builtinAuthStates?.[name];
      return enrichWithCatalog(
        summarizeProvider(name, value, credentialSet.has(name) || !!state),
        catalogById.get(name),
        state,
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // Catalog providers without a models.yml entry — configured ones show as
  // usable rows, unconfigured ones render in the picker.
  const builtinRows: ProviderSummary[] = getBuiltinProviderCatalog()
    .filter((meta) => !seen.has(meta.id))
    .map((meta) => {
      const state = builtinAuthStates?.[meta.id];
      return enrichWithCatalog(summarizeProvider(meta.id, {}, !!state), meta, state);
    });

  // llama.cpp is an implicit registry probe but absent from the bundled
  // catalog — synthesize management rows for any local-detect id it lacks.
  const LOCAL_LABELS: Record<string, string> = {
    ollama: "Ollama",
    "llama.cpp": "llama.cpp",
    "lm-studio": "LM Studio",
  };
  const localRows: ProviderSummary[] = LOCAL_AUTO_DETECT_PROVIDER_IDS
    .filter((id) => !seen.has(id) && !catalogById.has(id))
    .map((id) => {
      const meta: BuiltinProviderMeta = {
        id,
        label: LOCAL_LABELS[id] ?? id,
        defaultModel: "",
        envVars: [],
        cliManaged: false,
        modelCount: 0,
      };
      const state = builtinAuthStates?.[id];
      return enrichWithCatalog(summarizeProvider(id, {}, !!state), meta, state);
    });

  // Surface credential-only providers (have key in agent.db but no models.yml
  // entry and not part of the bundled catalog) so users can see / clean up
  // dangling keys after deleting yml config.
  const dangling: ProviderSummary[] = [...credentialSet]
    .filter((name) => !(name in providersRaw) && !isBuiltinProvider(name))
    .map((name) => summarizeProvider(name, {}, true))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    providers: [...userRows, ...builtinRows, ...localRows, ...dangling],
    defaultModel: null,
  };
}

export function getModelsConfigPath(): string {
  return resolveModelsPath();
}

// Unused but kept for tests that want the agent dir root.
export function getAgentDirPath(): string {
  return getAgentDir();
}

export function joinAgentDir(...parts: string[]): string {
  return join(getAgentDir(), ...parts);
}

// ─── omp Settings (config.yml) — enabledModels / disabledProviders / roles ──

async function loadGlobalSettingsReadOnly(): Promise<Settings> {
  return Settings.loadReadOnly({ agentDir: getAgentDir() });
}

async function loadGlobalSettingsWritable(): Promise<Settings> {
  return Settings.loadIsolated({ agentDir: getAgentDir() });
}

/**
 * Selector scope patterns (`enabledModels`, global scope only). Shared with
 * the omp CLI and live sessions — glob patterns like `my-gateway/*` work and
 * an empty list means "every available model".
 */
export async function getEnabledModelPatterns(): Promise<string[]> {
  try {
    const settings = await loadGlobalSettingsReadOnly();
    const value = settings.get("enabledModels");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export async function setEnabledModelPatterns(patterns: string[] | null): Promise<void> {
  const settings = await loadGlobalSettingsWritable();
  settings.set("enabledModels", patterns ?? []);
  await settings.flush();
  invalidateModelsCache();
}

export async function listDisabledProviderSettings(): Promise<string[]> {
  try {
    const settings = await loadGlobalSettingsReadOnly();
    const value = settings.get("disabledProviders");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Toggle a provider in the official `disabledProviders` setting (config.yml). */
export async function setProviderDisabled(name: string, disabled: boolean): Promise<void> {
  const settings = await loadGlobalSettingsWritable();
  const value = settings.get("disabledProviders");
  const current = new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  if (disabled) current.add(name);
  else current.delete(name);
  settings.set("disabledProviders", [...current].sort());
  await settings.flush();
  invalidateModelsCache();
}

/** The `modelRoles.default` ref ("provider/modelId") or null. */
export async function getDefaultModelRole(): Promise<{ provider: string; modelId: string } | null> {
  try {
    const settings = await loadGlobalSettingsReadOnly();
    const ref = settings.getModelRole?.("default");
    if (typeof ref === "string" && ref.includes("/")) {
      const [provider, modelId] = ref.split("/");
      if (provider && modelId) return { provider, modelId };
    }
    return null;
  } catch {
    return null;
  }
}

/** Set or clear `modelRoles.default`. An empty/null ref clears the role. */
export async function setDefaultModelRole(ref: { provider: string; modelId: string } | null): Promise<void> {
  const settings = await loadGlobalSettingsWritable();
  settings.setModelRole("default", ref ? `${ref.provider}/${ref.modelId}` : undefined);
  await settings.flush();
  invalidateModelsCache();
}

// ─── task.agentModelOverrides (subagent model overrides) ───────────────────

/** Read the current `task.agentModelOverrides` map from config.yml. */
export async function getTaskAgentModelOverrides(): Promise<Record<string, string>> {
  try {
    const settings = await loadGlobalSettingsReadOnly();
    const value = settings.get("task.agentModelOverrides");
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      const result: Record<string, string> = {};
      for (const [k, v] of Object.entries(record)) {
        if (typeof v === "string" && v.trim()) result[k] = v.trim();
      }
      return result;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Replace the entire `task.agentModelOverrides` map in config.yml.
 * Pass an empty object to clear all overrides.
 */
export async function setTaskAgentModelOverrides(overrides: Record<string, string>): Promise<void> {
  const settings = await loadGlobalSettingsWritable();
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(overrides)) {
    if (typeof v === "string" && v.trim()) normalized[k] = v.trim();
  }
  settings.set("task.agentModelOverrides", normalized);
  await settings.flush();
}

/**
 * Toggle live catalog discovery (`GET {baseUrl}/models`) for a built-in
 * provider by writing/removing its `discovery:` entry.
 */
export async function setProviderDiscoveryEnabled(name: string, enabled: boolean): Promise<void> {
  if (!isBuiltinProvider(name)) throw new Error(`${name} is not a built-in provider`);
  await mutateModelsDocument((doc) => {
    const providers = { ...((doc.providers as Record<string, unknown>) ?? {}) };
    const hadEntry = name in providers;
    const existing = isProviderEntry(providers[name]) ? providers[name] : {};

    if (enabled) {
      const defaults = getBuiltinProviderDefaults(name);
      const next: Record<string, unknown> = { ...existing };
      next.discovery = { type: OPENAI_STYLE_DISCOVERY_TYPE };
      if (!next.api && defaults?.api) next.api = defaults.api;
      if (!next.baseUrl && defaults?.baseUrl) next.baseUrl = defaults.baseUrl;
      providers[name] = next;
    } else {
      const next = { ...existing };
      delete next.discovery;
      const meaningfulOverride = Object.keys(next).some(
        (k) => k !== "auth" && k !== "api" && k !== "baseUrl" && k !== "models" && k !== "apiKey",
      );
      if (hadEntry && !meaningfulOverride && !Array.isArray(next.models)) delete providers[name];
      else providers[name] = next;
    }

    writeProvidersDocument(doc, providers);
  });
}

// ─── legacy visibleModels migration (pi-web settings.json → config.yml) ────

let legacyMigrationDone = false;

/**
 * One-shot migration of the old pi-web-only `visibleModels` allowlist into
 * omp's native `enabledModels` patterns. The old list was exact-match only and
 * web-only; the new setting is glob-aware and shared with CLI/sessions.
 */
export async function migrateLegacyVisibleModelsIfNeeded(): Promise<void> {
  if (legacyMigrationDone) return;
  try {
    const path = join(resolvePiWebDataDir(), "settings.json");
    if (!existsSync(path)) return;
    const parsed = JSON.parse(readFileSync(path, "utf8")) as { visibleModels?: unknown };
    const legacy = Array.isArray(parsed.visibleModels)
      ? parsed.visibleModels.filter((v): v is string => typeof v === "string")
      : [];
    const current = await getEnabledModelPatterns();
    if (current.length === 0 && legacy.length > 0) {
      await setEnabledModelPatterns(legacy);
    }
    if ("visibleModels" in parsed) {
      delete parsed.visibleModels;
      writeFileSync(path, JSON.stringify(parsed, null, 2), "utf8");
    }
    legacyMigrationDone = true;
  } catch {
    // Migration is best-effort; a failed pass retries on the next call.
  }
}
