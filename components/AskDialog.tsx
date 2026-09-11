"use client";
/**
 * 浏览器端的 ask 工具交互面板。渲染 lib/rpc/ask-bridge.ts 经 SSE 侧信道送来的
 * 挂起请求（ask 多问题表单 / select / editor / input / confirm），用户作答后经
 * POST /api/agent/[id]/ask 回传。语义对齐 omp TUI 的 ask 对话框：
 * 单选 radio、多选 checkbox、每题可切换"其他"自由输入。
 */
import { useState } from "react";
import type { AskUiRequest, AskUiResolution, AskDialogResultItemPayload } from "@/lib/rpc/ask-bridge";
import { useI18n } from "@/hooks/useI18n";

interface QuestionDraft {
  selected: string[];
  custom: string;
  customActive: boolean;
}

function draftFromQuestions(request: Extract<AskUiRequest, { kind: "ask" }>): Map<string, QuestionDraft> {
  const drafts = new Map<string, QuestionDraft>();
  for (const question of request.questions) {
    const recommended = question.options[question.recommended ?? -1];
    drafts.set(question.id, {
      selected: question.multi ? [] : recommended ? [recommended.label] : [],
      custom: "",
      customActive: false,
    });
  }
  return drafts;
}

function draftIsAnswered(draft: QuestionDraft): boolean {
  if (draft.customActive) return draft.custom.trim().length > 0;
  return draft.selected.length > 0;
}

function cardStyle(): React.CSSProperties {
  return {
    margin: "0 auto",
    maxWidth: 820,
    borderRadius: 14,
    border: "1px solid color-mix(in srgb, var(--accent) 45%, var(--border))",
    background: "var(--bg)",
    boxShadow: "0 1px 2px rgba(15,23,42,0.05), 0 10px 28px -14px rgba(15,23,42,0.24)",
    padding: 16,
    marginBottom: 10,
    fontSize: 13,
    lineHeight: 1.5,
  };
}

function optionButtonStyle(selected: boolean): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    width: "100%",
    textAlign: "left",
    padding: "7px 10px",
    borderRadius: 10,
    border: `1px solid ${selected ? "var(--accent)" : "color-mix(in srgb, var(--border) 80%, transparent)"}`,
    background: selected ? "color-mix(in srgb, var(--accent) 12%, var(--bg))" : "var(--bg)",
    color: "var(--text)",
    cursor: "pointer",
    fontSize: 13,
  };
}

const markerStyle: React.CSSProperties = { flexShrink: 0, marginTop: 3 };

function ActionRow({ onCancel, cancelLabel, children }: { onCancel: () => void; cancelLabel: string; children?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
      <div style={{ flex: 1 }} />
      {children}
      <button
        type="button"
        className="pi-ask-cancel"
        onClick={onCancel}
        style={{
          padding: "6px 12px",
          borderRadius: 10,
          border: "1px solid var(--border)",
          background: "transparent",
          color: "var(--text-muted)",
          cursor: "pointer",
          fontSize: 13,
        }}
      >
        {cancelLabel}
      </button>
    </div>
  );
}

function primaryButtonStyle(): React.CSSProperties {
  return {
    padding: "6px 14px",
    borderRadius: 10,
    border: "1px solid var(--accent)",
    background: "var(--accent)",
    color: "var(--bg)",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  };
}

const textAreaStyle: React.CSSProperties = {
  width: "100%",
  marginTop: 8,
  padding: "7px 10px",
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--bg)",
  color: "var(--text)",
  fontSize: 13,
  fontFamily: "inherit",
  resize: "vertical",
  minHeight: 56,
};

