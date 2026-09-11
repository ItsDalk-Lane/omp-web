/**
 * Isolated exerciser for lib/models-config-store.ts — spawned as a bun
 * subprocess by models-config-store.test.mjs with PI_CODING_AGENT_DIR pointed
 * at a temp dir (omp's getAgentDir() snapshots the env at import time, so
 * in-process env mutation can't isolate the real files).
 *
 * Prints one JSON line per step: {"step": "...", "ok": true, ...}. A non-zero
 * exit or ok:false marks the parent test failed.
 */
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const results = [];
const fail = (step, error, extra = {}) => {
  results.push({ step, ok: false, error: String(error), ...extra });
  console.log(JSON.stringify(results[results.length - 1]));
  process.exit(1);
};
const pass = (step, extra = {}) => {
  results.push({ step, ok: true, ...extra });
  console.log(JSON.stringify(results[results.length - 1]));
};

const agentDir = process.env.PI_CODING_AGENT_DIR;
if (!agentDir || agentDir === process.env.HOME + "/.omp/agent") {
  console.error("refusing to run against a real agent dir");
  process.exit(2);
}
mkdirSync(agentDir, { recursive: true });

const store = await import("./models-config-store.ts");
const secrets = await import("./provider-secret.ts");
const { getBuiltinProviderCatalog } = await import("./builtin-providers.ts");

const modelsPath = store.getModelsConfigPath();
const readYml = () => {
  const text = readFileSync(modelsPath, "utf8");
  return Bun.YAML.parse(text);
};

// ── 1. wholesale save creates a custom provider with mirrored key ──────────
try {
  await store.saveProvidersDocument({
    providers: {
      gateway: {
        baseUrl: "https://gw.example.com/v1",
        api: "openai-completions",
        models: [{ id: "m1", name: "M1" }],
      },
    },
    apiKeys: { gateway: "sk-abc" },
  });
  const yml = readYml();
  const entry = yml.providers?.gateway;
  if (!entry) throw new Error("gateway entry missing");
  if (entry.apiKey !== "sk-abc") throw new Error(`mirror wrong: ${entry.apiKey}`);
  if (entry.auth !== "apiKey") throw new Error(`auth wrong: ${entry.auth}`);
  if (entry.models?.length !== 1) throw new Error("models missing");
  pass("wholesale-save-mirror", { apiKey: entry.apiKey });
} catch (error) {
  fail("wholesale-save-mirror", error);
}

// ── 2. saving a second model-carrying provider without any key → 409 error ─
try {
  await store.saveProvidersDocument({
    providers: {
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }] },
      lonely: { baseUrl: "https://l.example.com", api: "openai-completions", models: [{ id: "x" }] },
    },
  });
  fail("missing-key-rejected", "expected ProviderModelsNeedKeyError");
} catch (error) {
  if (error instanceof store.ProviderModelsNeedKeyError) {
    const yml = readYml();
    if ("lonely" in (yml.providers ?? {})) throw new Error("file must stay unchanged");
    pass("missing-key-rejected");
  } else {
    fail("missing-key-rejected", error);
  }
}

// ── 3. key removal under a provider WITH added models is refused ──────────
try {
  await store.saveProvidersDocument({
    providers: {
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }] },
    },
    removeApiKeys: ["gateway"],
  });
  fail("remove-key-blocked", "expected ProviderModelsNeedKeyError");
} catch (error) {
  if (error instanceof store.ProviderModelsNeedKeyError) {
    const yml = readYml();
    if (yml.providers?.gateway?.models?.length !== 1) throw new Error("models were deleted!");
    pass("remove-key-blocked");
  } else {
    fail("remove-key-blocked", error);
  }
}

// ── 4. absent provider is deleted, credential removed; apiKeys rotate ─────
try {
  await store.saveProvidersDocument({
    providers: {
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }, { id: "m2" }] },
      second: { baseUrl: "https://s.example.com", api: "openai-completions", models: [{ id: "s1" }] },
    },
    apiKeys: { second: "sk-second", gateway: "sk-rotated" },
  });
  const yml = readYml();
  if (Object.keys(yml.providers).sort().join(",") !== "gateway,second") {
    throw new Error(`providers wrong: ${Object.keys(yml.providers).join(",")}`);
  }
  if (yml.providers.gateway.apiKey !== "sk-rotated") throw new Error("rotation not mirrored");
  if (yml.providers.second.apiKey !== "sk-second") throw new Error("second mirror wrong");
  if (yml.providers.gateway.models.length !== 2) throw new Error("models clobbered by rotation save");
  pass("document-replacement-and-rotation");
} catch (error) {
  fail("document-replacement-and-rotation", error);
}

// ── 5. validation failure leaves the file untouched ────────────────────────
let before = "";
try {
  before = readFileSync(modelsPath, "utf8");
  await store.saveProvidersDocument({
    providers: {
      bad: { baseUrl: "https://bad.example.com", api: "openai-completions", models: [] },
    },
  });
  fail("validation-error", "expected ModelsConfigValidationError");
} catch (error) {
  if (error instanceof store.ModelsConfigValidationError) {
    const after = readFileSync(modelsPath, "utf8");
    if (before !== after) throw new Error("file changed on validation failure");
    pass("validation-error");
  } else {
    fail("validation-error", error);
  }
}

