"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { requestJson } from "@/lib/api-client";
import type {
  ModelsConfigResponse,
  ProviderConfigPayload,
  TestConnectionResponse,
  UpsertProviderRequest,
} from "@/lib/api-types";
import { ProviderEditor, type ProviderEditorResult } from "./ProviderEditor";

export function ProvidersTab({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<ModelsConfigResponse | null>(null);
  const [editorState, setEditorState] = useState<{ open: boolean; existing: ProviderConfigPayload | null }>({ open: false, existing: null });
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await requestJson<ModelsConfigResponse>("/api/models/index");
      setData(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const customProviders = (data?.providers ?? []).filter((p) => !p.isBuiltin);
  const defaultModel = data?.defaultModel;

  const handleSave = async (result: ProviderEditorResult) => {
    setSaving(true);
    setError(null);
    try {
      const body: UpsertProviderRequest = { config: result.config, apiKey: result.apiKey };
      await requestJson(`/api/models/index/${encodeURIComponent(result.config.name)}`, {
        method: "PUT",
        json: body,
      });
      setInfo(t("providers.saveSuccess", { name: result.config.name }));
      setEditorState({ open: false, existing: null });
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (name: string) => {
    if (!window.confirm(t("providers.confirmDelete", { name }))) return;
    setSaving(true);
    setError(null);
    try {
      await requestJson(`/api/models/index/${encodeURIComponent(name)}`, { method: "DELETE" });
      setInfo(t("providers.deleteSuccess", { name }));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (provider: string, modelId: string, clear: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await requestJson("/api/models/default", {
        method: "PUT",
        json: clear ? { provider: "", modelId: "" } : { provider, modelId },
      });
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (req: UpsertProviderRequest): Promise<TestConnectionResponse> => {
    const result = await requestJson<TestConnectionResponse>(
      `/api/models/index/${encodeURIComponent(req.config.name)}/test`,
      { method: "POST", json: req },
    );
    return result;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 0", flex: 1, overflowY: "auto", opacity: loading ? 0.6 : 1 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
          {t("providers.title")}
        </div>
        <div style={{ marginTop: 7, fontSize: 12, lineHeight: 1.6, color: "var(--text-muted)" }}>
          {t("providers.description")}
        </div>

        <div style={{
          marginTop: 12,
          padding: 12,
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--ui-radius-md)",
          background: "var(--bg-panel)",
          boxShadow: "var(--shadow-subtle)",
          fontSize: 11,
          color: "var(--text-dim)",
          lineHeight: 1.55,
        }}>
          {t("providers.notSavedNote")}
        </div>

        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          {customProviders.length === 0 && !loading && (
            <div style={{
              padding: "20px 14px",
              border: "1px dashed var(--border-strong)",
              borderRadius: "var(--ui-radius-md)",
              color: "var(--text-dim)",
              fontSize: 12,
              textAlign: "center",
            }}>
              {t("providers.empty")}
            </div>
          )}
          {customProviders.map((provider) => {
            return (
              <div
                key={provider.name}
                style={{
                  border: "1px solid var(--border-strong)",
                  borderRadius: "var(--ui-radius-md)",
                  background: "var(--bg-panel)",
                  boxShadow: "var(--shadow-subtle)",
                  overflow: "hidden",
                }}
              >
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 12px",
                  background: "var(--bg-elevated)",
                }}>
                  <span style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--text)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}>
                    {provider.name}
                    <span style={{
                      marginLeft: 6,
                      fontSize: 10,
                      fontWeight: 500,
                      color: provider.hasApiKey ? "var(--accent)" : "var(--text-dim)",
                      textTransform: "uppercase",
                      letterSpacing: 0.4,
                      fontFamily: "var(--font-mono)",
                    }}>
                      {provider.hasApiKey ? t("providers.hasKeyBadge") : t("providers.noKeyBadge")}
                    </span>
                  </span>
                  <span style={{ fontSize: 11, color: "var(--text-dim)", whiteSpace: "nowrap", flexShrink: 0 }}>
                    {t("providers.modelsCount", { count: provider.modelCount })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditorState({
                        open: true,
                        existing: {
                          name: provider.name,
                          baseUrl: provider.baseUrl,
                          api: (provider.api as ProviderConfigPayload["api"]) ?? undefined,
                          auth: provider.auth,
                          models: provider.models,
                        },
                      });
                      setError(null);
                      setInfo(null);
                    }}
                    disabled={saving}
                    style={cardButtonStyle}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-hover)"; e.currentTarget.style.color = "var(--text)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; e.currentTarget.style.color = "var(--text-muted)"; }}
                  >
                    {t("providers.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(provider.name)}
                    disabled={saving}
                    style={{ ...cardButtonStyle, color: "var(--danger)" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-hover)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                  >
                    {t("providers.delete")}
                  </button>
                </div>
                {provider.models.length > 0 && (
                  <div style={{ padding: "8px 12px", display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {provider.models.map((model) => {
                      const isModelDefault = defaultModel?.provider === provider.name && defaultModel.modelId === model.id;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() => void handleSetDefault(provider.name, model.id, isModelDefault)}
                          disabled={saving}
                          title={isModelDefault ? t("providers.unsetDefault") : t("providers.setAsDefault")}
                          style={{
                            padding: "4px 8px",
                            borderRadius: 6,
                            border: `1px solid ${isModelDefault ? "var(--accent)" : "var(--border)"}`,
                            background: isModelDefault ? "var(--bg-selected)" : "transparent",
                            color: isModelDefault ? "var(--text)" : "var(--text-muted)",
                            fontSize: 11,
                            fontFamily: "var(--font-mono)",
                            cursor: saving ? "not-allowed" : "pointer",
                          }}
                        >
                          {model.id}
                          {isModelDefault && <span style={{ marginLeft: 4, fontSize: 9, color: "var(--accent)" }}>★</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditorState({ open: true, existing: null });
            setError(null);
            setInfo(null);
          }}
          disabled={saving}
          style={{
            marginTop: 12,
            width: "100%",
            height: 36,
            border: "1px dashed var(--border-strong)",
            borderRadius: "var(--ui-radius-md)",
            background: "transparent",
            color: "var(--text-muted)",
            cursor: saving ? "not-allowed" : "pointer",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
          onMouseEnter={(e) => {
            if (saving) return;
            e.currentTarget.style.background = "var(--bg-hover)";
            e.currentTarget.style.color = "var(--text)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.color = "var(--text-muted)";
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          {t("providers.add")}
        </button>

        {info && (
          <div role="status" style={{
            marginTop: 10,
            padding: "9px 11px",
            border: "1px solid color-mix(in srgb, var(--accent) 28%, var(--border))",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--bg-selected)",
            color: "var(--text)",
            fontSize: 12,
            lineHeight: 1.5,
          }}>
            {info}
          </div>
        )}

        {error && (
          <div role="alert" style={{
            marginTop: 10,
            padding: "9px 11px",
            border: "1px solid color-mix(in srgb, var(--danger) 28%, var(--border))",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--danger-soft)",
            color: "var(--danger)",
            fontSize: 12,
            lineHeight: 1.5,
          }}>
            {error}
          </div>
        )}

        <div style={{ marginTop: 14, fontSize: 10, color: "var(--text-dim)", lineHeight: 1.5 }}>
          {t("providers.advancedNote")}
        </div>
      </div>

      <div style={{
        display: "flex",
        justifyContent: "flex-end",
        gap: 8,
        padding: "11px 20px",
        borderTop: "1px solid var(--border-strong)",
        background: "var(--bg-panel)",
      }}>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          style={{
            height: 32,
            padding: "0 12px",
            border: "1px solid var(--border-strong)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--bg-elevated)",
            color: "var(--text-muted)",
            cursor: saving ? "not-allowed" : "pointer",
            fontSize: 12,
            boxShadow: "var(--shadow-subtle)",
          }}
        >
          {t("sidebar.cancel")}
        </button>
      </div>

      {editorState.open && (
        <ProviderEditor
          existing={editorState.existing}
          saving={saving}
          onCancel={() => setEditorState({ open: false, existing: null })}
          onSave={handleSave}
          onTest={handleTest}
        />
      )}
    </div>
  );
}

const cardButtonStyle: React.CSSProperties = {
  height: 28,
  padding: "0 10px",
  border: "1px solid var(--border)",
  borderRadius: "var(--ui-radius-sm)",
  background: "var(--bg-elevated)",
  color: "var(--text-muted)",
  fontSize: 11,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: 4,
  flexShrink: 0,
};