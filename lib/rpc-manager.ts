import { existsSync, writeFileSync } from "fs";
import { cacheSessionPath, invalidateSessionListCache } from "./session-reader";
import type { AgentSessionLike } from "./pi-types";
import {
  PiRuntimeAdapter,
  applyEmptySystemPromptPatch,
  applySessionManagerFlushedPatch,
  createPiSession,
  parseAgentImages,
  toKernelEventFromPiEvent,
} from "./adapters/pi";
import {
  createKernelEvent,
  createOperationId,
  type KernelEvent,
  type RuntimeContext,
  type RuntimeCommand,
} from "./kernel";
import { getKernelServices } from "./application/services";
import { OperationLifecycleTracker } from "./rpc/operation-lifecycle";
import {
  AskBridge,
  type AskBridgeEvent,
  type AskUiRequest,
  type AskUiResolution,
} from "./rpc/ask-bridge";
import type { ExtensionUIContext } from "@oh-my-pi/pi-coding-agent";
import {
  getRegisteredSession,
  getRunningSessionIds,
  getSessionRegistry,
  getSessionStartLocks,
  destroySessionsForCwd,
  hasBusySessionForCwd,
  notifyRunningSessionsChanged,
  subscribeToRunningSessions,
  trackStartingSessionCwd,
} from "./rpc/session-registry";
import {
  dispatchStandardCommand,
  STANDARD_COMMAND_NOT_HANDLED,
} from "./rpc/standard-command-handlers";

// ============================================================================
// Types
// ============================================================================

type EventListener = (event: KernelEvent, sequence?: number) => void;

// ============================================================================
// AgentSessionWrapper
// Wraps AgentSession with the same interface the rest of the app expects
// ============================================================================

export class AgentSessionWrapper {
  private listeners: EventListener[] = [];
  private promptRunning = false;
  private forceEmptySystemPrompt = false;
  private unsubscribe: (() => void) | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private onDestroyCallback: (() => void) | null = null;
  private _alive = true;
  private readonly runtime: PiRuntimeAdapter;
  private readonly operationLifecycle = new OperationLifecycleTracker();
  private readonly askBridge = new AskBridge();

  constructor(
    public readonly inner: AgentSessionLike,
    private readonly runtimeContext: RuntimeContext,
  ) {
    this.runtime = new PiRuntimeAdapter(inner);
  }

  get sessionId(): string {
    return this.inner.sessionId;
  }

  get cwd(): string {
    return this.inner.sessionManager.getCwd();
  }

  get sessionFile(): string {
    return this.inner.sessionFile ?? "";
  }

  getRuntimeContext(): RuntimeContext {
    return this.runtimeContext;
  }

  isAlive(): boolean {
    return this._alive;
  }

  isRunning(): boolean {
    return this._alive && (this.promptRunning || this.inner.isStreaming || this.inner.isCompacting || this.inner.isBashRunning);
  }

  start(): void {
    this.unsubscribe = this.inner.subscribe((event: { type: string; [key: string]: unknown }) => {
      this.resetIdleTimer();
      if (event.type === "agent_end") {
        invalidateSessionListCache();
      }
      const kernelEvent = toKernelEventFromPiEvent(event, {
        taskId: this.runtimeContext.taskId,
        runId: this.runtimeContext.runId,
        operationId: this.getCurrentOperationId(),
      });
      if (kernelEvent) this.emit(kernelEvent);
      // Streaming / compaction / tool events flow through here; re-broadcast
      // the running-status snapshot so the sidebar can update live.
      notifyRunningChange();
    });
    this.resetIdleTimer();
    notifyRunningChange();
  }

  setForceEmptySystemPrompt(force: boolean): void {
    this.forceEmptySystemPrompt = force;
    this.applyForcedEmptySystemPrompt();
  }

