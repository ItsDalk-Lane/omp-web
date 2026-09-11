"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { requestJson } from "@/lib/api-client";
import type {
  EnabledModelsResponse,
  ProviderModelPayload,
  SelectorModelInfo,
} from "@/lib/api-types";
import { SectionTitle } from "./Fields";

/**
 * Per-provider model list inside a provider's detail view (reference:
 * pi-Desktop ModelVisibilityPanel). Shows every model the runtime resolves
 * for the provider, toggles each row's chat-menu visibility inline via omp's
 * `enabledModels` scope, and offers fetch-latest / rescan.
 */

export function modelKey(model: SelectorModelInfo): string {
  return `${model.provider}/${model.id}`;
}

/** Exact-reference match helper, case-insensitive like the omp resolver. */
export function patternMatchesModel(pattern: string, model: SelectorModelInfo): boolean {
  const normalized = pattern.trim().toLowerCase();
  const full = modelKey(model).toLowerCase();
  return normalized === full || normalized.startsWith(`${full}:`);
}

interface ScopeGroupEntry {
  provider: string;
  models: SelectorModelInfo[];
}

function globPatternFor(providerId: string): string | null {
  // ids containing wildcard characters cannot join a "provider/*" glob
  return /[*?[\]{}]/.test(providerId) ? null : `${providerId}/*`;
}

function refList(keys: readonly string[]): string[] {
  return [...keys].sort((a, b) => a.localeCompare(b));
}

/**
 * Recompute the global selector whitelist after the user toggles which models
 * of ONE provider appear in the chat menu.
 *
 * - Every fully visible provider collapses to a `provider/*` glob, so future
 *   models keep showing up automatically (stored exact-ref lists upgrade too).
 * - Partially visible providers enumerate exact refs; hidden ones are omitted.
 * - Previous patterns that reference OTHER providers survive untouched, so a
 *   CLI-pinned `:thinkingLevel` rule never loses its pin through this editor.
 */
export function buildScopePayload(options: {
  groups: ScopeGroupEntry[];
  providerId: string;
  checked: Set<string>;
  previousPatterns: string[] | null;
}): string[] | null {
  const { groups, providerId, checked, previousPatterns } = options;

  const targetKeys = new Set<string>();
  let targetTotal = 0;
  for (const group of groups) {
    if (group.provider !== providerId) continue;
    for (const model of group.models) {
      targetTotal += 1;
      if (checked.has(modelKey(model))) targetKeys.add(modelKey(model));
    }
  }
  // Nothing to edit (provider without resolvable models) — keep scope as-is.
  if (targetTotal === 0) return null;
  // Unrestricted + everything checked = stay unrestricted.
  if (previousPatterns === null && targetKeys.size === targetTotal) return null;

  const parts: string[] = [];
  const targetGlob = globPatternFor(providerId);

  const targetGlobUsable = targetGlob !== null && targetKeys.size === targetTotal;
  if (targetGlobUsable) {
    parts.push(targetGlob);
  } else if (targetKeys.size > 0) {
    parts.push(...refList([...targetKeys]));
  }

  if (previousPatterns !== null) {
    const lowerProviderPrefix = `${providerId.toLowerCase()}/`;
    for (const pattern of previousPatterns) {
      const trimmed = pattern.trim().toLowerCase();
      const targetsProvider = trimmed.startsWith(lowerProviderPrefix)
        || groups.some((group) => group.provider === providerId
          && group.models.some((model) => patternMatchesModel(pattern, model)));
      if (!targetsProvider) parts.push(pattern);
    }
  } else {
    // Unrestricted baseline: every other provider is fully visible; represent
    // it as one glob so newly fetched catalog models appear automatically.
    for (const group of groups) {
      if (group.provider === providerId || group.models.length === 0) continue;
      const otherGlob = globPatternFor(group.provider);
      if (otherGlob !== null) {
        parts.push(otherGlob);
      } else {
        parts.push(...refList(group.models.map(modelKey)));
      }
    }
  }

  const deduped = new Map<string, string>();
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    deduped.set(trimmed.toLowerCase(), trimmed);
  }
  if (deduped.size === 0) return null;
  return [...deduped.values()].sort((a, b) => a.localeCompare(b));
}

