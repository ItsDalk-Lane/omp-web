import { ApiResponse } from "@/server/http";
import type { ProviderApi, TestConnectionRequest, TestConnectionResponse } from "@/lib/api-types";

export const dynamic = "force-dynamic";

const TEST_TIMEOUT_MS = 8_000;

const OPENAI_COMPATIBLE = new Set<ProviderApi>([
  "openai-completions",
  "openai-responses",
  "openai-codex-responses",
  "azure-openai-responses",
]);

const ANTHROPIC_COMPATIBLE = new Set<ProviderApi>([
  "anthropic-messages",
]);

const GOOGLE_COMPATIBLE = new Set<ProviderApi>([
  "google-generative-ai",
  "google-gemini-cli",
  "google-vertex",
]);

interface ProbePlan {
  url: (baseUrl: string) => string;
  headers: (apiKey: string | undefined, custom: Record<string, string> | undefined) => Record<string, string>;
  parseModels: (payload: unknown) => string[];
}

function planFor(api: ProviderApi, auth: "apiKey" | "none" | "oauth" | undefined, apiKey: string | undefined): ProbePlan | null {
  if (OPENAI_COMPATIBLE.has(api)) {
    return {
      url: (base) => `${stripTrailingSlash(base)}/models`,
      headers: (key, custom) => {
        const h: Record<string, string> = { Accept: "application/json", ...(custom ?? {}) };
        if (auth !== "none" && key) h.Authorization = `Bearer ${key}`;
        return h;
      },
      parseModels: (payload) => {
        if (payload && typeof payload === "object" && "data" in payload && Array.isArray((payload as { data: unknown }).data)) {
          return (payload as { data: Array<{ id?: unknown }> }).data
            .map((entry) => typeof entry.id === "string" ? entry.id : "")
            .filter((id) => id.length > 0);
        }
        return [];
      },
    };
  }
  if (ANTHROPIC_COMPATIBLE.has(api)) {
    return {
      url: (base) => `${stripTrailingSlash(base)}/v1/models`,
      headers: (key, custom) => {
        const h: Record<string, string> = {
          Accept: "application/json",
          "anthropic-version": "2023-06-01",
          ...(custom ?? {}),
        };
        if (auth !== "none" && key) h["x-api-key"] = key;
        return h;
      },
      parseModels: (payload) => {
        if (payload && typeof payload === "object" && "data" in payload && Array.isArray((payload as { data: unknown }).data)) {
          return (payload as { data: Array<{ id?: unknown }> }).data
            .map((entry) => typeof entry.id === "string" ? entry.id : "")
            .filter((id) => id.length > 0);
        }
        return [];
      },
    };
  }
  if (GOOGLE_COMPATIBLE.has(api)) {
    return {
      url: (base) => {
        const trimmed = stripTrailingSlash(base);
        const params = keyForGoogle(apiKey) ? `?key=${encodeURIComponent(keyForGoogle(apiKey)!)}` : "";
        return `${trimmed}/v1beta/models${params}`;
      },
      headers: (_key, custom) => ({ Accept: "application/json", ...(custom ?? {}) }),
      parseModels: (payload) => {
        if (payload && typeof payload === "object" && "models" in payload && Array.isArray((payload as { models: unknown }).models)) {
          return (payload as { models: Array<{ name?: unknown } | string> }).models
            .map((entry) => {
              if (typeof entry === "string") return entry;
              if (entry && typeof entry === "object" && typeof (entry as { name?: unknown }).name === "string") {
                return (entry as { name: string }).name;
              }
              return "";
            })
            .filter((id) => id.length > 0);
        }
        return [];
      },
    };
  }
  return null;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function keyForGoogle(apiKey: string | undefined): string | undefined {
  return apiKey && apiKey.trim() ? apiKey.trim() : undefined;
}

export async function POST(
  request: Request,
  context: { params: Promise<Record<string, string>> },
): Promise<Response> {
  const { name: rawName } = await context.params;
  const name = decodeURIComponent(rawName ?? "").trim();
  if (!name) {
    return ApiResponse.json({ error: "Provider name is required" }, { status: 400 });
  }

  let body: TestConnectionRequest | null = null;
  try {
    body = (await request.json()) as TestConnectionRequest;
  } catch {
    return ApiResponse.json({ error: "Request body must be JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !body.baseUrl || !body.api) {
    return ApiResponse.json({ error: "baseUrl and api are required" }, { status: 400 });
  }

  const auth = body.auth ?? "apiKey";
  if (auth === "oauth") {
    return ApiResponse.json(
      { ok: false, error: "OAuth providers cannot be tested from the web UI; use the omp CLI" },
      { status: 400 },
    );
  }

  const plan = planFor(body.api, auth, body.apiKey);
  if (!plan) {
    return ApiResponse.json(
      { ok: false, error: `Test connection is not implemented for api=${body.api}` },
      { status: 400 },
    );
  }

  if (!/^https?:\/\//.test(body.baseUrl)) {
    return ApiResponse.json(
      { ok: false, error: "baseUrl must start with http:// or https://" },
      { status: 400 },
    );
  }

  const headers = plan.headers(body.apiKey?.trim(), body.headers);
  const url = plan.url(body.baseUrl.trim());

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    const response = await fetch(url, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errorMessage = pickErrorMessage(response.status, parsed, text);
      const body: TestConnectionResponse = {
        ok: false,
        status: response.status,
        error: errorMessage,
        latencyMs,
      };
      return ApiResponse.json(body);
    }

    const models = plan.parseModels(parsed);
    const body: TestConnectionResponse = {
      ok: true,
      status: response.status,
      models,
      latencyMs,
    };
    return ApiResponse.json(body);
  } catch (cause) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = cause instanceof Error && cause.name === "AbortError";
    const message = isAbort
      ? `Request timed out after ${TEST_TIMEOUT_MS}ms`
      : cause instanceof Error ? cause.message : String(cause);
    const body: TestConnectionResponse = { ok: false, error: message, latencyMs };
    return ApiResponse.json(body);
  } finally {
    clearTimeout(timeout);
  }
}

function pickErrorMessage(status: number, parsed: unknown, raw: string): string {
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    const candidate = obj.error ?? obj.message ?? obj.msg;
    if (typeof candidate === "string") return `${status} ${candidate}`;
    if (candidate && typeof candidate === "object" && "message" in candidate) {
      const m = (candidate as { message?: unknown }).message;
      if (typeof m === "string") return `${status} ${m}`;
    }
  }
  if (raw && raw.length > 0 && raw.length < 200) return `${status} ${raw}`;
  return `HTTP ${status}`;
}