  private async withFinalRunningNotification<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } finally {
      notifyRunningChange();
    }
  }

  private applyForcedEmptySystemPrompt(): void {
    applyEmptySystemPromptPatch(this.inner, this.forceEmptySystemPrompt);
  }

  private getTaskId() {
    return this.runtimeContext.taskId;
  }

  private getRunId() {
    return this.runtimeContext.runId;
  }

  private getCurrentOperationId(): string | undefined {
    return this.operationLifecycle.current("prompt")
      ?? this.operationLifecycle.current("bash")
      ?? this.operationLifecycle.current("compact");
  }

  private emit(event: KernelEvent): void {
    const stored = getKernelServices().eventService.tryAppendRuntimeEvent(event);
    for (const l of this.listeners) l(event, stored?.sequence);
  }

  private resetIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.isRunning()) {
        this.resetIdleTimer();
        return;
      }
      this.destroy();
    }, 10 * 60 * 1000);
  }

  private persistUnflushedSession(): void {
    const manager = this.inner.sessionManager;
    const sessionFile = manager.getSessionFile();
    if (!sessionFile || existsSync(sessionFile)) return;

    const header = manager.getHeader();
    if (!header) return;

    const content = [header, ...manager.getEntries()]
      .map((entry) => JSON.stringify(entry))
      .join("\n") + "\n";
    writeFileSync(sessionFile, content, { encoding: "utf8", flag: "wx" });

    // Pi normally delays the first flush until an assistant message exists.
    // A leading shell command or a freshly started prompt has no assistant
    // message yet, so mark this SDK manager as flushed after writing its own
    // generated entries — later entries then append incrementally.
    applySessionManagerFlushedPatch(this.inner);
    cacheSessionPath(this.inner.sessionId, sessionFile);
  }

  onEvent(listener: EventListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i !== -1) this.listeners.splice(i, 1);
    };
  }

  /**
   * 注入 omp 的嵌入式宿主 UI 上下文（ask 等交互工具的 select/editor/
   * askDialog 回调），桥到本 wrapper 的 AskBridge。必须在 wrapper.start()
   * 之前、会话首个 prompt 之前调用。
   */
  attachToolUiContext(
    setToolUIContext: ((uiContext: ExtensionUIContext, hasUI: boolean) => void) | undefined,
  ): void {
    if (!setToolUIContext) return;
    setToolUIContext(this.askBridge.createUiContext(), true);
  }

  onAskEvent(listener: (event: AskBridgeEvent) => void): () => void {
    return this.askBridge.onEvent(listener);
  }

  pendingAskRequests(): AskUiRequest[] {
    return this.askBridge.pendingRequests();
  }

  resolveAskRequest(requestId: string, resolution: AskUiResolution): boolean {
    return this.askBridge.resolve(requestId, resolution);
  }

  onDestroy(cb: () => void): void {
    this.onDestroyCallback = cb;
  }

  async send(command: RuntimeCommand): Promise<unknown> {
    this.resetIdleTimer();
    const type = command.type;
    const standardResult = await dispatchStandardCommand(command, {
      inner: this.inner,
      runtime: this.runtime,
      isPromptRunning: () => this.promptRunning,
      setForceEmptySystemPrompt: (force) => this.setForceEmptySystemPrompt(force),
      applyForcedEmptySystemPrompt: () => this.applyForcedEmptySystemPrompt(),
    });
    if (standardResult !== STANDARD_COMMAND_NOT_HANDLED) return standardResult;

    switch (type) {
      case "prompt": {
        if (this.inner.isBashRunning) {
          throw new Error("Cannot send a prompt while a shell command is running");
        }
        // Fire and forget — events come via subscribe
        const promptImages = parseAgentImages(command.images, "prompt");
        const streamingBehavior = command.streamingBehavior;
        const operationId = createOperationId("prompt");
        this.operationLifecycle.begin("prompt", operationId);
        this.emit(createKernelEvent(
          "operation.started",
          this.getTaskId(),
          this.getRunId(),
          { operationKind: "prompt" },
          { kind: "runtime", adapter: "pi", nativeType: "prompt" },
          operationId,
        ));
        this.promptRunning = true;
        // Flush the session header + pending entries to disk before anyone
        // can observe the running state, so the sidebar picks the new
        // session up immediately instead of waiting for the first assistant
        // message (pi delays the initial flush until then).
        try {
          this.persistUnflushedSession();
          invalidateSessionListCache();
        } catch { /* persistence failure must not break the prompt */ }
        notifyRunningChange();
        this.inner.prompt(command.message, {
          ...(promptImages?.length ? { images: promptImages } : {}),
          ...(streamingBehavior ? { streamingBehavior } : {}),
          source: "rpc",
        }).then(() => {
          this.promptRunning = false;
          if (this.operationLifecycle.finish("prompt", operationId)) {
            this.emit(createKernelEvent(
              "operation.completed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "prompt" },
              { kind: "runtime", adapter: "pi", nativeType: "prompt_done" },
              operationId,
            ));
          }
          notifyRunningChange();
        }).catch((error) => {
          this.promptRunning = false;
          invalidateSessionListCache();
          if (this.operationLifecycle.finish("prompt", operationId)) {
            this.emit(createKernelEvent(
              "operation.failed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "prompt", errorMessage: error instanceof Error ? error.message : String(error) },
              { kind: "runtime", adapter: "pi", nativeType: "prompt_error" },
              operationId,
            ));
          }
          notifyRunningChange();
        });
        return null;
      }

      case "abort": {
        await this.withFinalRunningNotification(() => this.inner.abort());
        const activeOperationId = this.operationLifecycle.abort("prompt");
        if (activeOperationId) {
          this.emit(createKernelEvent(
            "operation.aborted",
            this.getTaskId(),
            this.getRunId(),
            { operationKind: "prompt" },
            { kind: "runtime", adapter: "pi", nativeType: "abort" },
            activeOperationId,
          ));
        }
        return null;
      }

      case "fork": {
        if (this.inner.isBashRunning) {
          throw new Error("Cannot fork while a shell command is running");
        }
        const entryId = command.entryId;

        // omp 的 AgentSession.branch(entryId) 取代了 pi 0.82.1 时代手动拼装的
        // createBranchedSession / newSession({parentSession})：它在 entryId 处
        // 创建新会话文件、把当前 session 切换过去，并返回 cancelled 状态（hook 可
        // 取消）。pi-web 的 fork 语义仍是"在用户消息处分叉到新文件"。
        if (!this.inner.sessionFile) {
          throw new Error("Persisted session is missing a session file");
        }

        const result = await this.inner.branch(entryId);
        if (result.cancelled) return { cancelled: true };

        // branch() 切换了 inner 指向的新会话文件。读新 session id 后立即销毁
        // wrapper，让下一次请求从原始会话文件重新加载一个干净的 AgentSession
        //（避免 fork 后的 inner 状态污染后续请求）。
        const newSessionId = this.inner.sessionManager.getSessionId();
        const newSessionFile = this.inner.sessionManager.getSessionFile();
        if (newSessionFile) cacheSessionPath(newSessionId, newSessionFile);
        invalidateSessionListCache();
        this.destroy();
        return { cancelled: false, newSessionId };
      }

      case "navigate_tree": {
        if (this.inner.isBashRunning) {
          throw new Error("Cannot navigate while a shell command is running");
        }
        const result = await this.inner.navigateTree(command.targetId, {});
        return { cancelled: result.cancelled };
      }

      case "compact": {
        const operationId = createOperationId("compact");
        this.operationLifecycle.begin("compact", operationId);
        this.emit(createKernelEvent(
          "operation.started",
          this.getTaskId(),
          this.getRunId(),
          { operationKind: "compact" },
          { kind: "runtime", adapter: "pi", nativeType: "compact" },
          operationId,
        ));
        try {
          const result = await this.withFinalRunningNotification(() =>
            this.inner.compact(command.customInstructions)
          );
          if (this.operationLifecycle.finish("compact", operationId)) {
            this.emit(createKernelEvent(
              "operation.completed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "compact", result: (result as Record<string, unknown>) ?? null },
              { kind: "runtime", adapter: "pi", nativeType: "compact_done" },
              operationId,
            ));
          }
          return result;
        } catch (error) {
          if (this.operationLifecycle.finish("compact", operationId)) {
            this.emit(createKernelEvent(
              "operation.failed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "compact", errorMessage: error instanceof Error ? error.message : String(error) },
              { kind: "runtime", adapter: "pi", nativeType: "compact_error" },
              operationId,
            ));
          }
          throw error;
        } finally {
          invalidateSessionListCache();
        }
      }

      case "abort_compaction": {
        this.inner.abortCompaction();
        const activeOperationId = this.operationLifecycle.abort("compact");
        if (activeOperationId) {
          this.emit(createKernelEvent(
            "operation.aborted",
            this.getTaskId(),
            this.getRunId(),
            { operationKind: "compact" },
            { kind: "runtime", adapter: "pi", nativeType: "abort_compaction" },
            activeOperationId,
          ));
        }
        return null;
      }

      case "bash": {
        if (this.promptRunning || this.inner.isStreaming || this.inner.isCompacting || this.inner.isBashRunning) {
          throw new Error("Cannot run a shell command while the session is busy");
        }
        const operationId = createOperationId("bash");
        this.operationLifecycle.begin("bash", operationId);
        this.emit(createKernelEvent(
          "operation.started",
          this.getTaskId(),
          this.getRunId(),
          { operationKind: "bash" },
          { kind: "runtime", adapter: "pi", nativeType: "bash" },
          operationId,
        ));
        const execution = this.inner.executeBash(
          command.command,
          undefined,
          { excludeFromContext: command.excludeFromContext },
        );
        notifyRunningChange();
        try {
          const result = await execution;
          this.persistUnflushedSession();
          if (this.operationLifecycle.finish("bash", operationId)) {
            this.emit(createKernelEvent(
              "operation.completed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "bash", result: (result as Record<string, unknown>) ?? null },
              { kind: "runtime", adapter: "pi", nativeType: "bash_done" },
              operationId,
            ));
          }
          return result;
        } catch (error) {
          if (this.operationLifecycle.finish("bash", operationId)) {
            this.emit(createKernelEvent(
              "operation.failed",
              this.getTaskId(),
              this.getRunId(),
              { operationKind: "bash", errorMessage: error instanceof Error ? error.message : String(error) },
              { kind: "runtime", adapter: "pi", nativeType: "bash_error" },
              operationId,
            ));
          }
          throw error;
        } finally {
          invalidateSessionListCache();
          notifyRunningChange();
        }
      }

      case "abort_bash": {
        this.inner.abortBash();
        const activeOperationId = this.operationLifecycle.abort("bash");
        if (activeOperationId) {
          this.emit(createKernelEvent(
            "operation.aborted",
            this.getTaskId(),
            this.getRunId(),
            { operationKind: "bash" },
            { kind: "runtime", adapter: "pi", nativeType: "abort_bash" },
            activeOperationId,
          ));
        }
        return null;
      }

      default:
        throw new Error(`Unsupported command: ${type}`);
    }
  }

  destroy(): void {
    if (!this._alive) return;
    this._alive = false;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.inner.isBashRunning) this.inner.abortBash();
    this.askBridge.cancelAll();
    this.unsubscribe?.();
    this.onDestroyCallback?.();
    notifyRunningChange();
  }

}