export function AskDialog({ request, onSubmit }: { request: AskUiRequest; onSubmit: (resolution: AskUiResolution) => void }) {
  const { t } = useI18n();
  // 以 requestId 为 key 挂载（见 ChatWindow），每个请求的状态天然重置。
  const [drafts, setDrafts] = useState(() => request.kind === "ask" ? draftFromQuestions(request) : null);
  const [freeText, setFreeText] = useState(request.kind === "editor" && request.prefill ? request.prefill : "");
  const [selectChoice, setSelectChoice] = useState<string | null>(null);

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: request.kind === "ask" ? 4 : 10 }}>
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: "var(--accent)",
          flexShrink: 0,
          animation: "pulse 1.5s infinite",
        }}
      />
      <span style={{ color: "var(--text-muted)", fontSize: 12, fontWeight: 600, letterSpacing: 0.3 }}>
        {t("chat.askDialog.title")}
      </span>
    </div>
  );

  if (request.kind === "ask") {
    const allAnswered = request.questions.every((question) => {
      const draft = drafts?.get(question.id);
      return draft !== undefined && draftIsAnswered(draft);
    });
    const submit = () => {
      if (!drafts || !allAnswered) return;
      const results: AskDialogResultItemPayload[] = request.questions.map((question) => {
        const draft = drafts.get(question.id)!;
        const custom = draft.customActive ? draft.custom.trim() : "";
        return {
          id: question.id,
          selectedOptions: custom ? [] : draft.selected,
          ...(custom ? { customInput: custom } : {}),
        };
      });
      onSubmit({ action: "submit", results });
    };
    return (
      <div style={cardStyle()} data-ask-request-id={request.requestId}>
        {header}
        {request.questions.map((question) => {
          const draft = drafts?.get(question.id) ?? { selected: [], custom: "", customActive: false };
          const toggleOption = (label: string) => {
            setDrafts((prev) => {
              if (!prev) return prev;
              const current = prev.get(question.id) ?? { selected: [], custom: "", customActive: false };
              if (question.multi) {
                const selected = current.selected.includes(label)
                  ? current.selected.filter((item) => item !== label)
                  : [...current.selected, label];
                prev.set(question.id, { ...current, selected, custom: "", customActive: false });
              } else {
                prev.set(question.id, { selected: [label], custom: "", customActive: false });
              }
              return new Map(prev);
            });
          };
          return (
            <div key={question.id} style={{ padding: "10px 0", borderTop: "1px solid color-mix(in srgb, var(--border) 60%, transparent)" }}>
              {question.header && (
                <span
                  style={{
                    display: "inline-block",
                    fontSize: 11,
                    padding: "1px 8px",
                    borderRadius: 999,
                    background: "color-mix(in srgb, var(--accent) 14%, transparent)",
                    color: "var(--accent)",
                    marginBottom: 6,
                  }}
                >
                  {question.header}
                </span>
              )}
              <div style={{ color: "var(--text)", marginBottom: 8 }}>{question.question}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {question.options.map((option) => {
                  const selected = !draft.customActive && draft.selected.includes(option.label);
                  return (
                    <button key={option.label} type="button" style={optionButtonStyle(selected)} onClick={() => toggleOption(option.label)}>
                      <span style={markerStyle}>{question.multi ? (selected ? "☑" : "☐") : selected ? "●" : "○"}</span>
                      <span style={{ minWidth: 0 }}>
                        <span>{option.label}</span>
                        {question.recommended !== undefined && question.options[question.recommended]?.label === option.label && (
                          <span style={{ color: "var(--accent)", marginLeft: 6, fontSize: 11 }}>{t("chat.askDialog.recommended")}</span>
                        )}
                        {option.description && (
                          <span style={{ display: "block", color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>{option.description}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  style={optionButtonStyle(draft.customActive)}
                  onClick={() =>
                    setDrafts((prev) => {
                      if (!prev) return prev;
                      const current = prev.get(question.id) ?? { selected: [], custom: "", customActive: false };
                      prev.set(question.id, {
                        selected: [],
                        custom: "",
                        customActive: !current.customActive,
                      });
                      return new Map(prev);
                    })
                  }
                >
                  <span style={markerStyle}>{draft.customActive ? "✎" : "○"}</span>
                  <span>{t("chat.askDialog.other")}</span>
                </button>
                {draft.customActive && (
                  <textarea
                    style={textAreaStyle}
                    value={draft.custom}
                    placeholder={t("chat.askDialog.otherPlaceholder")}
                    onChange={(e) =>
                      setDrafts((prev) => {
                        if (!prev) return prev;
                        const current = prev.get(question.id) ?? { selected: [], custom: "", customActive: false };
                        prev.set(question.id, { ...current, custom: e.target.value });
                        return new Map(prev);
                      })
                    }
                    autoFocus
                  />
                )}
              </div>
            </div>
          );
        })}
        <ActionRow cancelLabel={t("chat.askDialog.cancel")} onCancel={() => onSubmit({ action: "cancel" })}>
          <button
            type="button"
            className="pi-ask-chat"
            style={{
              padding: "6px 12px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "transparent",
              color: "var(--text)",
              cursor: "pointer",
              fontSize: 13,
            }}
            onClick={() => onSubmit({ action: "chat" })}
          >
            {t("chat.askDialog.chat")}
          </button>
          <button type="button" className="pi-ask-submit" style={primaryButtonStyle()} disabled={!allAnswered} onClick={submit}>
            {t("chat.askDialog.submit")}
          </button>
        </ActionRow>
      </div>
    );
  }

  if (request.kind === "select") {
    return (
      <div style={cardStyle()} data-ask-request-id={request.requestId}>
        {header}
        <div style={{ color: "var(--text)", marginBottom: 8 }}>{request.title}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {request.options.map((option) => {
            const selected = selectChoice === option.label;
            return (
              <button key={option.label} type="button" style={optionButtonStyle(selected)} onClick={() => setSelectChoice(option.label)}>
                <span style={markerStyle}>{request.multi ? (request.checked.includes(option.label) ? "☑" : "☐") : selected ? "●" : "○"}</span>
                <span style={{ minWidth: 0 }}>
                  <span>{option.label}</span>
                  {option.description && (
                    <span style={{ display: "block", color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>{option.description}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <ActionRow cancelLabel={t("chat.askDialog.cancel")} onCancel={() => onSubmit({ action: "cancel" })}>
          <button
            type="button"
            className="pi-ask-submit"
            style={primaryButtonStyle()}
            disabled={selectChoice === null}
            onClick={() => selectChoice !== null && onSubmit({ action: "submit", value: selectChoice })}
          >
            {t("chat.askDialog.submit")}
          </button>
        </ActionRow>
      </div>
    );
  }

  if (request.kind === "confirm") {
    return (
      <div style={cardStyle()} data-ask-request-id={request.requestId}>
        {header}
        <div style={{ color: "var(--text)", marginBottom: 4, fontWeight: 600 }}>{request.title}</div>
        {request.message && <div style={{ color: "var(--text-muted)", marginBottom: 8, whiteSpace: "pre-wrap" }}>{request.message}</div>}
        <ActionRow cancelLabel={t("chat.askDialog.cancel")} onCancel={() => onSubmit({ action: "cancel" })}>
          <button type="button" className="pi-ask-submit" style={primaryButtonStyle()} onClick={() => onSubmit({ action: "submit", confirmed: true })}>
            {t("chat.askDialog.confirm")}
          </button>
        </ActionRow>
      </div>
    );
  }

  // editor / input：自由文本。
  const placeholder = request.kind === "input" ? request.placeholder : undefined;
  const canSubmit = freeText.trim().length > 0;
  return (
    <div style={cardStyle()} data-ask-request-id={request.requestId}>
      {header}
      <div style={{ color: "var(--text)", marginBottom: 2, whiteSpace: "pre-wrap" }}>{request.title}</div>
      <textarea
        style={textAreaStyle}
        value={freeText}
        placeholder={placeholder}
        onChange={(e) => setFreeText(e.target.value)}
        autoFocus
      />
      <ActionRow cancelLabel={t("chat.askDialog.cancel")} onCancel={() => onSubmit({ action: "cancel" })}>
        <button
          type="button"
          className="pi-ask-submit"
          style={primaryButtonStyle()}
          disabled={!canSubmit}
          onClick={() => onSubmit({ action: "submit", value: freeText })}
        >
          {t("chat.askDialog.submit")}
        </button>
      </ActionRow>
    </div>
  );
}
