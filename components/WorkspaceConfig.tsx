"use client";

import { useEffect, useMemo, useState } from "react";
import { requestJson } from "@/lib/api-client";
import type { AppSettingsResponse } from "@/lib/api-types";
import { useI18n } from "@/hooks/useI18n";
import type { TranslationParams } from "@/lib/i18n/types";
import { pickNativeDirectory } from "@/lib/native-directory-picker";
import {
  BUILTIN_TOOL_SLOTS,
  builtinSlotLabel,
  OMP_BUILTIN_TOOL_CATALOG,
  TOOL_CATEGORIES,
  type ToolCategory,
  type ToolMeta,
  type UserToolSlot,
} from "@/lib/tool-presets";

type AdvancedTab = "workspace" | "tools" | "subagents";
type ToolCategoryKey = ToolMeta["category"];

export function WorkspaceConfig({
  onClose,
  initialTab = "workspace",
}: {
  onClose: () => void;
  initialTab?: AdvancedTab;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<AdvancedTab>(initialTab);

  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(0,0,0,0.4)",
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="advanced-settings-title"
        style={{
          width: 720,
          maxWidth: "100%",
          height: 560,
          maxHeight: "90vh",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--ui-radius-lg)",
          background: "var(--bg-elevated)",
          boxShadow: "var(--shadow-panel)",
          overflow: "hidden",
          display: "flex",
        }}
      >
        <nav
          aria-label={t("advancedSettings.tabsLabel")}
          style={{
            width: 168,
            flexShrink: 0,
            borderRight: "1px solid var(--border-strong)",
            background: "var(--bg-panel)",
            padding: "12px 8px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div style={{
            padding: "8px 12px 12px",
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            color: "var(--text-dim)",
            fontFamily: "var(--font-mono)",
          }}>
            {t("advancedSettings.tabsLabel")}
          </div>
          <TabButton
            active={tab === "workspace"}
            onClick={() => setTab("workspace")}
            label={t("advancedSettings.tabs.workspace")}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9.5L12 4l9 5.5V20a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1V9.5z" />
              </svg>
            }
          />
          <TabButton
            active={tab === "tools"}
            onClick={() => setTab("tools")}
            label={t("advancedSettings.tabs.tools")}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
            }
          />
          <TabButton
            active={tab === "subagents"}
            onClick={() => setTab("subagents")}
            label={t("advancedSettings.tabs.subagents")}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
            }
          />
        </nav>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          {tab === "workspace" ? <WorkspaceTab onClose={onClose} /> : tab === "tools" ? <ToolsTab onClose={onClose} /> : <SubagentsTab onClose={onClose} />}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 12px",
        border: "none",
        borderRadius: "var(--ui-radius-sm)",
        background: active ? "var(--bg-selected)" : "transparent",
        color: active ? "var(--text)" : "var(--text-muted)",
        cursor: "pointer",
        fontSize: 13,
        textAlign: "left",
        fontWeight: active ? 600 : 500,
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "var(--bg-hover)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? "var(--bg-selected)" : "transparent";
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function WorkspaceTab({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"daily" | "fixed">("daily");
  const [path, setPath] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void requestJson<AppSettingsResponse>("/api/settings")
      .then((data) => {
        if (data.defaultCwd) {
          setMode("fixed");
          setPath(data.defaultCwd);
        } else {
          setMode("daily");
          setPath("");
        }
        setError(null);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePickDirectory = async () => {
    const result = await pickNativeDirectory();
    if (result.status === "cancelled") return;
    if (result.status === "unavailable") {
      setError(t("directoryPicker.nativeUnavailable"));
      return;
    }
    if (result.status === "error") {
      setError(t("directoryPicker.nativeFailed"));
      return;
    }

    setPath(result.path);
    setMode("fixed");
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (mode === "fixed" && !path.trim()) {
        throw new Error(t("workspaceConfig.pathRequired"));
      }

      const payload = mode === "daily"
        ? { defaultCwd: null }
        : { defaultCwd: path.trim() };
      const data = await requestJson<AppSettingsResponse>("/api/settings", {
        method: "PUT",
        json: payload,
      });
      if (data.defaultCwd) setPath(data.defaultCwd);
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 0", flex: 1, overflowY: "auto" }}>
        <div id="advanced-settings-title" style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
          {t("workspaceConfig.title")}
        </div>
        <div style={{
          marginTop: 7,
          fontSize: 12,
          lineHeight: 1.6,
          color: "var(--text-muted)",
        }}>
          {t("workspaceConfig.description")}
        </div>

        <div style={{
          marginTop: 12,
          padding: 12,
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--ui-radius-md)",
          background: "var(--bg-panel)",
          boxShadow: "var(--shadow-subtle)",
        }}>
          <div style={{ fontSize: 13, color: "var(--text)", fontWeight: 600 }}>
            {t("workspaceConfig.defaultDirectoryLabel")}
          </div>
          <div style={{ marginTop: 4, fontSize: 12, color: "var(--text-dim)" }}>
            {t("workspaceConfig.defaultDirectoryHint")}
          </div>

          <select
            value={mode}
            onChange={(event) => {
              const next = event.target.value === "fixed" ? "fixed" : "daily";
              setMode(next);
            }}
            disabled={loading || saving}
            style={{
              marginTop: 8,
              width: "100%",
              height: 32,
              padding: "0 10px",
              border: "1px solid var(--border-strong)",
              borderRadius: "var(--ui-radius-sm)",
              outline: "none",
              background: "var(--bg-elevated)",
              color: "var(--text)",
              fontSize: 12,
              boxShadow: "var(--shadow-subtle)",
              transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
            }}
          >
            <option value="daily">{t("workspaceConfig.dailyTitle")}</option>
            <option value="fixed">{t("workspaceConfig.fixedTitle")}</option>
          </select>

          {mode === "fixed" && (
            <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="text"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                placeholder={t("workspaceConfig.pathPlaceholder")}
                disabled={loading || saving}
                style={{
                  minWidth: 0,
                  flex: 1,
                  height: 32,
                  padding: "0 10px",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "var(--ui-radius-sm)",
                  outline: "none",
                  background: "var(--bg-elevated)",
                  color: "var(--text)",
                  fontSize: 12,
                  boxShadow: "var(--shadow-subtle)",
                  transition: "border-color var(--transition-fast), box-shadow var(--transition-fast)",
                }}
              />
              <button
                type="button"
                onClick={() => void handlePickDirectory()}
                disabled={loading || saving}
                style={{
                  height: 32,
                  padding: "0 10px",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "var(--ui-radius-sm)",
                  background: "var(--bg-elevated)",
                  color: "var(--text-muted)",
                  cursor: loading || saving ? "not-allowed" : "pointer",
                  fontSize: 12,
                  opacity: loading || saving ? 0.65 : 1,
                  boxShadow: "var(--shadow-subtle)",
                  transition: "background var(--transition-fast), border-color var(--transition-fast)",
                }}
              >
                {t("workspaceConfig.browse")}
              </button>
            </div>
          )}
        </div>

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
          onClick={handleSave}
          disabled={loading || saving}
          style={{
            height: 32,
            padding: "0 12px",
            border: "1px solid var(--accent)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--accent)",
            color: "var(--text-on-accent)",
            cursor: loading || saving ? "wait" : "pointer",
            opacity: loading || saving ? 0.7 : 1,
            fontSize: 12,
            fontWeight: 600,
            boxShadow: "var(--shadow-subtle)",
          }}
        >
          {saving ? t("workspaceConfig.saving") : t("workspaceConfig.save")}
        </button>
      </div>
    </div>
  );
}

function toolsByCategory(): Array<{ category: ToolCategoryKey; i18nKey: string; tools: ToolMeta[] }> {
  const buckets = new Map<ToolCategoryKey, ToolMeta[]>();
  for (const tool of OMP_BUILTIN_TOOL_CATALOG) {
    const list = buckets.get(tool.category) ?? [];
    list.push(tool);
    buckets.set(tool.category, list);
  }
  return TOOL_CATEGORIES
    .map((cat) => {
      const tools = buckets.get(cat.id) ?? [];
      return { category: cat.id, i18nKey: cat.i18nKey, tools };
    })
    .filter((group) => group.tools.length > 0);
}

function newSlotId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `slot_${crypto.randomUUID()}`;
  }
  return `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function cloneBuiltin(builtin: UserToolSlot): UserToolSlot {
  return {
    id: newSlotId(),
    name: builtinSlotLabel(builtin, (k) => k),
    toolNames: [...builtin.toolNames],
  };
}

function ToolsTab({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [slots, setSlots] = useState<UserToolSlot[]>([]);
  const [defaultSlotId, setDefaultSlotId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void requestJson<AppSettingsResponse>("/api/settings")
      .then((data) => {
        setSlots(data.userToolSlots ?? []);
        setDefaultSlotId(data.defaultToolSlotId ?? null);
        setError(null);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => setLoading(false));
  }, []);

  const addSlot = () => {
    setSlots((prev) => [
      ...prev,
      {
        id: newSlotId(),
        name: t("advancedSettings.toolsNewSlotName"),
        toolNames: ["read", "bash", "edit", "write"],
      },
    ]);
  };

  const cloneBuiltinSlot = (builtin: UserToolSlot) => {
    const cloned = cloneBuiltin(builtin);
    setSlots((prev) => [...prev, cloned]);
  };

  const removeSlot = (id: string) => {
    setSlots((prev) => prev.filter((slot) => slot.id !== id));
    setDefaultSlotId((prev) => (prev === id ? null : prev));
  };

  const updateSlot = (id: string, patch: Partial<Omit<UserToolSlot, "id">>) => {
    setSlots((prev) => prev.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)));
  };

  const toggleTool = (slotId: string, toolName: string) => {
    setSlots((prev) => prev.map((slot) => {
      if (slot.id !== slotId) return slot;
      const has = slot.toolNames.includes(toolName);
      const toolNames = has
        ? slot.toolNames.filter((n) => n !== toolName)
        : [...slot.toolNames, toolName];
      return { ...slot, toolNames };
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const trimmed = slots.map((slot) => ({
        ...slot,
        name: slot.name.trim() || t("advancedSettings.toolsUnnamedSlot"),
      }));
      // Ensure default points at an existing slot
      const validDefaultId = trimmed.some((slot) => slot.id === defaultSlotId)
        ? defaultSlotId
        : null;
      const data = await requestJson<AppSettingsResponse>("/api/settings", {
        method: "PUT",
        json: { userToolSlots: trimmed, defaultToolSlotId: validDefaultId },
      });
      setSlots(data.userToolSlots ?? trimmed);
      setDefaultSlotId(data.defaultToolSlotId ?? null);
      // Notify the chat session hook to refetch slots so the ChatInput
      // dropdown reflects the change without a page refresh.
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const groups = useMemo(() => toolsByCategory(), []);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 0", flex: 1, overflowY: "auto" }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
          {t("advancedSettings.toolsTitle")}
        </div>
        <div style={{
          marginTop: 7,
          fontSize: 12,
          lineHeight: 1.6,
          color: "var(--text-muted)",
        }}>
          {t("advancedSettings.toolsDescription")}
        </div>

        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10, opacity: loading ? 0.6 : 1 }}>
          <div style={{
            padding: "0 2px",
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: 0.5,
            color: "var(--text-dim)",
            fontFamily: "var(--font-mono)",
          }}>
            {t("advancedSettings.toolsBuiltinsHeader")}
          </div>
          {BUILTIN_TOOL_SLOTS.map((builtin) => (
            <BuiltinSlotCard
              key={builtin.id}
              slot={builtin}
              isDefault={defaultSlotId === builtin.id}
              disabled={loading || saving}
              onSetDefault={() => setDefaultSlotId(builtin.id)}
              onClone={() => cloneBuiltinSlot(builtin)}
              t={t}
            />
          ))}
          {slots.length > 0 && (
            <div style={{
              padding: "8px 2px 0",
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: 0.5,
              color: "var(--text-dim)",
              fontFamily: "var(--font-mono)",
            }}>
              {t("advancedSettings.toolsUserHeader")}
            </div>
          )}
          {slots.length === 0 && !loading && (
            <div style={{
              padding: "16px 12px",
              border: "1px dashed var(--border-strong)",
              borderRadius: "var(--ui-radius-md)",
              color: "var(--text-dim)",
              fontSize: 12,
              textAlign: "center",
            }}>
              {t("advancedSettings.toolsEmpty")}
            </div>
          )}
          {slots.map((slot) => (
            <SlotCard
              key={slot.id}
              slot={slot}
              isDefault={defaultSlotId === slot.id}
              disabled={loading || saving}
              groups={groups}
              onChangeName={(name) => updateSlot(slot.id, { name })}
              onToggleTool={(name) => toggleTool(slot.id, name)}
              onSetDefault={() => setDefaultSlotId(slot.id)}
              onDelete={() => removeSlot(slot.id)}
              t={t}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={addSlot}
          disabled={loading || saving}
          style={{
            marginTop: 10,
            width: "100%",
            height: 36,
            border: "1px dashed var(--border-strong)",
            borderRadius: "var(--ui-radius-md)",
            background: "transparent",
            color: "var(--text-muted)",
            cursor: loading || saving ? "not-allowed" : "pointer",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
          onMouseEnter={(e) => {
            if (loading || saving) return;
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
          {t("advancedSettings.toolsNewSlot")}
        </button>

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
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={loading || saving}
          style={{
            height: 32,
            padding: "0 12px",
            border: "1px solid var(--accent)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--accent)",
            color: "var(--text-on-accent)",
            cursor: loading || saving ? "wait" : "pointer",
            opacity: loading || saving ? 0.7 : 1,
            fontSize: 12,
            fontWeight: 600,
            boxShadow: "var(--shadow-subtle)",
          }}
        >
          {saving ? t("advancedSettings.toolsSaving") : t("advancedSettings.toolsSave")}
        </button>
      </div>
    </div>
  );
}

function BuiltinSlotCard({
  slot,
  isDefault,
  disabled,
  onSetDefault,
  onClone,
  t,
}: {
  slot: UserToolSlot;
  isDefault: boolean;
  disabled: boolean;
  onSetDefault: () => void;
  onClone: () => void;
  t: (key: string, params?: TranslationParams) => string;
}) {
  const label = builtinSlotLabel(slot, t);
  return (
    <div style={{
      border: "1px solid var(--border-strong)",
      borderRadius: "var(--ui-radius-md)",
      background: "var(--bg-panel)",
      boxShadow: "var(--shadow-subtle)",
      overflow: "hidden",
      opacity: disabled ? 0.7 : 1,
    }}>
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
          {label}
          <span style={{
            marginLeft: 6,
            fontSize: 10,
            fontWeight: 500,
            color: "var(--text-dim)",
            textTransform: "uppercase",
            letterSpacing: 0.4,
            fontFamily: "var(--font-mono)",
          }}>
            {t("chat.toolsCatalog.builtinBadge")}
          </span>
        </span>
        <span style={{
          fontSize: 11,
          color: "var(--text-dim)",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}>
          {t("chat.toolsCatalog.slotToolCount", { count: slot.toolNames.length })}
        </span>
        <label style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          fontSize: 11,
          color: "var(--text-muted)",
          cursor: disabled ? "not-allowed" : "pointer",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}>
          <input
            type="radio"
            name="defaultToolSlot"
            checked={isDefault}
            disabled={disabled}
            onChange={onSetDefault}
          />
          {t("advancedSettings.toolsSetAsDefault")}
        </label>
        <button
          type="button"
          onClick={onClone}
          disabled={disabled}
          title={t("advancedSettings.toolsCloneTitle")}
          aria-label={t("advancedSettings.toolsCloneTitle")}
          style={{
            height: 28,
            padding: "0 10px",
            border: "1px solid var(--border)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--bg-elevated)",
            color: "var(--text-muted)",
            cursor: disabled ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            gap: 4,
            fontSize: 11,
            flexShrink: 0,
          }}
          onMouseEnter={(e) => {
            if (disabled) return;
            e.currentTarget.style.background = "var(--bg-hover)";
            e.currentTarget.style.color = "var(--text)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "var(--bg-elevated)";
            e.currentTarget.style.color = "var(--text-muted)";
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          {t("advancedSettings.toolsClone")}
        </button>
      </div>
    </div>
  );
}

function SlotCard({
  slot,
  isDefault,
  disabled,
  groups,
  onChangeName,
  onToggleTool,
  onSetDefault,
  onDelete,
  t,
}: {
  slot: UserToolSlot;
  isDefault: boolean;
  disabled: boolean;
  groups: Array<{ category: ToolCategory; i18nKey: string; tools: ToolMeta[] }>;
  onChangeName: (name: string) => void;
  onToggleTool: (name: string) => void;
  onSetDefault: () => void;
  onDelete: () => void;
  t: (key: string, params?: TranslationParams) => string;
}) {
  const enabled = new Set(slot.toolNames);
  return (
    <div style={{
      border: "1px solid var(--border-strong)",
      borderRadius: "var(--ui-radius-md)",
      background: "var(--bg-panel)",
      boxShadow: "var(--shadow-subtle)",
      overflow: "hidden",
    }}>
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "10px 12px",
        borderBottom: "1px solid var(--border-strong)",
        background: "var(--bg-elevated)",
      }}>
        <input
          type="text"
          value={slot.name}
          onChange={(e) => onChangeName(e.target.value)}
          disabled={disabled}
          placeholder={t("advancedSettings.toolsSlotNamePlaceholder")}
          style={{
            flex: 1,
            minWidth: 0,
            height: 28,
            padding: "0 8px",
            border: "1px solid var(--border)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--bg-elevated)",
            color: "var(--text)",
            fontSize: 13,
            fontWeight: 600,
            outline: "none",
          }}
        />
        <span style={{
          fontSize: 11,
          color: "var(--text-dim)",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}>
          {t("chat.toolsCatalog.slotToolCount", { count: slot.toolNames.length })}
        </span>
        <label style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          fontSize: 11,
          color: "var(--text-muted)",
          cursor: disabled ? "not-allowed" : "pointer",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}>
          <input
            type="radio"
            name="defaultToolSlot"
            checked={isDefault}
            disabled={disabled}
            onChange={onSetDefault}
          />
          {t("advancedSettings.toolsSetAsDefault")}
        </label>
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          title={t("advancedSettings.toolsDeleteSlot")}
          aria-label={t("advancedSettings.toolsDeleteSlot")}
          style={{
            height: 28,
            width: 28,
            border: "1px solid var(--border)",
            borderRadius: "var(--ui-radius-sm)",
            background: "var(--bg-elevated)",
            color: "var(--text-muted)",
            cursor: disabled ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
            <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
          </svg>
        </button>
      </div>
      <div style={{
        padding: "8px 12px",
        maxHeight: 220,
        overflowY: "auto",
        opacity: disabled ? 0.7 : 1,
      }}>
        {groups.map((group) => (
          <div key={group.category} style={{ padding: "4px 0" }}>
            <div style={{
              padding: "2px 0 4px",
              fontSize: 10,
              textTransform: "uppercase",
              letterSpacing: 0.5,
              color: "var(--text-dim)",
              fontFamily: "var(--font-mono)",
            }}>
              {t(`chat.toolsCatalog.category.${group.i18nKey}`)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 12px" }}>
              {group.tools.map((tool) => {
                const checked = enabled.has(tool.name);
                return (
                  <label
                    key={tool.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "3px 4px",
                      cursor: disabled ? "not-allowed" : "pointer",
                      borderRadius: 4,
                      fontSize: 11,
                      color: "var(--text)",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => onToggleTool(tool.name)}
                      style={{ flexShrink: 0 }}
                    />
                    <span style={{
                      fontFamily: "var(--font-mono)",
                      fontWeight: checked ? 600 : 400,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}>
                      {t(`chat.toolsCatalog.entries.${tool.i18nKey}.title`)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Subagents tab ───────────────────────────────────────────────────────────

// omp 内置子代理的默认列表（与 omp src/prompts/agents/*.md 一一对应）。
// 用户可随时在下方「新增代理」中创建自定义代理并为其单独配模型。
const DEFAULT_AGENT_NAMES = [
  "task",
  "scout",
  "reviewer",
  "security-reviewer",
  "designer",
  "init",
  "librarian",
];

function newOverrideKey(overrides: Record<string, string>): string {
  let i = 1;
  while (overrides[`agent${i}`]) i++;
  return `agent${i}`;
}

function SubagentsTab({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void requestJson<Record<string, string>>("/api/settings/task-agent-models")
      .then((data) => {
        if (data && typeof data === "object") setOverrides(data);
        setError(null);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => setLoading(false));
  }, []);

  const updateOverride = (key: string, value: string) => {
    setOverrides((prev) => ({ ...prev, [key]: value }));
  };

  const addRow = () => {
    setOverrides((prev) => {
      const key = newOverrideKey(prev);
      return { ...prev, [key]: "" };
    });
  };

  const removeRow = (key: string) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const filtered: Record<string, string> = {};
      for (const [k, v] of Object.entries(overrides)) {
        if (k.trim() && v.trim()) filtered[k.trim()] = v.trim();
      }
      await requestJson<{ ok: boolean }>("/api/settings/task-agent-models", {
        method: "PUT",
        json: filtered,
      });
      window.dispatchEvent(new CustomEvent("pi-web:app-settings-updated"));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 0", flex: 1, overflowY: "auto" }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
          {t("advancedSettings.subagentsTitle")}
        </div>
        <div style={{ marginTop: 7, fontSize: 12, lineHeight: 1.6, color: "var(--text-muted)" }}>
          {t("advancedSettings.subagentsDescription")}
        </div>

        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
          {DEFAULT_AGENT_NAMES.map((name) => (
            <OverrideRow
              key={name}
              agentName={name}
              value={overrides[name] ?? ""}
              isBuiltIn
              disabled={loading || saving}
              onChange={(v) => updateOverride(name, v)}
              t={t}
            />
          ))}

          {Object.entries(overrides)
            .filter(([k]) => !DEFAULT_AGENT_NAMES.includes(k))
            .map(([key, value]) => (
              <OverrideRow
                key={key}
                agentName={key}
                value={value}
                isBuiltIn={false}
                disabled={loading || saving}
                onChange={(v) => updateOverride(key, v)}
                onRemove={() => removeRow(key)}
                t={t}
              />
            ))}
        </div>

        {error && (
          <div role="alert" style={{ marginTop: 10, padding: "9px 11px", border: "1px solid color-mix(in srgb, var(--danger) 28%, var(--border))", borderRadius: "var(--ui-radius-sm)", background: "var(--danger-soft)", color: "var(--danger)", fontSize: 12, lineHeight: 1.5 }}>
            {error}
          </div>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "11px 20px", borderTop: "1px solid var(--border-strong)", background: "var(--bg-panel)" }}>
        <button type="button" onClick={addRow} disabled={loading || saving}
          style={{ height: 32, padding: "0 12px", border: "1px dashed var(--border-strong)", borderRadius: "var(--ui-radius-sm)", background: "transparent", color: "var(--text-muted)", cursor: loading || saving ? "not-allowed" : "pointer", fontSize: 12, display: "flex", alignItems: "center", gap: 6, opacity: loading || saving ? 0.65 : 1 }}
          onMouseEnter={(e) => { if (!loading && !saving) { e.currentTarget.style.background = "var(--bg-hover)"; e.currentTarget.style.color = "var(--text)"; } }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
          {t("advancedSettings.subagentsAddRow")}
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onClose} disabled={saving}
            style={{ height: 32, padding: "0 12px", border: "1px solid var(--border-strong)", borderRadius: "var(--ui-radius-sm)", background: "var(--bg-elevated)", color: "var(--text-muted)", cursor: saving ? "not-allowed" : "pointer", fontSize: 12, boxShadow: "var(--shadow-subtle)" }}
          >
            {t("sidebar.cancel")}
          </button>
          <button type="button" onClick={() => void handleSave()} disabled={loading || saving}
            style={{ height: 32, padding: "0 12px", border: "1px solid var(--accent)", borderRadius: "var(--ui-radius-sm)", background: "var(--accent)", color: "var(--text-on-accent)", cursor: loading || saving ? "wait" : "pointer", opacity: loading || saving ? 0.7 : 1, fontSize: 12, fontWeight: 600, boxShadow: "var(--shadow-subtle)" }}
          >
            {saving ? t("advancedSettings.toolsSaving") : t("advancedSettings.toolsSave")}
          </button>
        </div>
      </div>
    </div>
  );
}

function OverrideRow({
  agentName,
  value,
  isBuiltIn,
  disabled,
  onChange,
  onRemove,
  t,
}: {
  agentName: string;
  value: string;
  isBuiltIn: boolean;
  disabled: boolean;
  onChange: (v: string) => void;
  onRemove?: () => void;
  t: (key: string, params?: TranslationParams) => string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", border: "1px solid var(--border-strong)", borderRadius: "var(--ui-radius-sm)", background: "var(--bg-panel)" }}>
      <span style={{ flexShrink: 0, fontSize: 12, fontFamily: "var(--font-mono)", fontWeight: 600, color: isBuiltIn ? "var(--text)" : "var(--text-muted)", minWidth: 72 }}>
        {agentName}
        {isBuiltIn && (
          <span style={{ marginLeft: 6, fontSize: 10, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.4 }}>
            {t("chat.toolsCatalog.builtinBadge")}
          </span>
        )}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="provider/model-id (留空使用默认)"
        style={{ flex: 1, minWidth: 0, height: 28, padding: "0 8px", border: "1px solid var(--border)", borderRadius: "var(--ui-radius-sm)", background: "var(--bg-elevated)", color: "var(--text)", fontSize: 12, outline: "none", fontFamily: "var(--font-mono)" }}
      />
      {!isBuiltIn && (
        <button type="button" onClick={onRemove} disabled={disabled}
          title={t("advancedSettings.subagentsRemoveRow")}
          aria-label={t("advancedSettings.subagentsRemoveRow")}
          style={{ height: 28, width: 28, border: "1px solid var(--border)", borderRadius: "var(--ui-radius-sm)", background: "var(--bg-elevated)", color: "var(--text-muted)", cursor: disabled ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
          onMouseEnter={(e) => { if (!disabled) { e.currentTarget.style.background = "var(--danger-soft)"; e.currentTarget.style.color = "var(--danger)"; } }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
        </button>
      )}
    </div>
  );
}
