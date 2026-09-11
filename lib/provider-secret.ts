/**
 * Persist / remove / inspect API-key credentials for a provider.
 *
 * Keys live in `~/.omp/agent/agent.db` (SQLite) — NOT in `models.yml`. This
 * module never echoes the raw key back to the caller; everything returns the
 * masked form.
 */
import "server-only";

import {
  AuthStorage,
  discoverAuthStorage,
  getAgentDir,
  type ApiKeyCredential,
  type StoredAuthCredential,
} from "@oh-my-pi/pi-coding-agent";

let authStoragePromise: Promise<AuthStorage> | null = null;

async function getAuthStorage(): Promise<AuthStorage> {
  if (!authStoragePromise) {
    authStoragePromise = (async () => {
      const dir = getAgentDir();
      const storage = await discoverAuthStorage(dir);
      if (!storage || typeof storage.upsertCredential !== "function") {
        throw new Error("AuthStorage is unavailable; cannot persist API keys");
      }
      return storage;
    })();
  }
  return authStoragePromise;
}

export async function saveApiKey(provider: string, apiKey: string): Promise<void> {
  if (!provider.trim()) throw new Error("Provider name is required");
  if (!apiKey.trim()) throw new Error("API key is required");
  const storage = await getAuthStorage();
  const credential: ApiKeyCredential = { type: "api_key", key: apiKey, source: "login" };
  await storage.set(provider, credential);
}

export async function removeApiKey(provider: string): Promise<void> {
  const storage = await getAuthStorage();
  await storage.remove(provider);
}

export async function hasApiKey(provider: string): Promise<boolean> {
  const storage = await getAuthStorage();
  try {
    return await storage.hasAuth(provider);
  } catch {
    return false;
  }
}

/**
 * Plaintext key for an api_key credential, for SERVER-SIDE mirroring into
 * models.yml only (omp refuses provider entries that define custom models
 * without an inline apiKey). Never sent to clients — every API response keeps
 * returning the masked form only.
 */
export async function getStoredApiKeyForMirror(provider: string): Promise<string | undefined> {
  const storage = await getAuthStorage();
  try {
    const credential = storage.get(provider);
    if (credential && credential.type === "api_key" && typeof credential.key === "string") {
      return credential.key;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function listProvidersWithCredentials(): Promise<string[]> {
  const storage = await getAuthStorage();
  try {
    return storage.list();
  } catch {
    return [];
  }
}

export async function listStoredCredentials(provider: string): Promise<StoredAuthCredential[]> {
  const storage = await getAuthStorage();
  try {
    return storage.listStoredCredentials(provider);
  } catch {
    return [];
  }
}

/** Keep the first 4 and last 4 characters, replace the rest with bullets. */
export function maskApiKey(key: string | undefined | null): string {
  if (!key) return "";
  if (key.length <= 8) return "•".repeat(key.length);
  return `${key.slice(0, 4)}${"•".repeat(Math.min(8, key.length - 8))}${key.slice(-4)}`;
}

export async function describeCredentialSource(provider: string): Promise<string | undefined> {
  const storage = await getAuthStorage();
  try {
    return storage.describeCredentialSource(provider);
  } catch {
    return undefined;
  }
}

/**
 * Structured provenance for a batch of providers: `kind === "env"` means the
 * active credential comes from an environment variable; every other kind
 * (stored api_key / oauth / overrides) counts as a stored credential.
 */
export interface CredentialOriginInfo {
  kind: "runtime" | "config" | "oauth" | "api_key" | "env" | "fallback";
  envVar?: string;
}

export async function getCredentialOrigins(
  providers: readonly string[],
): Promise<Record<string, CredentialOriginInfo | undefined>> {
  const storage = await getAuthStorage();
  const result: Record<string, CredentialOriginInfo | undefined> = {};
  for (const provider of providers) {
    try {
      const origin = storage.getCredentialOrigin(provider);
      result[provider] = origin ? { kind: origin.kind, envVar: origin.envVar } : undefined;
    } catch {
      result[provider] = undefined;
    }
  }
  return result;
}