/**
 * Web bridge for omp's interactive tool UI (`ask` and friends).
 *
 * omp gates the `ask` tool on `session.hasUI` and executes it against an
 * `ExtensionUIContext` (select/editor/askDialog) installed via
 * `createAgentSession()`'s `setToolUIContext`. omp ships two embedded-host
 * precedents: RPC mode (`modes/rpc/rpc-mode.ts` requestRpcDialog) and ACP
 * (`modes/acp/acp-agent.ts` elicitFromAcpClient). pi-web follows the same
 * pattern: each interactive call becomes a pending request surfaced to the
 * browser over SSE and resolved by POST /api/agent/[id]/ask.
 *
 * Ask requests are transient interaction state — deliberately NOT KernelEvents
 * and never journaled. SSE frames carry a `piWebChannel: "ask"` envelope so the
 * client routes them before kernel decoding.
 */
import type {
  ExtensionAskDialogQuestion,
  ExtensionAskDialogResult,
  ExtensionUIContext,
  ExtensionUIDialogOptions,
  ExtensionUISelectItem,
} from "@oh-my-pi/pi-coding-agent";

function selectOptionLabel(option: ExtensionUISelectItem): string {
  return typeof option === "string" ? option : option.label;
}

// ============================================================================
// Wire types (server → browser)
// ============================================================================

export interface AskDialogOptionPayload {
  label: string;
  description?: string;
  preview?: string;
}

export interface AskDialogQuestionPayload {
  id: string;
  question: string;
  header?: string;
  options: AskDialogOptionPayload[];
  multi?: boolean;
  recommended?: number;
}

export interface AskSelectRequest {
  kind: "select";
  requestId: string;
  title: string;
  options: Array<{ label: string; description?: string }>;
  /** selectionMarker === "checkbox" → multi-select toggle round. */
  multi: boolean;
  checked: string[];
  markableCount?: number;
}

export interface AskEditorRequest {
  kind: "editor";
  requestId: string;
  title: string;
  prefill?: string;
}

/** Rich multi-question form — the ask tool's preferred surface. */
export interface AskDialogRequest {
  kind: "ask";
  requestId: string;
  questions: AskDialogQuestionPayload[];
}

export interface AskConfirmRequest {
  kind: "confirm";
  requestId: string;
  title: string;
  message: string;
}

export interface AskInputRequest {
  kind: "input";
  requestId: string;
  title: string;
  placeholder?: string;
}

export type AskUiRequest =
  | AskDialogRequest
  | AskSelectRequest
  | AskEditorRequest
  | AskConfirmRequest
  | AskInputRequest;

export interface AskDialogResultItemPayload {
  id: string;
  selectedOptions: string[];
  customInput?: string;
  note?: string;
}

export type AskUiResolution =
  | { action: "submit"; results?: AskDialogResultItemPayload[]; value?: string; confirmed?: boolean }
  | { action: "chat" }
  | { action: "cancel" };

export type AskBridgeEvent =
  | { type: "request"; request: AskUiRequest }
  | { type: "resolved"; requestId: string; resolution: AskUiResolution };

// ============================================================================
// Bridge
// ============================================================================

let askRequestCounter = 0;
function nextAskRequestId(): string {
  askRequestCounter += 1;
  return `ask_${Date.now().toString(36)}_${askRequestCounter.toString(36)}`;
}

/**
 * Owns the pending interactive requests for one AgentSessionWrapper. Lives on
 * the wrapper so destroying the wrapper cancels everything it owns.
 */
export class AskBridge {
  #pending = new Map<string, { request: AskUiRequest; settle: (resolution: AskUiResolution | undefined) => void }>();
  #listeners = new Set<(event: AskBridgeEvent) => void>();

