"use client";

import { useCallback, useMemo, useState, type RefObject } from "react";
import { sendAgentCommand } from "@/lib/agent-client";
import { requestJson } from "@/lib/api-client";
import {
  findActiveSlot,
  getEffectiveSlots,
  type UserToolSlot,
} from "@/lib/tool-presets";

export type ThinkingLevelOption =
  | "auto"
  | "off"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max";

export type SelectedModel = { provider: string; modelId: string };
export type ModelEntry = { id: string; name: string; provider: string };

export interface ModelsResponse {
  models: Record<string, string>;
  modelList?: ModelEntry[];
  defaultModel?: SelectedModel | null;
  thinkingLevels?: Record<string, string[]>;
  thinkingLevelMaps?: Record<string, Record<string, string | null>>;
  modelError?: string | null;
  modelWarning?: string | null;
}

export function pickNewSessionDefaultModel(
  response: ModelsResponse,
): SelectedModel | null {
  const modelList = response.modelList ?? [];
  const match = response.defaultModel
    ? modelList.find((model) => (
        model.id === response.defaultModel?.modelId
        && model.provider === response.defaultModel?.provider
      ))
    : undefined;
  const displayModel = match ?? modelList[0];
  return displayModel
    ? { provider: displayModel.provider, modelId: displayModel.id }
    : null;
}

export function resolveDisplayModel(options: {
  isNew: boolean;
  newSessionModel: SelectedModel | null;
  newSessionDefaultModel: SelectedModel | null;
  currentModelOverride: SelectedModel | null;
  currentSessionModel: SelectedModel | null;
  pendingModel: SelectedModel | null;
}): {
  currentModel: SelectedModel | null;
  displayModel: SelectedModel | null;
} {
  const currentModel = options.currentModelOverride
    ?? options.currentSessionModel
    ?? options.pendingModel
    ?? null;
  return {
    currentModel,
    displayModel: options.isNew
      ? options.newSessionModel ?? options.newSessionDefaultModel
      : currentModel,
  };
}

interface UseAgentConfigurationOptions {
  isNew: boolean;
  modelCwd: string;
  currentSessionModel: SelectedModel | null;
  sessionIdRef: RefObject<string | null>;
  ensuringNewSessionRef: RefObject<Promise<string | null> | null>;
  /** All user-defined tool slots loaded from /api/settings. */
  userToolSlots: UserToolSlot[];
  /** Id of the slot whose toolNames should seed new sessions. */
  defaultToolSlotId: string | null;
}

