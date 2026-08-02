import type { AgentMessage } from "../../types";
import type { RunId, TaskId } from "../../kernel";
import { createKernelEvent } from "../../kernel";
import { normalizePiMessage } from "./pi-message-adapter";

export interface PiRuntimeEvent {
  type: string;
  [key: string]: unknown;
}

export interface PiEventContext {
  taskId: TaskId;
  runId: RunId;
  operationId?: string;
}

const COMPACTION_START_TYPES = new Set(["auto_compaction_start", "compaction_start"]);
const COMPACTION_END_TYPES = new Set(["auto_compaction_end", "compaction_end"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePiEventType(type: string): string {
  if (COMPACTION_START_TYPES.has(type)) return "compaction_start";
  if (COMPACTION_END_TYPES.has(type)) return "compaction_end";
  return type;
}

export function toKernelEventFromPiEvent(event: PiRuntimeEvent, context: PiEventContext) {
  const nativeType = normalizePiEventType(event.type);
  const source = { kind: "runtime" as const, adapter: "pi" as const, nativeType };
  switch (nativeType) {
    case "agent_start":
    case "agent_end":
      return null;
    // omp 新增的"一轮对话"边界事件（pi 旧 SDK 没有）。pi-web 已有
    // message_start/end 处理消息级粒度，turn 级边界对前端非必需，忽略。
    case "turn_start":
    case "turn_end":
      return null;
    case "message_start":
      return createKernelEvent("message.started", context.taskId, context.runId, { message: isRecord(event.message) ? normalizePiMessage(event.message as unknown as AgentMessage) as Partial<AgentMessage> : {} }, source, context.operationId);
    case "message_update":
      return createKernelEvent("message.updated", context.taskId, context.runId, { message: isRecord(event.message) ? normalizePiMessage(event.message as unknown as AgentMessage) as Partial<AgentMessage> : {} }, source, context.operationId);
    case "message_end":
      if (!isRecord(event.message)) return null;
      return createKernelEvent("message.completed", context.taskId, context.runId, { message: normalizePiMessage(event.message as unknown as AgentMessage) }, source, context.operationId);
    case "tool_execution_start":
      return createKernelEvent("capability.execution.started", context.taskId, context.runId, {
        executionId: typeof event.toolCallId === "string" ? event.toolCallId : "",
        capabilityName: typeof event.toolName === "string" ? event.toolName : "",
      }, source, context.operationId);
    case "tool_execution_end":
      return createKernelEvent("capability.execution.completed", context.taskId, context.runId, {
        executionId: typeof event.toolCallId === "string" ? event.toolCallId : "",
      }, source, context.operationId);
    case "queue_update":
      return createKernelEvent("queue.updated", context.taskId, context.runId, {
        steering: Array.isArray(event.steering) ? event.steering as string[] : [],
        followUp: Array.isArray(event.followUp) ? event.followUp as string[] : [],
      }, source, context.operationId);
    case "auto_retry_start":
      return createKernelEvent("retry.started", context.taskId, context.runId, {
        attempt: typeof event.attempt === "number" ? event.attempt : undefined,
        maxAttempts: typeof event.maxAttempts === "number" ? event.maxAttempts : undefined,
        errorMessage: typeof event.errorMessage === "string" ? event.errorMessage : undefined,
      }, source, context.operationId);
    case "auto_retry_end":
      return createKernelEvent("retry.completed", context.taskId, context.runId, {}, source, context.operationId);
    case "compaction_start":
      return createKernelEvent("compaction.started", context.taskId, context.runId, {}, source, context.operationId);
    case "compaction_end":
      return createKernelEvent("compaction.completed", context.taskId, context.runId, {
        aborted: event.aborted === true,
        reason: typeof event.reason === "string" ? event.reason : undefined,
        result: isRecord(event.result) ? event.result : null,
        errorMessage: typeof event.errorMessage === "string" ? event.errorMessage : undefined,
      }, source, context.operationId);
    // omp 新增的运行时信号（pi 旧 SDK 没有）。这些事件暂无对应的 kernel 事件
    // 类型，统一映射成 native.diagnostic，但带上可读 message（而非泛泛的
    // "Unmapped native event"），便于前端诊断面板区分。native.diagnostic 的
    // payload 只有 nativeType + message 两个字段，额外上下文合并进 message。
    // 后续如需在 UI 里展示 mode/goal/notice，可在此处升级为专用 kernel 事件。
    case "ttsr_triggered": {
      const ruleCount = Array.isArray(event.rules) ? event.rules.length : 0;
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: `TTSR rule triggered (${ruleCount} rule${ruleCount === 1 ? "" : "s"})`,
      }, source, context.operationId);
    }
    case "notice": {
      const level = typeof event.level === "string" ? event.level : "info";
      const text = typeof event.message === "string" ? event.message : "Agent notice";
      const from = typeof event.source === "string" ? ` [${event.source}]` : "";
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: `${level}: ${text}${from}`,
      }, source, context.operationId);
    }
    case "goal_updated":
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: "Agent goal updated",
      }, source, context.operationId);
    case "todo_reminder":
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: "Todo reminder",
      }, source, context.operationId);
    case "todo_auto_clear":
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: "Todos auto-cleared",
      }, source, context.operationId);
    case "irc_message":
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: "IRC message",
      }, source, context.operationId);
    default:
      return createKernelEvent("native.diagnostic", context.taskId, context.runId, {
        nativeType,
        message: "Unmapped native event",
      }, source, context.operationId);
  }
}