  onEvent(listener: (event: AskBridgeEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #emit(event: AskBridgeEvent): void {
    for (const listener of this.#listeners) {
      try {
        listener(event);
      } catch {
        // A broken SSE listener must not break tool execution.
      }
    }
  }

  pendingRequests(): AskUiRequest[] {
    return [...this.#pending.values()].map((entry) => entry.request);
  }

  resolve(requestId: string, resolution: AskUiResolution): boolean {
    const entry = this.#pending.get(requestId);
    if (!entry) return false;
    entry.settle(resolution);
    return true;
  }

  /** Resolve every pending request as cancelled (wrapper destroy / shutdown). */
  cancelAll(): void {
    for (const entry of [...this.#pending.values()]) {
      entry.settle({ action: "cancel" });
    }
  }

  /**
   * Open a request, notify listeners, and wait for the browser's answer.
   * Mirrors omp requestRpcDialog's semantics: pre-aborted signals resolve the
   * fallback immediately; timeouts invoke `onTimeout` then resolve with
   * `onServerTimeout()`'s auto-selection (or undefined → tool-side cancel);
   * signal aborts resolve the fallback (tool-side abort).
   */
  #open<T>(
    request: AskUiRequest,
    dialogOptions: ExtensionUIDialogOptions | undefined,
    toResolution: (resolution: AskUiResolution) => T,
    fallback: T,
    onServerTimeout?: () => AskUiResolution,
  ): Promise<T> {
    const signal = dialogOptions?.signal;
    if (signal?.aborted) return Promise.resolve(fallback);

    const requestId = request.requestId;
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const { promise, resolve } = Promise.withResolvers<T>();

    const settle = (resolution: AskUiResolution | undefined) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onAbort);
      this.#pending.delete(requestId);
      resolve(resolution === undefined ? fallback : toResolution(resolution));
      this.#emit({ type: "resolved", requestId, resolution: resolution ?? { action: "cancel" } });
    };
    const onAbort = () => settle(undefined);
    signal?.addEventListener("abort", onAbort, { once: true });

    this.#pending.set(requestId, { request, settle });

    if (dialogOptions?.timeout !== undefined && dialogOptions.timeout > 0) {
      timeoutId = setTimeout(() => {
        try {
          dialogOptions.onTimeout?.();
        } catch {
          // A throwing onTimeout must not strand the dialog.
        }
        settle(onServerTimeout?.());
      }, dialogOptions.timeout);
      // A pending ask timer alone must not hold the server event loop open.
      timeoutId.unref?.();
    }

    this.#emit({ type: "request", request });
    return promise;
  }