// ── 6. a builtin entry without models keeps a pre-existing inline key ─────
const builtinId = getBuiltinProviderCatalog().find((m) => !m.cliManaged)?.id ?? "deepseek";
try {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(modelsPath, Bun.YAML.stringify({
    providers: {
      [builtinId]: { baseUrl: "https://proxy.example.com", apiKey: "manual-inline-key" },
    },
  }), "utf8");
  await store.saveProvidersDocument({
    providers: {
      [builtinId]: { baseUrl: "https://proxy.example.com" },
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }] },
    },
  });
  const yml = readYml();
  if (yml.providers[builtinId]?.apiKey !== "manual-inline-key") {
    throw new Error("untouched inline key was scrubbed");
  }
  pass("untouched-inline-key-preserved", { builtinId });
} catch (error) {
  fail("untouched-inline-key-preserved", error);
}

// ── 7. concurrent wholesale saves serialize into a coherent document ──────
try {
  const setA = {
    providers: {
      alpha: { baseUrl: "https://a.example.com", api: "openai-completions", models: [{ id: "a1" }] },
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }] },
    },
    apiKeys: { alpha: "sk-alpha" },
  };
  const setB = {
    providers: {
      beta: { baseUrl: "https://b.example.com", api: "openai-completions", models: [{ id: "b1" }, { id: "b2" }] },
      gateway: { baseUrl: "https://gw.example.com/v1", api: "openai-completions", models: [{ id: "m1" }] },
    },
    apiKeys: { beta: "sk-beta" },
  };
  await Promise.all([
    store.saveProvidersDocument(structuredClone(setA)),
    store.saveProvidersDocument(structuredClone(setB)),
  ]);
  const yml = readYml();
  const names = Object.keys(yml.providers).sort();
  const coherentA = names.join(",") === "alpha,gateway";
  const coherentB = names.join(",") === "beta,gateway";
  if (!coherentA && !coherentB) {
    throw new Error(`interleaved document: ${names.join(",")}`);
  }
  if (coherentB && yml.providers.beta.models.length !== 2) throw new Error("beta lost models");
  pass("concurrent-saves-serialize", { winner: coherentA ? "A" : "B" });
} catch (error) {
  fail("concurrent-saves-serialize", error);
}

// ── 8. mergeAddedModels merges new ids under the lock ──────────────────────
try {
  await secrets.saveApiKey(builtinId, "sk-builtin");
  const before = store.readProviderAddedModels(builtinId).length;
  const merged = await store.mergeAddedModels(builtinId, ["brand-new-id", "brand-new-id", "another-id"]);
  const after = store.readProviderAddedModels(builtinId);
  if (merged.added !== 2) throw new Error(`added=${merged.added}`);
  if (after.length !== before + 2) throw new Error(`before=${before} after=${after.length}`);
  const entry = readYml().providers[builtinId];
  if (entry.apiKey !== "sk-builtin") throw new Error("merge lost the mirror");
  if (entry.auth !== "apiKey") throw new Error("merge lost auth");
  pass("merge-added-models", { before, after: after.length });
} catch (error) {
  fail("merge-added-models", error);
}

// ── 8b. partial cost objects are completed to omp's all-four-keys shape ────
try {
  await store.saveProvidersDocument({
    providers: {
      gateway: {
        baseUrl: "https://gw.example.com/v1",
        api: "openai-completions",
        models: [{ id: "m-cost", cost: { input: 0.5, output: 2 } }],
      },
    },
  });
  const yml = readYml();
  const cost = yml.providers?.gateway?.models?.[0]?.cost;
  const keys = Object.keys(cost ?? {}).sort().join(",");
  if (keys !== "cacheRead,cacheWrite,input,output") {
    throw new Error(`partial cost written as-is: ${JSON.stringify(cost)}`);
  }
  if (cost.cacheRead !== 0 || cost.cacheWrite !== 0) throw new Error("gaps not zero-filled");
  if (cost.input !== 0.5 || cost.output !== 2) throw new Error("values lost");
  pass("partial-cost-completed");
} catch (error) {
  fail("partial-cost-completed", error);
}

// ── 9. omp Settings (config.yml) round-trips ───────────────────────────────
try {
  await store.setEnabledModelPatterns(["zhipu/*", "gateway/m1"]);
  const patterns = await store.getEnabledModelPatterns();
  if (patterns.sort().join(",") !== "gateway/m1,zhipu/*") throw new Error(`patterns: ${patterns.join(",")}`);
  await store.setProviderDisabled("llama.cpp", true);
  const disabled = await store.listDisabledProviderSettings();
  if (!disabled.includes("llama.cpp")) throw new Error(`disabled: ${disabled.join(",")}`);
  const configYml = readFileSync(join(agentDir, "config.yml"), "utf8");
  if (!existsSync(join(agentDir, "config.yml"))) throw new Error("config.yml missing");
  if (!/enabledModels/.test(configYml)) throw new Error("enabledModels not persisted");
  await store.setDefaultModelRole({ provider: "gateway", modelId: "m1" });
  const role = await store.getDefaultModelRole();
  if (role?.provider !== "gateway" || role?.modelId !== "m1") throw new Error(`role: ${JSON.stringify(role)}`);
  await store.setDefaultModelRole(null);
  if ((await store.getDefaultModelRole()) !== null) throw new Error("clear role failed");
  await store.setEnabledModelPatterns(null);
  if ((await store.getEnabledModelPatterns()).length !== 0) throw new Error("clear patterns failed");
  pass("settings-round-trip");
} catch (error) {
  fail("settings-round-trip", error);
}

console.log(JSON.stringify({ done: true, steps: results.length }));
