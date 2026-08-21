/**
 * Read / write `~/.omp/agent/models.yml` (and the `.yaml` fallback).
 *
 * omp's `ModelsConfigFile` exposes only `load/tryLoad` — no save. We do raw
 * YAML IO via `Bun.YAML` (server runs under bun per AGENTS.md), validating
 * against the SDK's compiled `ModelsConfigSchema` before each write.
 */
import "server-only";

import { existsSync, readFileSync, writeFileSync, renameSync } from "fs";
import { dirname, join } from "path";
import { ModelsConfigFile } from "@oh-my-pi/pi-coding-agent/config/models-config";
import { getAgentDir } from "@oh-my-pi/pi-coding-agent";
import { invalidateModelsCache } from "@/lib/models-cache";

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
}

export interface ProviderModelSummary {
  id: string;
  name?: string;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  input?: ("text" | "image")[];
  supportsTools?: boolean;
}

export interface ModelsConfigSummary {
  providers: ProviderSummary[];
  defaultModel: { provider: string; modelId: string } | null;
}

const BUILTIN_PROVIDER_NAMES = new Set([
  "anthropic",
  "anthropic-bedrock",
  "azure-openai-responses",
  "bedrock-converse-stream",
  "google-gemini-cli",
  "google-generative-ai",
  "google-vertex",
  "openai-codex-responses",
  "openai-completions",
  "openai-responses",
  "xai",
  "zenmux",
]);

function resolveModelsPath(): string {
  return ModelsConfigFile.path();
}

function resolveModelsAltPath(): string | null {
  const base = resolveModelsPath();
  if (base.endsWith(".yml")) return `${base.slice(0, -4)}.yaml`;
  if (base.endsWith(".yaml")) return null;
  return null;
}

function readRawConfig(): unknown {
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
    return Bun.YAML.parse(trimmed);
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
    throw new Error(`models.yml 校验失败：${summary}`);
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
}

export interface ProviderConfigInput {
  baseUrl?: string;
  api?: string;
  auth?: "apiKey" | "none" | "oauth";
  apiKey?: string;
  headers?: Record<string, string>;
  compat?: Record<string, unknown>;
  models?: ProviderModelSummary[];
  modelOverrides?: Record<string, unknown>;
  discovery?: { type: string };
  disableStrictTools?: boolean;
  transport?: "pi-native";
}

export function upsertProvider(name: string, patch: ProviderConfigInput): void {
  if (!name.trim()) throw new Error("Provider name is required");
  const config = (readRawConfig() ?? {}) as { providers?: Record<string, unknown> };
  const providers = { ...(config.providers ?? {}) };
  const existing = (providers[name] ?? {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...existing, ...patch };
  // Always strip apiKey from models.yml — keys live in agent.db only.
  delete next.apiKey;
  // Remove undefined / null entries so YAML stays clean.
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === null) delete next[key];
  }
  providers[name] = next;
  config.providers = providers;
  writeRawConfig(config);
  invalidateModelsCache();
}

export function removeProvider(name: string): void {
  const config = (readRawConfig() ?? {}) as { providers?: Record<string, unknown> };
  const providers = { ...(config.providers ?? {}) };
  if (!(name in providers)) {
    // No-op when provider isn't in models.yml (builtin-only entries live in
    // SDK catalog, not user config).
    invalidateModelsCache();
    return;
  }
  delete providers[name];
  config.providers = providers;
  writeRawConfig(config);
  invalidateModelsCache();
}

function isProviderEntry(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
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
    isBuiltin: BUILTIN_PROVIDER_NAMES.has(name),
  };
}

export function listProviderSummaries(knownCredentialProviders: string[]): ModelsConfigSummary {
  const raw = readRawConfig() as { providers?: Record<string, unknown> };
  const providersRaw = raw.providers ?? {};
  const credentialSet = new Set(knownCredentialProviders);

  const userProviders: ProviderSummary[] = Object.entries(providersRaw)
    .filter(([, value]) => isProviderEntry(value))
    .map(([name, value]) => summarizeProvider(name, value, credentialSet.has(name)))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Surface credential-only providers (have key in agent.db but no models.yml
  // entry) so users can see / clean up dangling keys after deleting yml config.
  const dangling: ProviderSummary[] = [...credentialSet]
    .filter((name) => !(name in providersRaw))
    .filter((name) => !BUILTIN_PROVIDER_NAMES.has(name))
    .map((name) => summarizeProvider(name, {}, true))
    .sort((a, b) => a.name.localeCompare(b.name));

  const builtinWithCredentials: ProviderSummary[] = [...credentialSet]
    .filter((name) => BUILTIN_PROVIDER_NAMES.has(name))
    .filter((name) => !(name in providersRaw))
    .map((name) => summarizeProvider(name, { api: name }, true))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    providers: [...userProviders, ...builtinWithCredentials, ...dangling],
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