/** Format a context window compactly: 1M / 1.1M / 128K / 9K / 4096. */
export function formatContextWindow(tokens: number): string {
  if (tokens >= 1_000_000) {
    const millions = Math.round(tokens / 100_000) / 10;
    return millions % 1 === 0 ? `${millions.toFixed(0)}M` : `${millions}M`;
  }
  if (tokens >= 1_000) return `${Math.round(tokens / 1000)}K`;
  return String(tokens);
}

export function ProviderModelsPanel({
  providerId,
  defaultModel,
  customModels,
  onEditModel,
  onAddModel,
  onDeleteModel,
  onChanged,
}: {
  providerId: string;
  /** Currently selected global default ref, for the per-row star. */
  defaultModel?: { provider: string; modelId: string } | null;
  /** Custom entries layered onto this provider via models.yml. */
  customModels: ProviderModelPayload[];
  onEditModel: (index: number) => void;
  onAddModel: () => void;
  onDeleteModel: (index: number) => void;
  /** Notifies the parent that scope/default changed (refetch selector etc.). */
  onChanged: () => void | Promise<void>;
}) {
  const { t } = useI18n();
  const [allModels, setAllModels] = useState<SelectorModelInfo[]>([]);
  const [storedPatterns, setStoredPatterns] = useState<string[] | null>(null);
  const [scopeWarnings, setScopeWarnings] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [appliedSelected, setAppliedSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotes, setRefreshNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void requestJson<EnabledModelsResponse>("/api/models/enabled")
      .then((data) => {
        if (cancelled) return;
        if (!Array.isArray(data.allModels)) {
          // Server predates the allModels field (API routes don't hot-reload).
          setAllModels([]);
          setScopeWarnings([t("models.serverOutdated")]);
          setLoading(false);
          return;
        }
        const models = data.allModels;
        setAllModels(models);
        setStoredPatterns(data.patterns);
        setScopeWarnings(data.warnings ?? []);

        // Seed checkbox state from the stored scope restricted to our provider.
        const ownKeys = new Set<string>();
        for (const model of models) {
          if (model.provider !== providerId) continue;
          if (!data.patterns || data.patterns.some(
            (pattern) => patternMatchesModel(pattern, model),
          )) {
            ownKeys.add(modelKey(model));
          }
        }
        setSelected(ownKeys);
        setAppliedSelected(new Set(ownKeys));
      })
      .catch((requestError) => setError(String(requestError)))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [providerId, reloadTick, t]);

  const ownModels = useMemo(
    () => allModels.filter((model) => model.provider === providerId),
    [allModels, providerId],
  );

  const allGroups = useMemo(() => {
    const groups: ScopeGroupEntry[] = [];
    const sorted = [...allModels].sort((a, b) => a.provider.localeCompare(b.provider)
      || a.id.localeCompare(b.id));
    for (const model of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.provider === model.provider) last.models.push(model);
      else groups.push({ provider: model.provider, models: [model] });
    }
    return groups;
  }, [allModels]);

  const customIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of customModels) {
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      if (id) ids.add(id);
    }
    return ids;
  }, [customModels]);

  const dirty = useMemo(() => (
    selected.size !== appliedSelected.size
    || [...selected].some((key) => !appliedSelected.has(key))
  ), [selected, appliedSelected]);

  const handleToggle = useCallback((key: string, nextChecked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (nextChecked) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const handleApply = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = buildScopePayload({
        groups: allGroups,
        providerId,
        checked: selected,
        previousPatterns: storedPatterns,
      });
      const result = await requestJson<EnabledModelsResponse>("/api/models/enabled", {
        method: "PUT",
        json: { patterns: payload },
      });
      setStoredPatterns(payload);
      setScopeWarnings(result.warnings ?? []);
      setAppliedSelected(new Set(selected));
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 1600);
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      await onChanged();
    } catch (requestError) {
      setError(String(requestError));
    } finally {
      setSaving(false);
    }
  }, [allGroups, providerId, selected, storedPatterns, onChanged]);

  // Pull the remote listing so built-in providers expose newer models.
  const handleRefreshModels = useCallback(async () => {
    setRefreshing(true);
    setRefreshNotes([]);
    try {
      const result = await requestJson<{
        ok?: boolean; error?: string; snapshot?: { fetched?: number; error?: string };
      }>(`/api/models/index/${encodeURIComponent(providerId)}/refresh`, {
        method: "POST",
      });
      if (!result.ok && result.error) {
        setRefreshNotes([result.error]);
      } else if (result.snapshot?.error) {
        setRefreshNotes([result.snapshot.error]);
      }
    } catch (requestError) {
      setError(String(requestError));
    } finally {
      setRefreshing(false);
      setReloadTick((tick) => tick + 1);
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      await onChanged();
    }
  }, [providerId, onChanged]);

  // Clear the whole selector whitelist (every provider, not just this one).
  const handleClearRestrictions = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      await requestJson<EnabledModelsResponse>("/api/models/enabled", {
        method: "PUT",
        json: { patterns: null },
      });
      const ownAll = new Set(ownModels.map(modelKey));
      setStoredPatterns(null);
      setSelected(new Set(ownAll));
      setAppliedSelected(new Set(ownAll));
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      await onChanged();
    } catch (requestError) {
      setError(String(requestError));
    } finally {
      setSaving(false);
    }
  }, [ownModels, onChanged]);

  const handleToggleDefault = useCallback(async (modelId: string) => {
    setError(null);
    try {
      const isCurrentDefault = defaultModel?.provider === providerId && defaultModel.modelId === modelId;
      await requestJson("/api/models/default", {
        method: "PUT",
        json: isCurrentDefault ? { provider: "", modelId: "" } : { provider: providerId, modelId },
      });
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      await onChanged();
    } catch (requestError) {
      setError(String(requestError));
    }
  }, [defaultModel, providerId, onChanged]);

  const visibleCount = selected.size;
  const isRestricted = storedPatterns !== null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <SectionTitle>{t("models.visibilityTitle")}</SectionTitle>
          <span style={{ fontSize: 10, padding: "1px 6px", background: "var(--accent-soft)", color: "var(--accent)", borderRadius: "var(--ui-radius-xs)" }}>
            {visibleCount} / {ownModels.length}
          </span>
        </div>
        {isRestricted && (
          <button
            type="button"
            onClick={() => void handleClearRestrictions()}
            disabled={saving || refreshing}
            style={{
              border: "none", background: "transparent",
              cursor: saving || refreshing ? "default" : "pointer",
              color: "var(--text-dim)", fontSize: 11,
              textDecoration: "underline", textUnderlineOffset: 2,
            }}
          >
            {t("models.clearRestrictions")}
          </button>
        )}
      </div>

      <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
        {t("models.visibilityHint")}
      </p>

      {(scopeWarnings.length > 0 || refreshNotes.length > 0 || error) && (
        <div style={{
          margin: 0, padding: "7px 9px", borderRadius: "var(--ui-radius-sm)",
          background: error ? "var(--danger-soft)" : "color-mix(in srgb, var(--warning) 12%, var(--bg))",
          color: error ? "var(--danger)" : "var(--warning)",
          fontSize: 11, lineHeight: 1.5,
        }}>
          {[...scopeWarnings, ...refreshNotes.map((note) => `${t("models.fetchNotice")}: ${note}`), ...(error ? [error] : [])].map((line, i) => (
            <div key={`line-${i}`}>{line}</div>
          ))}
        </div>
      )}

      <div>
        {loading ? (
          <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>{t("providers.manager.loading")}</p>
        ) : ownModels.length === 0 ? (
          <p style={{ margin: 0, fontSize: 12, color: "var(--text-dim)" }}>{t("models.noModels")}</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {ownModels.map((model) => {
              const key = modelKey(model);
              const customIndex = customIds.has(model.id)
                ? customModels.findIndex((entry) => entry.id.trim() === model.id)
                : -1;
              const checked = selected.has(key);
              const isDefaultRow = defaultModel?.provider === providerId && defaultModel.modelId === model.id;
              return (
                <div
                  key={key}
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "6px 2px", borderTop: "1px solid var(--border)",
                    minWidth: 0,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => handleToggle(key, event.target.checked)}
                    style={{ width: 13, height: 13, accentColor: "var(--accent)", cursor: "pointer", flexShrink: 0 }}
                  />
                  <span style={{ fontSize: 12, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flexShrink: 1, minWidth: 0 }}>
                    {model.name || model.id}
                  </span>
                  {customIds.has(model.id) && (
                    <span style={{ fontSize: 9, padding: "1px 4px", background: "var(--accent-soft)", color: "var(--accent)", borderRadius: "var(--ui-radius-xs)", flexShrink: 0 }}>
                      {t("models.customBadge")}
                    </span>
                  )}
                  {model.reasoning && (
                    <span
                      title={t("models.reasoning")}
                      style={{ fontSize: 9, padding: "1px 4px", background: "var(--bg-hover)", color: "var(--text-muted)", borderRadius: "var(--ui-radius-xs)", flexShrink: 0 }}
                    >
                      {t("models.reasoningBadge")}
                    </span>
                  )}
                  {Array.isArray(model.input) && model.input.includes("image") && (
                    <span
                      title={t("models.imageInput")}
                      style={{ fontSize: 9, padding: "1px 4px", background: "var(--bg-hover)", color: "var(--text-muted)", borderRadius: "var(--ui-radius-xs)", flexShrink: 0 }}
                    >
                      {t("models.imageBadge")}
                    </span>
                  )}
                  {typeof model.contextWindow === "number" && (
                    <span
                      title={`${t("models.contextWindow")} ${model.contextWindow}`}
                      style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--text-dim)", flexShrink: 0 }}
                    >
                      {formatContextWindow(model.contextWindow)}
                    </span>
                  )}
                  <span style={{ width: 48, flexShrink: 0 }} />
                  <button
                    type="button"
                    onClick={() => void handleToggleDefault(model.id)}
                    disabled={saving}
                    title={isDefaultRow ? t("providers.unsetDefault") : t("providers.setAsDefault")}
                    style={{
                      width: 22, height: 22, padding: 0, border: "none", background: "transparent",
                      color: isDefaultRow ? "var(--warning)" : "var(--text-dim)",
                      cursor: saving ? "not-allowed" : "pointer",
                      fontSize: 12,
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      borderRadius: 3, flexShrink: 0,
                    }}
                  >
                    {isDefaultRow ? "★" : "☆"}
                  </button>
                  {customIndex >= 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditModel(customIndex)}
                        aria-label={t("providers.edit")}
                        title={t("providers.edit")}
                        style={{ width: 22, height: 22, padding: 0, border: "none", background: "transparent", color: "var(--text-dim)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 3, flexShrink: 0 }}
                        onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-dim)"; }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteModel(customIndex)}
                        aria-label={t("providers.delete")}
                        title={t("providers.delete")}
                        style={{ width: 22, height: 22, padding: 0, border: "none", background: "transparent", color: "var(--text-dim)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 3, flexShrink: 0 }}
                        onMouseEnter={(e) => { e.currentTarget.style.color = "var(--danger)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-dim)"; }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={onAddModel}
          style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            padding: "6px 12px", background: "var(--bg-elevated)",
            border: "1px dashed var(--border)", borderRadius: "var(--ui-radius-sm)",
            color: "var(--text-muted)", cursor: "pointer", fontSize: 12,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.color = "var(--accent)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          + {t("models.newModelShort")}
        </button>
        {dirty && (
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={saving}
            style={{
              position: "relative",
              padding: "6px 16px",
              minWidth: 92,
              background: savedOk ? "var(--success)" : "var(--accent)",
              border: "none",
              borderRadius: "var(--ui-radius-sm)",
              color: "var(--text-on-accent)",
              cursor: saving ? "default" : "pointer",
              fontSize: 13,
              fontWeight: 600,
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
            }}
          >
            {savedOk && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
            <span>{savedOk ? t("models.saved") : saving ? t("providers.saving") : t("models.apply")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleRefreshModels()}
          disabled={loading || refreshing || saving}
          style={{
            marginLeft: "auto",
            display: "inline-flex", alignItems: "center", gap: 5,
            padding: "6px 12px", background: "var(--bg)",
            border: "1px solid var(--border)", borderRadius: "var(--ui-radius-sm)",
            color: "var(--text-muted)",
            cursor: loading || refreshing || saving ? "not-allowed" : "pointer",
            opacity: refreshing ? 0.75 : 1,
            fontSize: 12,
          }}
        >
          {refreshing ? (
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }} aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          )}
          <span>{refreshing ? t("models.fetching") : t("models.fetchLatest")}</span>
        </button>
      </div>
    </div>
  );
}