  #toDialogResult(
    questions: ExtensionAskDialogQuestion[],
    resolution: AskUiResolution,
  ): ExtensionAskDialogResult | undefined {
    if (resolution.action === "chat") return { kind: "chat" };
    if (resolution.action !== "submit" || !resolution.results) return undefined;
    return {
      kind: "submit",
      results: resolution.results.map((result) => {
        const question = questions.find((q) => q.id === result.id);
        return {
          id: result.id,
          question: question?.question ?? "",
          options: question?.options.map((option) => option.label) ?? [],
          multi: question?.multi ?? false,
          selectedOptions: result.selectedOptions,
          ...(result.customInput !== undefined ? { customInput: result.customInput } : {}),
          ...(result.note !== undefined ? { note: result.note } : {}),
        };
      }),
    };
  }

  /**
   * The ExtensionUIContext handed to omp. Interactive surfaces (select /
   * editor / askDialog / confirm / input) round-trip through the browser;
   * TUI-specific surfaces are stubbed exactly like omp's own RPC/ACP hosts.
   */
  createUiContext(): ExtensionUIContext {
    const openSelect = (title: string, options: ExtensionUISelectItem[], dialogOptions?: ExtensionUIDialogOptions) =>
      this.#open<string | undefined>(
        {
          kind: "select",
          requestId: nextAskRequestId(),
          title,
          options: options.map((option) => {
            const label = selectOptionLabel(option);
            const description = typeof option === "string" ? undefined : option.description;
            return description ? { label, description } : { label };
          }),
          multi: dialogOptions?.selectionMarker === "checkbox",
          checked: (dialogOptions?.checkedIndices ?? [])
            .map((index) => options[index])
            .map((option) => (option === undefined ? undefined : selectOptionLabel(option)))
            .filter((label): label is string => label !== undefined),
          ...(dialogOptions?.markableCount !== undefined ? { markableCount: dialogOptions.markableCount } : {}),
        },
        dialogOptions,
        (resolution) => (resolution.action === "submit" && typeof resolution.value === "string" ? resolution.value : undefined),
        undefined,
      );
    const openText = (
      kind: "editor" | "input",
      title: string,
      extra: { prefill?: string; placeholder?: string },
      dialogOptions?: ExtensionUIDialogOptions,
    ) =>
      this.#open<string | undefined>(
        {
          kind,
          requestId: nextAskRequestId(),
          title,
          ...extra,
        } as AskUiRequest,
        dialogOptions,
        (resolution) => (resolution.action === "submit" && typeof resolution.value === "string" ? resolution.value : undefined),
        undefined,
      );

    return {
      select: (title: string, options: ExtensionUISelectItem[], dialogOptions?: ExtensionUIDialogOptions) =>
        openSelect(title, options, dialogOptions),
      confirm: (title: string, message: string, dialogOptions?: ExtensionUIDialogOptions) =>
        this.#open<boolean>(
          { kind: "confirm", requestId: nextAskRequestId(), title, message },
          dialogOptions,
          (resolution) => resolution.action === "submit" && resolution.confirmed === true,
          false,
        ),
      input: (title: string, placeholder?: string, dialogOptions?: ExtensionUIDialogOptions) =>
        openText("input", title, placeholder ? { placeholder } : {}, dialogOptions),
      askDialog: (questions: ExtensionAskDialogQuestion[], dialogOptions?: ExtensionUIDialogOptions) =>
        this.#open<ExtensionAskDialogResult | undefined>(
          {
            kind: "ask",
            requestId: nextAskRequestId(),
            questions: questions.map((question) => ({
              id: question.id,
              question: question.question,
              ...(question.header?.trim() ? { header: question.header } : {}),
              options: question.options.map((option) => ({
                label: option.label,
                ...(option.description?.trim() ? { description: option.description.trim() } : {}),
                ...(option.preview?.trim() ? { preview: option.preview } : {}),
              })),
              ...(question.multi !== undefined ? { multi: question.multi } : {}),
              ...(question.recommended !== undefined ? { recommended: question.recommended } : {}),
            })),
          },
          dialogOptions,
          (resolution) => this.#toDialogResult(questions, resolution),
          undefined,
          // Server-side ask.timeout: auto-select the recommended (or first)
          // option per question so the turn continues instead of aborting —
          // matches AskTool's own timeout semantics.
          () => ({
            action: "submit",
            results: questions.map((question) => ({
              id: question.id,
              selectedOptions: [question.options[question.recommended ?? 0]?.label ?? question.options[0]?.label].filter(
                (label): label is string => label !== undefined,
              ),
            })),
          }),
        ),
      editor: (title: string, prefill?: string, dialogOptions?: ExtensionUIDialogOptions) =>
        openText("editor", title, prefill ? { prefill } : {}, dialogOptions),
      notify: () => {},
      onTerminalInput: () => () => {},
      setStatus: () => {},
      setWorkingMessage: () => {},
      setWidget: () => {},
      setFooter: () => {},
      setHeader: () => {},
      setTitle: () => {},
      custom: async () => undefined as never,
      pasteToEditor: () => {},
      setEditorText: () => {},
      getEditorText: () => "",
      addAutocompleteProvider: () => {},
      setEditorComponent: () => {},
      getAllThemes: async () => [],
      getTheme: async () => undefined,
      setTheme: async () => ({ success: false, error: "Theme changes are unavailable in Pi Web" }),
      getToolsExpanded: () => false,
      setToolsExpanded: () => {},
      // pi-web 无 TUI；theme 仅供 omp 内部渲染路径读取，交互桥不触达。
      theme: undefined,
    } as unknown as ExtensionUIContext;
  }
}

export function encodeAskSseFrame(event: AskBridgeEvent): string {
  return `data: ${JSON.stringify({ piWebChannel: "ask", event })}\n\n`;
}