export function useAgentConfiguration({
  isNew,
  modelCwd,
  currentSessionModel,
  sessionIdRef,
  ensuringNewSessionRef,
  userToolSlots,
  defaultToolSlotId,
}: UseAgentConfigurationOptions) {
  const [modelNames, setModelNames] = useState<Record<string, string>>({});
  const [modelList, setModelList] = useState<ModelEntry[]>([]);
  const [modelError, setModelError] = useState<string | null>(null);
  const [modelWarning, setModelWarning] = useState<string | null>(null);
  const [modelThinkingLevels, setModelThinkingLevels] = useState<Record<string, string[]>>({});
  const [modelThinkingLevelMaps, setModelThinkingLevelMaps] = useState<
    Record<string, Record<string, string | null>>
  >({});
  const [newSessionModel, setNewSessionModel] = useState<SelectedModel | null>(null);
  const [newSessionDefaultModel, setNewSessionDefaultModel] = useState<SelectedModel | null>(null);
  const [toolSelection, setToolSelection] = useState<string[]>(() => {
    const slot = userToolSlots.find((s) => s.id === defaultToolSlotId);
    return slot ? [...slot.toolNames] : [];
  });
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevelOption>("auto");
  const [currentModelOverride, setCurrentModelOverride] = useState<SelectedModel | null>(null);
  const [pendingModel, setPendingModel] = useState<SelectedModel | null>(null);

  const { currentModel, displayModel } = resolveDisplayModel({
    isNew,
    newSessionModel,
    newSessionDefaultModel,
    currentModelOverride,
    currentSessionModel,
    pendingModel,
  });

  const loadTools = useCallback(async (sid: string) => {
    try {
      const tools = await sendAgentCommand(
        sid,
        { type: "get_tools" },
      ) as unknown as Array<{ name: string; description: string; active: boolean }>;
      if (Array.isArray(tools)) {
        const active = tools.filter((t) => t.active).map((t) => t.name);
        setToolSelection(active);
      }
    } catch (error) {
      console.error("Failed to load tools:", error);
    }
  }, []);

  const loadModels = useCallback(async (signal?: AbortSignal) => {
    const modelsUrl = modelCwd
      ? `/api/models?cwd=${encodeURIComponent(modelCwd)}`
      : "/api/models";
    const response = await requestJson<ModelsResponse>(
      modelsUrl,
      signal ? { signal } : undefined,
    );
    setModelNames(response.models);
    setModelError(response.modelError ?? null);
    setModelWarning(response.modelWarning ?? null);
    setModelThinkingLevels(response.thinkingLevels ?? {});
    setModelThinkingLevelMaps(response.thinkingLevelMaps ?? {});
    setModelList(response.modelList ?? []);
    if (isNew) {
      setNewSessionDefaultModel(pickNewSessionDefaultModel(response));
    }
  }, [isNew, modelCwd]);

  const handleModelChange = useCallback(async (provider: string, modelId: string) => {
    if (isNew) {
      const selectedModel = { provider, modelId };
      setNewSessionModel(selectedModel);
      setPendingModel(selectedModel);
      const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
      if (!sid) return;
      try {
        await sendAgentCommand(sid, { type: "set_model", provider, modelId });
      } catch (error) {
        console.error("Failed to set model:", error);
      }
      return;
    }
    const sid = sessionIdRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, { type: "set_model", provider, modelId });
      setCurrentModelOverride({ provider, modelId });
    } catch (error) {
      console.error("Failed to set model:", error);
    }
  }, [ensuringNewSessionRef, isNew, sessionIdRef]);

  const handleThinkingLevelChange = useCallback(async (level: ThinkingLevelOption) => {
    setThinkingLevel(level);
    if (level === "auto") return;
    const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, { type: "set_thinking_level", level });
    } catch (error) {
      console.error("Failed to set thinking level:", error);
    }
  }, [ensuringNewSessionRef, sessionIdRef]);

  /** Send the given names to omp via `set_tools` and update local state. */
  const handleToolSelectionChange = useCallback(async (names: string[]) => {
    setToolSelection(names);
    const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, { type: "set_tools", toolNames: names });
    } catch (error) {
      console.error("Failed to set tools:", error);
    }
  }, [ensuringNewSessionRef, sessionIdRef]);

  /** Convenience: apply a saved user slot to the live session. */
  const handleApplySlot = useCallback(async (slot: UserToolSlot) => {
    await handleToolSelectionChange([...slot.toolNames]);
  }, [handleToolSelectionChange]);

  const syncThinkingLevel = useCallback((level?: string | null) => {
    if (level !== undefined) {
      setThinkingLevel((level as ThinkingLevelOption | null) ?? "auto");
    }
  }, []);

  const resetCurrentModelOverride = useCallback(() => {
    setCurrentModelOverride(null);
  }, []);

  const rememberPendingModel = useCallback((model: SelectedModel | null) => {
    setPendingModel(model);
  }, []);

  const effectiveSlots = useMemo(() => getEffectiveSlots(userToolSlots), [userToolSlots]);
  const activeSlot = useMemo(
    () => findActiveSlot(toolSelection, effectiveSlots),
    [toolSelection, effectiveSlots],
  );

  return {
    modelNames,
    modelList,
    modelError,
    modelWarning,
    modelThinkingLevels,
    modelThinkingLevelMaps,
    newSessionModel,
    newSessionDefaultModel,
    toolSelection,
    activeSlot,
    userToolSlots,
    effectiveSlots,
    defaultToolSlotId,
    thinkingLevel,
    currentModel,
    displayModel,
    loadTools,
    loadModels,
    handleModelChange,
    handleThinkingLevelChange,
    handleToolSelectionChange,
    handleApplySlot,
    syncThinkingLevel,
    resetCurrentModelOverride,
    rememberPendingModel,
  };
}
