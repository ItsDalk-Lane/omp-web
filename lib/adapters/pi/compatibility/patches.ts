import type { AgentSessionLike } from "../../../pi-types";
import { probePiCapabilities } from "./capability-probe.ts";

export function applyEmptySystemPromptPatch(session: AgentSessionLike, enabled: boolean): void {
  if (!enabled) return;
  const capabilities = probePiCapabilities(session);
  if (capabilities.supportsMutableSystemPromptState && session.agent.state) {
    // omp 的 AgentState.systemPrompt 是 string[]（pi 0.82.1 是 string）。
    // 清空系统提示 = 空数组。
    session.agent.state.systemPrompt = [];
  }
}

export function applySessionManagerFlushedPatch(session: AgentSessionLike): boolean {
  const capabilities = probePiCapabilities(session);
  if (!capabilities.supportsSessionManagerFlushedPatch) return false;
  (session.sessionManager as unknown as { flushed: boolean }).flushed = true;
  return true;
}

export function applyThinkingLevelPatch(session: AgentSessionLike, requestedLevel: string): void {
  if (requestedLevel !== "xhigh") return;
  const capabilities = probePiCapabilities(session);
  if (capabilities.supportsDeepseekThinkingCompat && session.agent.state) {
    session.agent.state.thinkingLevel = "xhigh";
  }
}