export function getRpcSession(sessionId: string): AgentSessionWrapper | undefined {
  return getRegisteredSession<AgentSessionWrapper>(sessionId);
}

export function getRunningRpcSessionIds(): string[] {
  return getRunningSessionIds();
}

export function subscribeRunningSessions(listener: (ids: string[]) => void): () => void {
  return subscribeToRunningSessions(listener);
}

export function notifyRunningChange(): void {
  notifyRunningSessionsChanged();
}

export function hasBusyRpcSessionForCwd(cwd: string): boolean {
  return hasBusySessionForCwd(cwd);
}

export function destroyRpcSessionsForCwd(cwd: string): number {
  return destroySessionsForCwd(cwd);
}

/**
 * Get or create an AgentSession for the given session.
 * For new sessions (sessionFile === ""), pi generates its own id.
 * Pass toolNames to pre-configure active tools (empty array = all tools disabled).
 */
export async function startRpcSession(
  sessionId: string,
  sessionFile: string,
  cwd: string,
  toolNames?: string[],
  options: { taskId?: RuntimeContext["taskId"] } = {},
): Promise<{ session: AgentSessionWrapper; realSessionId: string; runtimeContext: RuntimeContext }> {
  const registry = getSessionRegistry<AgentSessionWrapper>();
  const locks = getSessionStartLocks<AgentSessionWrapper>();
  const kernelServices = getKernelServices();

  const existing = registry.get(sessionId);
  if (existing?.isAlive()) {
    return { session: existing, realSessionId: sessionId, runtimeContext: existing.getRuntimeContext() };
  }

  const inflight = locks.get(sessionId);
  if (inflight) return inflight;

  const releaseStartingCwd = trackStartingSessionCwd(cwd);
  const starting = (async () => {
    let runtimeContext = sessionFile
      ? await kernelServices.piSessionReconciler.reconcileSession(sessionId)
      : null;

    const runtime = await createPiSession({
      cwd,
      sessionFile,
      toolNames,
    });

    if (toolNames && toolNames.length > 0) {
      runtime.session.setActiveToolsByName(toolNames);
    }

    const realSessionId = runtime.realSessionId;
    const realSessionFile = runtime.realSessionFile;
    if (realSessionFile) cacheSessionPath(realSessionId, realSessionFile);

    runtimeContext = runtimeContext ?? kernelServices.piSessionReconciler.ensureStartedPiSession({
      sessionId: realSessionId,
      cwd,
      taskId: options.taskId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const wrapper = new AgentSessionWrapper(runtime.session, runtimeContext);
    if (runtime.forceEmptySystemPrompt) wrapper.setForceEmptySystemPrompt(true);
    wrapper.attachToolUiContext(runtime.setToolUIContext);
    wrapper.start();

    wrapper.onDestroy(() => {
      registry.delete(realSessionId);
    });
    registry.set(realSessionId, wrapper);

    return { session: wrapper, realSessionId, runtimeContext };
  })().finally(() => {
    releaseStartingCwd();
    locks.delete(sessionId);
  });

  locks.set(sessionId, starting);
  return starting;
}
