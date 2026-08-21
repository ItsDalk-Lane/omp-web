"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import type {
  ProviderApi,
  ProviderAuthMode,
  ProviderConfigPayload,
  ProviderModelPayload,
  TestConnectionResponse,
  UpsertProviderRequest,
} from "@/lib/api-types";

export interface ProviderEditorResult {
  config: ProviderConfigPayload;
  apiKey?: string;
}

const API_OPTIONS: Array<{ value: ProviderApi; label: string }> = [
  { value: "openai-completions", label: "OpenAI Completions" },
  { value: "openai-responses", label: "OpenAI Responses" },
  { value: "anthropic-messages", label: "Anthropic Messages" },
  { value: "google-generative-ai", label: "Google Generative AI" },
  { value: "google-vertex", label: "Google Vertex" },
  { value: "azure-openai-responses", label: "Azure OpenAI Responses" },
  { value: "bedrock-converse-stream", label: "Bedrock Converse Stream" },
];

function emptyModel(): ProviderModelPayload {
  return { id: "", name: "", input: ["text"] };
}

function defaultConfig(): ProviderConfigPayload {
  return {
    name: "",
    baseUrl: "",
    api: "openai-completions",
    auth: "apiKey",
    models: [emptyModel()],
  };
}

export function ProviderEditor({
  existing,
  saving,
  onCancel,
  onSave,
  onTest,
}: {
  existing: ProviderConfigPayload | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (result: ProviderEditorResult) => void | Promise<void>;
  onTest: (req: UpsertProviderRequest) => Promise<TestConnectionResponse>;
}) {
  const { t } = useI18n();
  const [config, setConfig] = useState<ProviderConfigPayload>(() =>
    existing ? { ...existing, models: existing.models?.length ? existing.models : [emptyModel()] } : defaultConfig(),
  );
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestConnectionResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const showKeyTimerRef = useRef<number | null>(null);

  const isEdit = !!existing;

  useEffect(() => {
    if (!showKey) return;
    if (showKeyTimerRef.current) window.clearTimeout(showKeyTimerRef.current);
    showKeyTimerRef.current = window.setTimeout(() => {
      setShowKey(false);
      showKeyTimerRef.current = null;
    }, 5_000);
    return () => {
      if (showKeyTimerRef.current) window.clearTimeout(showKeyTimerRef.current);
    };
  }, [showKey]);

  const canTest = useMemo(() => {
    return !!config.name && !!config.baseUrl && !!config.api && (config.auth !== "apiKey" || apiKey.trim().length > 0);
  }, [config.name, config.baseUrl, config.api, config.auth, apiKey]);

  const canSave = useMemo(() => {
    if (!config.name || !/^[a-zA-Z0-9_-]+$/.test(config.name)) return false;
    if (!config.baseUrl || !config.api) return false;
    if (!config.models || config.models.length === 0) return false;
    if (config.models.some((m) => !m.id || !m.id.trim())) return false;
    return true;
  }, [config]);

  const updateModel = (index: number, patch: Partial<ProviderModelPayload>) => {
    setConfig((prev) => {
      const models = [...(prev.models ?? [])];
      models[index] = { ...models[index], ...patch };
      return { ...prev, models };
    });
  };

  const removeModel = (index: number) => {
    setConfig((prev) => {
      const models = (prev.models ?? []).filter((_, i) => i !== index);
      return { ...prev, models };
    });
  };

  const addModel = () => {
    setConfig((prev) => ({ ...prev, models: [...(prev.models ?? []), emptyModel()] }));
  };

  const handleTest = async () => {
    if (!canTest || testing) return;
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const result = await onTest({
        config,
        apiKey: apiKey.trim() || undefined,
      });
      setTestResult(result);
    } catch (cause) {
      setTestResult({ ok: false, error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!canSave || saving) return;
    setError(null);
    try {
      await onSave({
        config: {
          ...config,
          name: config.name.trim(),
          baseUrl: config.baseUrl?.trim(),
          models: (config.models ?? [])
            .map((m) => ({
              id: m.id.trim(),
              name: typeof m.name === "string" && m.name.trim() ? m.name.trim() : undefined,
              contextWindow: typeof m.contextWindow === "number" ? m.contextWindow : undefined,
              maxTokens: typeof m.maxTokens === "number" ? m.maxTokens : undefined,
              reasoning: typeof m.reasoning === "boolean" ? m.reasoning : undefined,
              input: Array.isArray(m.input) ? m.input.filter((v): v is "text" | "image" => v === "text" || v === "image") : undefined,
              supportsTools: typeof m.supportsTools === "boolean" ? m.supportsTools : undefined,
            }))
            .filter((m) => m.id.length > 0),
        },
        apiKey: apiKey.trim() || undefined,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(0,0,0,0.55)",
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-editor-title"
        style={{
          width: 640,
          maxWidth: "100%",
          maxHeight: "90vh",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--ui-radius-lg)",
          background: "var(--bg-elevated)",
          boxShadow: "var(--shadow-panel)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ padding: "16px 20px 8px", borderBottom: "1px solid var(--border-strong)" }}>
          <div id="provider-editor-title" style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>
            {isEdit ? t("providers.edit") : t("providers.add")}
          </div>
        </div>

        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
          <FormRow label={t("providers.field.name")}>
            <input
              type="text"
              value={config.name}
              onChange={(e) => setConfig((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={t("providers.field.namePlaceholder")}
              disabled={isEdit || saving}
              style={inputStyle}
            />
            <Hint>{t("providers.field.nameHint")}</Hint>
          </FormRow>

          <FormRow label={t("providers.field.baseUrl")}>
            <input
              type="text"
              value={config.baseUrl ?? ""}
              onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder={t("providers.field.baseUrlPlaceholder")}
              disabled={saving}
              style={inputStyle}
            />
          </FormRow>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FormRow label={t("providers.field.api")}>
              <select
                value={config.api ?? "openai-completions"}
                onChange={(e) => setConfig((prev) => ({ ...prev, api: e.target.value as ProviderApi }))}
                disabled={saving}
                style={inputStyle}
              >
                {API_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </FormRow>
            <FormRow label={t("providers.field.auth")}>
              <select
                value={config.auth ?? "apiKey"}
                onChange={(e) => setConfig((prev) => ({ ...prev, auth: e.target.value as ProviderAuthMode }))}
                disabled={saving}
                style={inputStyle}
              >
                <option value="apiKey">{t("providers.field.authApiKey")}</option>
                <option value="none">{t("providers.field.authNone")}</option>
              </select>
            </FormRow>
          </div>

          {config.auth !== "none" && (
            <FormRow label={t("providers.field.apiKey")}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={isEdit ? "••••••••" : t("providers.field.apiKeyPlaceholder")}
                  autoComplete="off"
                  disabled={saving}
                  style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  disabled={saving}
                  style={secondaryButtonStyle}
                >
                  {showKey ? t("providers.field.apiKeyHide") : t("providers.field.apiKeyShow")}
                </button>
              </div>
              <Hint>{t("providers.field.apiKeyStoredHint")}</Hint>
            </FormRow>
          )}

          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>
              {t("providers.field.models")}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(config.models ?? []).map((model, index) => (
                <div
                  key={index}
                  style={{
                    padding: 10,
                    border: "1px solid var(--border)",
                    borderRadius: "var(--ui-radius-md)",
                    background: "var(--bg-panel)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8 }}>
                    <input
                      type="text"
                      value={model.id}
                      onChange={(e) => updateModel(index, { id: e.target.value })}
                      placeholder={t("providers.field.modelId")}
                      disabled={saving}
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      value={model.name ?? ""}
                      onChange={(e) => updateModel(index, { name: e.target.value })}
                      placeholder={t("providers.field.modelName")}
                      disabled={saving}
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      onClick={() => removeModel(index)}
                      disabled={saving || (config.models?.length ?? 0) <= 1}
                      style={{
                        ...secondaryButtonStyle,
                          color: "var(--danger)",
                          opacity: (config.models?.length ?? 0) <= 1 ? 0.5 : 1,
                          cursor: (config.models?.length ?? 0) <= 1 ? "not-allowed" : "pointer",
                      }}
                      title="Remove model"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      </svg>
                    </button>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
                    <input
                      type="number"
                      min={1}
                      value={model.contextWindow ?? ""}
                      onChange={(e) => updateModel(index, { contextWindow: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder={t("providers.field.contextWindow")}
                      disabled={saving}
                      style={inputStyle}
                    />
                    <input
                      type="number"
                      min={1}
                      value={model.maxTokens ?? ""}
                      onChange={(e) => updateModel(index, { maxTokens: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder={t("providers.field.maxTokens")}
                      disabled={saving}
                      style={inputStyle}
                    />
                    <ToggleField
                      checked={!!model.reasoning}
                      onChange={(v) => updateModel(index, { reasoning: v })}
                      label={t("providers.field.reasoning")}
                      disabled={saving}
                    />
                    <ToggleField
                      checked={!!model.supportsTools}
                      onChange={(v) => updateModel(index, { supportsTools: v })}
                      label={t("providers.field.supportsTools")}
                      disabled={saving}
                    />
                  </div>
                  <ToggleField
                    checked={model.input?.includes("image") ?? false}
                    onChange={(v) => updateModel(index, { input: v ? ["text", "image"] : ["text"] })}
                    label={t("providers.field.inputImage")}
                    disabled={saving}
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addModel}
              disabled={saving}
              style={{
                marginTop: 8,
                width: "100%",
                height: 30,
                border: "1px dashed var(--border-strong)",
                borderRadius: "var(--ui-radius-sm)",
                background: "transparent",
                color: "var(--text-muted)",
                cursor: saving ? "not-allowed" : "pointer",
                fontSize: 11,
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
              + {t("providers.addModel")}
            </button>
          </div>

          {testResult && (
            <div
              role="status"
              style={{
                marginTop: 12,
                padding: "8px 10px",
                border: `1px solid ${testResult.ok ? "var(--border)" : "var(--danger)"}`,
                borderRadius: "var(--ui-radius-sm)",
                background: testResult.ok ? "var(--bg-selected)" : "var(--danger-soft)",
                color: testResult.ok ? "var(--text)" : "var(--danger)",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              {testResult.ok
                ? t("providers.testSuccess", { count: testResult.models?.length ?? 0 })
                : testResult.status === 401
                  ? t("providers.testUnauthorized")
                  : t("providers.testFailed", { error: testResult.error ?? "unknown" })}
            </div>
          )}

          {error && (
            <div role="alert" style={{
              marginTop: 10,
              padding: "9px 11px",
              border: "1px solid var(--danger)",
              borderRadius: "var(--ui-radius-sm)",
              background: "var(--danger-soft)",
              color: "var(--danger)",
              fontSize: 12,
            }}>
              {error}
            </div>
          )}
        </div>

        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "11px 20px",
          borderTop: "1px solid var(--border-strong)",
          background: "var(--bg-panel)",
        }}>
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={!canTest || testing || saving}
            style={{
              ...secondaryButtonStyle,
              opacity: !canTest || testing || saving ? 0.6 : 1,
              cursor: !canTest || testing || saving ? "not-allowed" : "pointer",
            }}
          >
            {testing ? t("providers.testing") : t("providers.test")}
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              style={secondaryButtonStyle}
            >
              {t("providers.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!canSave || saving}
              style={{
                height: 32,
                padding: "0 12px",
                border: "1px solid var(--accent)",
                borderRadius: "var(--ui-radius-sm)",
                background: "var(--accent)",
                color: "var(--text-on-accent)",
                cursor: !canSave || saving ? "not-allowed" : "pointer",
                opacity: !canSave || saving ? 0.7 : 1,
                fontSize: 12,
                fontWeight: 600,
                boxShadow: "var(--shadow-subtle)",
              }}
            >
              {saving ? t("providers.saving") : t("providers.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 32,
  padding: "0 10px",
  border: "1px solid var(--border-strong)",
  borderRadius: "var(--ui-radius-sm)",
  background: "var(--bg-elevated)",
  color: "var(--text)",
  fontSize: 12,
  outline: "none",
  boxShadow: "var(--shadow-subtle)",
};

const secondaryButtonStyle: React.CSSProperties = {
  height: 32,
  padding: "0 10px",
  border: "1px solid var(--border-strong)",
  borderRadius: "var(--ui-radius-sm)",
  background: "var(--bg-elevated)",
  color: "var(--text-muted)",
  cursor: "pointer",
  fontSize: 12,
  boxShadow: "var(--shadow-subtle)",
  display: "flex",
  alignItems: "center",
  gap: 4,
};

function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{
        display: "block",
        marginBottom: 4,
        fontSize: 11,
        fontWeight: 600,
        color: "var(--text-muted)",
      }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 4, fontSize: 10, color: "var(--text-dim)", lineHeight: 1.5 }}>
      {children}
    </div>
  );
}

function ToggleField({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label style={{
      display: "flex",
      alignItems: "center",
      gap: 6,
      padding: "6px 8px",
      border: "1px solid var(--border)",
      borderRadius: "var(--ui-radius-sm)",
      background: "var(--bg-elevated)",
      cursor: disabled ? "not-allowed" : "pointer",
      fontSize: 11,
      color: "var(--text)",
      opacity: disabled ? 0.6 : 1,
    }}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}