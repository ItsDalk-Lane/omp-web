"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { requestJson } from "@/lib/api-client";
import type {
  ModelsConfigResponse,
  ProviderApi,
  ProviderConfigPayload,
  ProviderModelPayload,
  TestConnectionResponse,
} from "@/lib/api-types";
import { ProviderModelsPanel } from "../models-config/ProviderModelsPanel";
import {
  Check,
  Field,
  NumInput,
  SecretTextInput,
  SectionTitle,
  Select,
  TextInput,
} from "../models-config/Fields";

/**
 * Models config interface — layout follows the pi-Desktop reference: a large
 * dialog with a left tree (authenticated providers, custom providers with
 * their model rows) and a right detail pane, saving the WHOLE providers
 * document with one PUT /api/models-config on 保存.
 */

type Selection =
  | { type: "provider"; name: string }
  | { type: "builtin"; name: string }
  | { type: "model"; providerName: string; index: number };

const API_OPTIONS: readonly ProviderApi[] = [
  "openai-completions",
  "openai-responses",
  "anthropic-messages",
  "google-generative-ai",
];

// ── Add provider picker ──────────────────────────────────────────────────────

function AddProviderPicker({
  availableBuiltins,
  onSelectBuiltin,
  onAddCustom,
  onClose,
}: {
  availableBuiltins: Array<{ name: string; label?: string; modelCount: number }>;
  onSelectBuiltin: (id: string) => void;
  onAddCustom: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");

  const q = search.trim().toLowerCase();
  const matched = availableBuiltins.filter((p) => (
    !q || p.label?.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
  ));
  const showCustom = !q || "custom".includes(q) || "openai".includes(q) || "anthropic".includes(q);
  const totalCount = matched.length + (showCustom ? 1 : 0);

  const cardStyle: React.CSSProperties = {
    display: "flex", flexDirection: "row", alignItems: "center", gap: 8,
    padding: "10px 12px",
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: "var(--ui-radius-md)",
    boxSizing: "border-box",
    cursor: "pointer",
    minWidth: 0,
    textAlign: "left",
    width: "100%",
    boxShadow: "var(--shadow-subtle)",
  };
  const hover = {
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.background = "var(--bg-hover)"; },
    onMouseLeave: (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.background = "var(--bg-elevated)"; },
  };

  return (
    <div
      role="presentation"
      style={{ position: "fixed", inset: 0, zIndex: 1300, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          width: 620, maxWidth: "calc(100vw - 32px)", height: 420, maxHeight: "72vh",
          background: "var(--bg)", border: "1px solid var(--border-strong)", borderRadius: "var(--ui-radius-lg)",
          display: "flex", flexDirection: "column", boxShadow: "var(--shadow-panel)", overflow: "hidden",
        }}
      >
        {/* Search */}
        <div style={{ padding: "11px 14px", borderBottom: "1px solid var(--border)", background: "var(--bg-elevated)", flexShrink: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)", flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
            placeholder={t("models.searchProviders")}
            style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text)", fontSize: 13 }}
          />
        </div>

        {/* Card grid */}
        <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
          {totalCount === 0 ? (
            <div style={{ padding: "20px 0", fontSize: 12, color: "var(--text-dim)", textAlign: "center" }}>{t("models.noProviders")}</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 8 }}>
              {showCustom && (
                <>
                  <div style={{ gridColumn: "1 / -1", fontSize: 10, fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{t("models.customSection")}</div>
                  <button type="button" onClick={() => { onAddCustom(); onClose(); }} style={cardStyle} {...hover}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>OpenAI / Anthropic 兼容</div>
                      <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 2 }}>{t("models.customEndpointHint")}</div>
                    </div>
                    <span style={{ width: 26, height: 26, borderRadius: 5, background: "var(--bg-hover)", border: "1px dashed var(--border)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                        <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </span>
                  </button>
                </>
              )}

              {matched.length > 0 && (
                <div style={{ gridColumn: "1 / -1", paddingTop: showCustom ? 6 : 0, fontSize: 10, fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{t("models.apiKeySection")}</div>
              )}
              {matched.map((p) => (
                <button type="button" key={p.name} onClick={() => { onSelectBuiltin(p.name); onClose(); }} style={cardStyle} {...hover}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.label ?? p.name}</div>
                    <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 2 }}>{t("models.modelCount", { count: p.modelCount })}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Connection test (custom provider detail) ────────────────────────────────

function ConnectionTestRow({
  baseUrl,
  api,
  apiKeyCandidate,
}: {
  baseUrl: string;
  api: ProviderApi | undefined;
  apiKeyCandidate?: string;
}) {
  const { t } = useI18n();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestConnectionResponse | null>(null);

  useEffect(() => { setResult(null); }, [baseUrl, api]);

  const runTest = async () => {
    if (!baseUrl.trim() || !api || testing) return;
    setTesting(true);
    setResult(null);
    try {
      const data = await requestJson<TestConnectionResponse>("/api/models-config/test", {
        method: "POST",
        json: { baseUrl: baseUrl.trim(), api, auth: "apiKey", ...(apiKeyCandidate?.trim() ? { apiKey: apiKeyCandidate.trim() } : {}) },
      });
      setResult(data);
    } catch (cause) {
      setResult({ ok: false, error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      setTesting(false);
    }
  };

  const runnable = !!baseUrl.trim() && !!api;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={() => void runTest()}
        disabled={!runnable || testing}
        style={{
          padding: "5px 12px",
          background: result?.ok ? "var(--success)" : "var(--bg-elevated)",
          border: `1px solid ${result?.ok ? "var(--success)" : "var(--border)"}`,
          borderRadius: "var(--ui-radius-sm)",
          color: result?.ok ? "var(--text-on-accent)" : (!runnable || testing) ? "var(--text-dim)" : "var(--text-muted)",
          cursor: !runnable || testing ? "not-allowed" : "pointer",
          fontSize: 12,
          display: "inline-flex", alignItems: "center", gap: 6,
        }}
      >
        {result?.ok && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
        {testing ? t("models.testing") : t("models.test")}
      </button>
      {result && (
        <span style={{
          maxWidth: 320,
          padding: "3px 8px",
          border: `1px solid ${result.ok ? "var(--success)" : "var(--danger)"}`,
          borderRadius: "var(--ui-radius-xs)",
          background: result.ok ? "color-mix(in srgb, var(--success) 10%, var(--bg))" : "var(--danger-soft)",
          color: result.ok ? "var(--success)" : "var(--danger)",
          fontSize: 11,
          display: "inline-flex",
          alignItems: "center",
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}>
          {[
            result.ok ? t("models.testOk") : t("models.testFailed"),
            result.latencyMs !== undefined ? `${result.latencyMs}ms` : null,
            result.status !== undefined ? `HTTP ${result.status}` : null,
            result.ok ? (result.models !== undefined ? `${result.models.length} models` : null) : result.error,
          ].filter(Boolean).join(" · ")}
        </span>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function ModelsConfig({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [response, setResponse] = useState<ModelsConfigResponse | null>(null);
  /** Editable copy of the providers document — replaced wholesale on save. */
  const [draft, setDraft] = useState<Record<string, ProviderConfigPayload>>({});
  /** Keys typed since load, flushed to agent.db with the next whole save. */
  const [pendingKeys, setPendingKeys] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Bumped when a credential changes so the models panel refetches fresh. */
  const [panelTick, setPanelTick] = useState(0);

  useEffect(() => {
    void requestJson<ModelsConfigResponse>("/api/models-config")
      .then((next) => {
        setResponse(next);
        setDraft(next.document.providers);
        // Focus the first actionable entry so the right pane starts useful.
        const custom = Object.keys(next.document.providers).find(
          (name) => !next.providers.find((row) => row.name === name)?.isBuiltin,
        );
        if (custom) {
          setSelection({ type: "provider", name: custom });
        } else {
          const active = next.providers.find((row) => (
            row.isBuiltin && !row.localAutoDetect && (row.hasApiKey || row.authSource === "env")
          ));
          if (active) setSelection({ type: "builtin", name: active.name });
        }
      })
      .catch((cause) => setSaveError(cause instanceof Error ? cause.message : String(cause)))
      .finally(() => setLoading(false));
  }, []);

  /** Re-pull summary-level state (default-model star etc.) WITHOUT clobbering
   *  the possibly-dirty draft. */
  const refreshSummary = useCallback(async () => {
    try {
      const next = await requestJson<ModelsConfigResponse>("/api/models-config");
      setResponse(next);
    } catch {
      /* keep the stale summary */
    }
  }, []);

  const summaryByName = useMemo(() => {
    const map = new Map<string, ModelsConfigResponse["providers"][number]>();
    for (const row of response?.providers ?? []) map.set(row.name, row);
    return map;
  }, [response]);

  const activeBuiltins = useMemo(() => (
    (response?.providers ?? [])
      .filter((row) => row.isBuiltin && !row.localAutoDetect)
      .filter((row) => row.hasApiKey || row.authSource === "env" || !!draft[row.name])
      .sort((a, b) => (a.label ?? a.name).localeCompare(b.label ?? b.name))
  ), [response, draft]);

  const localProviders = useMemo(() => (
    (response?.providers ?? [])
      .filter((row) => row.isBuiltin && row.localAutoDetect)
      .sort((a, b) => (a.label ?? a.name).localeCompare(b.label ?? b.name))
  ), [response]);

  const customNames = useMemo(() => (
    Object.keys(draft).filter((name) => !summaryByName.get(name)?.isBuiltin)
  ), [draft, summaryByName]);

  const pickerCandidates = useMemo(() => (
    (response?.providers ?? [])
      .filter((row) => row.isBuiltin && !row.localAutoDetect && !row.cliManaged)
      .filter((row) => !row.hasApiKey && row.authSource !== "env" && !draft[row.name])
      .map((row) => ({ name: row.name, label: row.label, modelCount: row.modelCount }))
  ), [response, draft]);

  const patchProvider = useCallback((name: string, patch: Partial<ProviderConfigPayload>) => {
    setDraft((prev) => ({
      ...prev,
      [name]: { ...prev[name], ...patch },
    }));
  }, []);

  const addCustomProvider = useCallback(() => {
    let finalName = "new-provider";
    let n = 1;
    while (draft[finalName]) finalName = `new-provider-${n++}`;
    setDraft((prev) => ({
      ...prev,
      [finalName]: { api: "openai-completions", models: [{ id: "", input: ["text"] }] },
    }));
    setSelection({ type: "provider", name: finalName });
  }, [draft]);

  const renameCustomProvider = useCallback((oldName: string, newName: string) => {
    if (!newName || !/^[a-zA-Z0-9_-]+$/.test(newName)) {
      setSaveError(t("models.invalidName"));
      return;
    }
    if (oldName !== newName && draft[newName]) {
      setSaveError(t("models.nameTaken", { name: newName }));
      return;
    }
    setSaveError(null);
    setDraft((prev) => {
      const entries = Object.entries(prev);
      const idx = entries.findIndex(([key]) => key === oldName);
      if (idx === -1) return prev;
      entries[idx] = [newName, entries[idx][1]];
      return Object.fromEntries(entries);
    });
    setPendingKeys((prev) => {
      if (!(oldName in prev)) return prev;
      const next = { ...prev };
      next[newName] = next[oldName];
      delete next[oldName];
      return next;
    });
    setSelection((prevSelection) => {
      if (!prevSelection) return prevSelection;
      if (prevSelection.type === "provider" && prevSelection.name === oldName) {
        return { type: "provider", name: newName };
      }
      if (prevSelection.type === "model" && prevSelection.providerName === oldName) {
        return { ...prevSelection, providerName: newName };
      }
      return prevSelection;
    });
  }, [draft, t]);

  const deleteDraftProvider = useCallback((name: string) => {
    setDraft((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setSelection(null);
  }, []);

  const addModelTo = useCallback((providerName: string) => {
    const insertAt = draft[providerName]?.models?.length ?? 0;
    setDraft((prev) => {
      const provider = prev[providerName] ?? {};
      return { ...prev, [providerName]: { ...provider, models: [...(provider.models ?? []), { id: "", input: ["text"] }] } };
    });
    setSelection({ type: "model", providerName, index: insertAt });
  }, [draft]);

  const updateModelAt = useCallback((providerName: string, index: number, model: ProviderModelPayload) => {
    setDraft((prev) => {
      const provider = prev[providerName] ?? {};
      const models = [...(provider.models ?? [])];
      models[index] = model;
      return { ...prev, [providerName]: { ...provider, models } };
    });
  }, []);

  const removeModelAt = useCallback((providerName: string, index: number) => {
    setDraft((prev) => {
      const provider = prev[providerName];
      if (!provider?.models) return prev;
      const models = [...provider.models];
      models.splice(index, 1);
      const rest = { ...provider };
      if (models.length > 0) {
        rest.models = models;
      } else {
        // Last custom model gone: an entry holding nothing else would be an
        // invalid shell — drop the whole draft entry.
        delete rest.models;
        return omitKey(prev, providerName);
      }
      return { ...prev, [providerName]: rest };
    });
    const target = summaryByName.get(providerName)?.isBuiltin
      ? { type: "builtin" as const, name: providerName }
      : { type: "provider" as const, name: providerName };
    setSelection(target);
  }, [summaryByName]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await requestJson("/api/models-config", {
        method: "PUT",
        json: {
          document: { providers: draft },
          ...(Object.keys(pendingKeys).length > 0 ? { apiKeys: pendingKeys } : {}),
        },
      });
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      onClose();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : String(cause));
      setSaving(false);
    }
  }, [draft, pendingKeys, onClose]);

  const toggleLocalProvider = useCallback(async (name: string, disable: boolean) => {
    try {
      await requestJson(`/api/models/index/${encodeURIComponent(name)}/disabled`, {
        method: "PUT",
        json: { disabled: disable },
      });
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      await refreshSummary();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [refreshSummary]);

  // ── Detail panes ───────────────────────────────────────────────────────────

  let detailContent: React.ReactNode = null;
  if (selection?.type === "builtin") {
    const row = summaryByName.get(selection.name);
    if (row) {
      const isLocal = !!row.localAutoDetect;
      detailContent = (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {!isLocal && !row.cliManaged && (
            <BuiltinCredentialCard
              name={row.name}
              label={row.label ?? row.name}
              modelCount={row.modelCount}
              hasApiKey={row.hasApiKey}
              authSource={row.authSource}
              credentialSource={row.credentialSource}
              savedDocumentHasEntry={!!response?.document.providers[row.name]}
              onKeySaved={() => {
                setDraft((prev) => omitIfUntouched(prev, row.name));
                setPanelTick((n) => n + 1);
                void refreshSummary();
              }}
              onKeyRemoved={() => {
                setDraft((prev) => omitIfUntouched(prev, row.name));
                setPanelTick((n) => n + 1);
                void refreshSummary();
              }}
            />
          )}
          {row.cliManaged && (
            <div style={{ padding: 14, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-md)", background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)", fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
              <SectionTitle>{t("models.subscriptionSection")}</SectionTitle>
              <div style={{ marginTop: 6 }}>{t("models.cliManagedHint")}</div>
            </div>
          )}
          {isLocal && (
            <div style={{ padding: 14, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-md)", background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)", maxWidth: 520 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <SectionTitle>{t("models.localServiceTitle")}</SectionTitle>
                <span style={{ fontSize: 11, color: row.providerDisabled ? "var(--text-dim)" : "var(--success)" }}>
                  {row.providerDisabled ? t("providers.local.disabledBadge") : t("providers.local.activeBadge")}
                </span>
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
                {t("models.localServiceHint")}
              </div>
              <button
                type="button"
                onClick={() => void toggleLocalProvider(row.name, !row.providerDisabled)}
                style={{
                  marginTop: 10,
                  padding: "5px 12px",
                  background: "var(--bg)",
                  border: `1px solid ${row.providerDisabled ? "var(--border)" : "color-mix(in srgb, var(--danger) 36%, var(--border))"}`,
                  borderRadius: "var(--ui-radius-sm)",
                  color: row.providerDisabled ? "var(--text-muted)" : "var(--danger)",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                {row.providerDisabled ? t("providers.local.enable") : t("providers.local.disable")}
              </button>
            </div>
          )}
          <ProviderModelsPanel
            key={`${row.name}:${panelTick}`}
            providerId={row.name}
            defaultModel={response?.defaultModel ?? null}
            customModels={draft[row.name]?.models ?? []}
            onEditModel={(index) => setSelection({ type: "model", providerName: row.name, index })}
            onAddModel={() => addModelTo(row.name)}
            onDeleteModel={(index) => removeModelAt(row.name, index)}
            onChanged={refreshSummary}
          />
        </div>
      );
    }
  }
  if (selection?.type === "provider") {
    const provider = draft[selection.name] ?? {};
    detailContent = (
      <CustomProviderDetail
        name={selection.name}
        provider={provider}
        onTypedKey={(value) => setPendingKeys((prev) => ({ ...prev, [selection.name]: value }))}
        onChange={(patch) => patchProvider(selection.name, patch)}
        onRename={(nextName) => renameCustomProvider(selection.name, nextName)}
        onDelete={() => deleteDraftProvider(selection.name)}
      />
    );
  }
  if (selection?.type === "model") {
    const provider = draft[selection.providerName];
    const model = provider?.models?.[selection.index];
    if (model) {
      detailContent = (
        <ModelDetail
          providerName={selection.providerName}
          model={model}
          onChange={(m) => updateModelAt(selection.providerName, selection.index, m)}
          onDelete={() => removeModelAt(selection.providerName, selection.index)}
        />
      );
    }
  }

  const managedTreeRows = activeBuiltins.length > 0
    || localProviders.some((row) => !row.providerDisabled);

  return (
    <>
      <div
        role="presentation"
        style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="models-config-title"
          style={{
            width: 860, maxWidth: "calc(100vw - 32px)", height: "78vh", maxHeight: "calc(100dvh - 32px)",
            background: "var(--bg)", border: "1px solid var(--border-strong)", borderRadius: "var(--ui-radius-lg)",
            display: "flex", flexDirection: "column", boxShadow: "var(--shadow-panel)", overflow: "hidden",
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 18px", borderBottom: "1px solid var(--border)", background: "var(--bg-elevated)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span id="models-config-title" style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>{t("models.title")}</span>
              <code style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                {response?.modelsConfigPath ?? "~/.omp/agent/models.yml"}
              </code>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("sidebar.cancel")}
              style={{ background: "transparent", border: "none", borderRadius: "var(--ui-radius-xs)", color: "var(--text-muted)", cursor: "pointer", fontSize: 20, lineHeight: 1, padding: "2px 6px" }}
            >×</button>
          </div>

          {/* Body */}
          <div style={{ flex: 1, display: "flex", flexDirection: "row", overflow: "hidden" }}>
            {/* Left: tree */}
            <div style={{
              width: 216,
              borderRight: "1px solid var(--border)",
              display: "flex", flexDirection: "column", flexShrink: 0, background: "var(--bg-panel)",
            }}>
              <div style={{ flex: 1, overflowY: "auto", padding: "8px 6px" }}>
                {managedTreeRows && <TreeGroupLabel>{t("models.builtInSection")}</TreeGroupLabel>}

                {/* Authenticated built-in providers */}
                {activeBuiltins.map((row) => (
                  <TreeRow
                    key={row.name}
                    icon={<StatusDot on={row.hasApiKey || row.authSource === "env"} />}
                    label={row.label ?? row.name}
                    selected={selection?.type === "builtin" && selection.name === row.name}
                    onClick={() => setSelection({ type: "builtin", name: row.name })}
                  />
                ))}

                {/* Running local auto-detected services */}
                {localProviders.filter((row) => !row.providerDisabled).map((row) => (
                  <TreeRow
                    key={`local-${row.name}`}
                    icon={<StatusDot on />}
                    label={row.label ?? row.name}
                    selected={selection?.type === "builtin" && selection.name === row.name}
                    onClick={() => setSelection({ type: "builtin", name: row.name })}
                  />
                ))}

                {(managedTreeRows && customNames.length > 0) && (
                  <div style={{ margin: "6px 8px", borderTop: "1px solid var(--border)" }} />
                )}

                {/* Custom providers with their model rows */}
                {loading ? (
                  <div style={{ padding: "10px 8px", fontSize: 12, color: "var(--text-muted)" }}>{t("providers.manager.loading")}</div>
                ) : customNames.map((pName) => {
                  const models = draft[pName]?.models ?? [];
                  return (
                    <div key={pName} style={{ marginBottom: 2 }}>
                      <TreeRow
                        icon={<ChipIcon />}
                        label={pName}
                        monoLabel
                        selected={selection?.type === "provider" && selection.name === pName}
                        onClick={() => setSelection({ type: "provider", name: pName })}
                      />
                      {models.map((m, i) => (
                        <TreeRow
                          key={`${pName}-${i}`}
                          indent
                          label={m.id?.trim() || t("models.newModelPlaceholder")}
                          monoLabel
                          dim={!m.id?.trim()}
                          selected={selection?.type === "model" && selection.providerName === pName && selection.index === i}
                          onClick={() => setSelection({ type: "model", providerName: pName, index: i })}
                        />
                      ))}
                      <TreeActionRow label={`+ ${t("models.newModelShort")}`} onClick={() => addModelTo(pName)} />
                    </div>
                  );
                })}
              </div>

              {/* Add provider */}
              <div style={{ borderTop: "1px solid var(--border)", padding: "8px 6px" }}>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                    width: "100%", padding: "6px 0", background: "var(--bg-elevated)", border: "1px dashed var(--border)", borderRadius: "var(--ui-radius-sm)",
                    color: "var(--text-muted)", cursor: "pointer", fontSize: 12,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--text-muted)"; }}
                >
                  + {t("models.addProvider")}
                </button>
              </div>
            </div>

            {/* Right: detail */}
            <div style={{ flex: 1, overflowY: "auto", padding: 20, background: "var(--bg)", minWidth: 0 }}>
              {loading ? null : detailContent ?? (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-dim)", fontSize: 13 }}>
                  {t("models.selectHint")}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, padding: "10px 18px", borderTop: "1px solid var(--border)", background: "var(--bg-elevated)", flexShrink: 0 }}>
            {saveError && <span role="alert" style={{ padding: "6px 8px", borderRadius: "var(--ui-radius-sm)", background: "var(--danger-soft)", color: "var(--danger)", fontSize: 12, flex: 1 }}>{saveError}</span>}
            <button
              type="button"
              onClick={onClose}
              style={{ padding: "6px 14px", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "var(--ui-radius-sm)", color: "var(--text-muted)", cursor: "pointer", fontSize: 13 }}
            >
              {t("sidebar.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              style={{
                position: "relative",
                padding: "6px 16px",
                minWidth: 92,
                background: saving ? "var(--bg-hover)" : "var(--accent)",
                border: "none", borderRadius: "var(--ui-radius-sm)",
                color: saving ? "var(--text-muted)" : "var(--text-on-accent)",
                cursor: saving ? "default" : "pointer", fontSize: 13, fontWeight: 600,
                display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
              }}
            >
              {saving && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }} aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                </svg>
              )}
              <span>{saving ? t("providers.saving") : t("models.save")}</span>
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <AddProviderPicker
          availableBuiltins={pickerCandidates}
          onSelectBuiltin={(id) => setSelection({ type: "builtin", name: id })}
          onAddCustom={addCustomProvider}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  );
}

// ── Small pieces ─────────────────────────────────────────────────────────────

function omitKey<T extends Record<string, unknown>>(record: T, key: string): T {
  const next = { ...record };
  delete next[key as keyof T];
  return next;
}

/** Drop an unedited draft shell entry after its key was saved/removed —
 *  a key-only add has no yml footprint on the server either. */
function omitIfUntouched(
  prev: Record<string, ProviderConfigPayload>,
  name: string,
): Record<string, ProviderConfigPayload> {
  const entry = prev[name];
  if (!entry || Object.keys(entry).some((k) => k !== "auth")) return prev;
  return omitKey(prev, name);
}

function ChipIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)", flexShrink: 0 }}>
      <rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" />
      <line x1="9" y1="1" x2="9" y2="4" /><line x1="15" y1="1" x2="15" y2="4" />
      <line x1="9" y1="20" x2="9" y2="23" /><line x1="15" y1="20" x2="15" y2="23" />
      <line x1="20" y1="9" x2="23" y2="9" /><line x1="20" y1="14" x2="23" y2="14" />
      <line x1="1" y1="9" x2="4" y2="9" /><line x1="1" y1="14" x2="4" y2="14" />
    </svg>
  );
}

function StatusDot({ on }: { on: boolean }) {
  return (
    <span style={{
      width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
      background: on ? "var(--success)" : "var(--border-strong)",
    }} />
  );
}

function TreeGroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: "6px 8px 4px", fontSize: 10, fontWeight: 600, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.07em" }}>
      {children}
    </div>
  );
}

function TreeRow({
  icon,
  label,
  monoLabel,
  indent,
  dim,
  selected,
  onClick,
}: {
  icon?: React.ReactNode;
  label: string;
  monoLabel?: boolean;
  indent?: boolean;
  dim?: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 7,
        padding: indent ? "5px 8px 5px 26px" : "6px 8px",
        borderRadius: 5, cursor: "pointer",
        background: selected ? "var(--bg-selected)" : "none",
        minWidth: 0,
      }}
      onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = "var(--bg-hover)"; }}
      onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = "none"; }}
    >
      {icon}
      <span style={{
        fontSize: indent ? 11 : 12,
        fontFamily: monoLabel ? "var(--font-mono)" : "inherit",
        color: dim ? "var(--text-dim)" : selected ? "var(--text)" : monoLabel ? "var(--text-muted)" : "var(--text)",
        flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        fontWeight: selected && !indent ? 600 : 400,
      }}>
        {label}
      </span>
    </div>
  );
}

function TreeActionRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px 4px 26px", borderRadius: 5, cursor: "pointer", color: "var(--text-dim)" }}
      onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; e.currentTarget.style.background = "var(--bg-hover)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-dim)"; e.currentTarget.style.background = "none"; }}
    >
      <span style={{ fontSize: 11 }}>{label}</span>
    </div>
  );
}

// ── Built-in provider credential card ───────────────────────────────────────

/**
 * Key management for one built-in provider. Key writes go through the
 * wholesale endpoint TOGETHER WITH THE CURRENTLY SAVED document — sending an
 * empty/partial document here would delete every other provider (the exact
 * lost-models bug class this refactor removed).
 */
function BuiltinCredentialCard({
  name,
  label,
  modelCount,
  hasApiKey,
  authSource,
  credentialSource,
  savedDocumentHasEntry,
  onKeySaved,
  onKeyRemoved,
}: {
  name: string;
  label: string;
  modelCount: number;
  hasApiKey: boolean;
  authSource?: "stored" | "env";
  credentialSource?: string;
  savedDocumentHasEntry: boolean;
  onKeySaved: () => void;
  onKeyRemoved: () => void;
}) {
  const { t } = useI18n();
  const [typedKey, setTypedKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = hasApiKey || authSource === "env";

  /** Fetches the SAVED document fresh so unrelated edits from another window
   *  are preserved; the local draft is deliberately untouched. */
  const putWithSavedDocument = async (payload: { apiKeys?: Record<string, string>; removeApiKeys?: string[] }) => {
    setBusy(true);
    setError(null);
    try {
      const current = await requestJson<ModelsConfigResponse>("/api/models-config");
      await requestJson("/api/models-config", {
        method: "PUT",
        json: { document: current.document, ...payload },
      });
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      return null;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      return message;
    } finally {
      setBusy(false);
    }
  };

  const saveTypedKey = async () => {
    if (!typedKey.trim()) return;
    const failure = await putWithSavedDocument({ apiKeys: { [name]: typedKey.trim() } });
    if (!failure) {
      setTypedKey("");
      onKeySaved();
    }
  };

  const removeStoredKey = async () => {
    if (savedDocumentHasEntry) {
      setError(t("models.removeKeyBlocked"));
      return;
    }
    const failure = await putWithSavedDocument({ removeApiKeys: [name] });
    if (!failure) onKeyRemoved();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-md)", background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <SectionTitle>{t("models.apiKeyField")}</SectionTitle>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: configured ? "var(--success)" : "var(--border-strong)", display: "inline-block" }} />
          <span style={{ fontSize: 11, color: configured ? "var(--success)" : "var(--text-dim)" }}>
            {authSource === "env" ? t("models.envBadge") : configured ? t("models.configured") : t("models.notConfigured")}
          </span>
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
        {configured
          ? `${t("models.keySavedPrefix")}${credentialSource ? ` · ${credentialSource}` : ""}`
          : `${label}: ${t("models.keyNeededPrefix")} ${modelCount} ${t("models.modelsAvailable")}`}
      </p>

      <Field label={t("models.apiKeyField")}>
        <div style={{ display: "flex", gap: 6 }}>
          <SecretTextInput
            value={typedKey}
            onChange={setTypedKey}
            onKeyDown={(event) => { if (event.key === "Enter" && typedKey.trim()) void saveTypedKey(); }}
            placeholder={configured ? t("models.replaceKeyPlaceholder") : "sk-…"}
            style={{ flex: 1 }}
            mono
          />
          <button
            type="button"
            onClick={() => void saveTypedKey()}
            disabled={!typedKey.trim() || busy}
            style={{
              padding: "6px 12px",
              background: typedKey.trim() && !busy ? "var(--accent)" : "var(--bg-hover)",
              border: "none",
              borderRadius: "var(--ui-radius-sm)",
              color: typedKey.trim() && !busy ? "var(--text-on-accent)" : "var(--text-dim)",
              cursor: typedKey.trim() && !busy ? "pointer" : "not-allowed",
              fontSize: 12,
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {t("models.save")}
          </button>
        </div>
      </Field>

      {error && (
        <p role="alert" style={{ margin: 0, padding: "7px 9px", borderRadius: "var(--ui-radius-sm)", background: "var(--danger-soft)", color: "var(--danger)", fontSize: 12 }}>{error}</p>
      )}

      {configured && authSource !== "env" && (
        <button
          type="button"
          onClick={() => void removeStoredKey()}
          disabled={busy}
          style={{
            alignSelf: "flex-start",
            padding: "5px 12px",
            background: "var(--bg)",
            border: "1px solid color-mix(in srgb, var(--danger) 36%, var(--border))",
            borderRadius: "var(--ui-radius-sm)",
            color: "var(--danger)",
            cursor: busy ? "not-allowed" : "pointer",
            fontSize: 12,
          }}
        >
          {t("models.disconnect")}
        </button>
      )}
    </div>
  );
}

// ── Custom provider detail ──────────────────────────────────────────────────

function CustomProviderDetail({
  name,
  provider,
  onTypedKey,
  onChange,
  onRename,
  onDelete,
}: {
  name: string;
  provider: ProviderConfigPayload;
  onTypedKey: (value: string) => void;
  onChange: (patch: Partial<ProviderConfigPayload>) => void;
  onRename: (newName: string) => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const [editingName, setEditingName] = useState(name);
  const [typedKey, setTypedKey] = useState("");
  useEffect(() => setEditingName(name), [name]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-md)", background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <SectionTitle>{t("models.providerSection")}</SectionTitle>
        <button
          type="button"
          onClick={onDelete}
          style={{ padding: "3px 8px", background: "var(--bg)", border: "1px solid color-mix(in srgb, var(--danger) 36%, var(--border))", borderRadius: "var(--ui-radius-xs)", color: "var(--danger)", cursor: "pointer", fontSize: 11 }}
        >
          {t("providers.delete")}
        </button>
      </div>

      <Field label={t("models.providerName")}>
        <TextInput value={editingName} onChange={setEditingName} placeholder="provider-name" mono />
        {editingName !== name && editingName.trim() && (
          <button
            type="button"
            onClick={() => onRename(editingName.trim())}
            style={{ marginTop: 4, padding: "3px 10px", background: "var(--accent)", border: "none", borderRadius: "var(--ui-radius-xs)", color: "var(--text-on-accent)", cursor: "pointer", fontSize: 11, alignSelf: "flex-start" }}
          >
            {t("models.rename")}
          </button>
        )}
      </Field>

      <Field label={t("models.baseUrl")}>
        <TextInput value={provider.baseUrl ?? ""} onChange={(v) => onChange({ baseUrl: v || undefined })} placeholder="https://api.example.com/v1" mono />
      </Field>

      <Field label={`${t("models.apiKeyField")} (${t("models.unsavedUntilSave")})`}>
        <SecretTextInput value={typedKey} onChange={(v) => { setTypedKey(v); onTypedKey(v); }} placeholder="sk-…" mono />
      </Field>

      <Field label={t("models.apiType")}>
        <Select value={provider.api ?? ""} onChange={(v) => onChange({ api: (v || undefined) as ProviderApi | undefined })} options={API_OPTIONS} required />
      </Field>

      <ConnectionTestRow baseUrl={provider.baseUrl ?? ""} api={provider.api} apiKeyCandidate={typedKey} />
    </div>
  );
}

// ── Model detail ────────────────────────────────────────────────────────────

function ModelDetail({
  providerName,
  model,
  onChange,
  onDelete,
}: {
  providerName: string;
  model: ProviderModelPayload;
  onChange: (model: ProviderModelPayload) => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const set = <K extends keyof ProviderModelPayload>(key: K, value: ProviderModelPayload[K]) =>
    onChange({ ...model, [key]: value });
  const costValue = (field: keyof NonNullable<ProviderModelPayload["cost"]>) =>
    model.cost?.[field] !== undefined ? String(model.cost[field]) : "";
  const setCost = (field: keyof NonNullable<ProviderModelPayload["cost"]>, raw: string) => {
    const parsed = parseFloat(raw);
    const cost = { ...(model.cost ?? {}) };
    if (Number.isNaN(parsed)) delete cost[field];
    else cost[field] = parsed;
    onChange({ ...model, cost: Object.keys(cost).length > 0 ? cost : undefined });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-md)", background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <SectionTitle>
          {t("models.modelSection")}
          <span style={{ marginLeft: 8, fontFamily: "var(--font-mono)", textTransform: "none", letterSpacing: 0, color: "var(--text-dim)" }}>{providerName}</span>
        </SectionTitle>
        <button
          type="button"
          onClick={onDelete}
          style={{ padding: "3px 8px", background: "var(--bg)", border: "1px solid color-mix(in srgb, var(--danger) 36%, var(--border))", borderRadius: "var(--ui-radius-xs)", color: "var(--danger)", cursor: "pointer", fontSize: 11 }}
        >
          {t("models.remove")}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label={`${t("models.modelId")} *`}>
          <TextInput value={model.id} onChange={(v) => set("id", v)} placeholder="model-id" mono />
        </Field>
        <Field label={t("models.modelName")}>
          <TextInput value={model.name ?? ""} onChange={(v) => set("name", v || undefined)} placeholder={t("models.displayNamePlaceholder")} />
        </Field>
      </div>

      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <Check label={t("models.reasoning")} checked={model.reasoning ?? false} onChange={(v) => set("reasoning", v || undefined)} />
        <Check
          label={t("models.imageInput")}
          checked={model.input?.includes("image") ?? false}
          onChange={(v) => set("input", v ? ["text", "image"] : ["text"])}
        />
        <Check label={t("models.supportsTools")} checked={model.supportsTools !== false} onChange={(v) => set("supportsTools", v ? undefined : false)} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label={t("models.contextWindow")}>
          <NumInput value={model.contextWindow !== undefined ? String(model.contextWindow) : ""} onChange={(v) => set("contextWindow", v ? parseInt(v, 10) : undefined)} placeholder="128000" />
        </Field>
        <Field label={t("models.maxTokens")}>
          <NumInput value={model.maxTokens !== undefined ? String(model.maxTokens) : ""} onChange={(v) => set("maxTokens", v ? parseInt(v, 10) : undefined)} placeholder="16384" />
        </Field>
      </div>

      <div>
        <SectionTitle>{t("models.cost")}</SectionTitle>
        <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
          {(["input", "output", "cacheRead", "cacheWrite"] as const).map((field) => (
            <Field key={field} label={field}>
              <NumInput value={costValue(field)} onChange={(v) => setCost(field, v)} placeholder="0" />
            </Field>
          ))}
        </div>
      </div>
    </div>
  );
}
