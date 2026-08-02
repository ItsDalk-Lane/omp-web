import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { tsconfigPaths: true });
const { toKernelEventFromPiEvent } = await jiti.import("../pi-event-adapter.ts");
const { getPiTaskId, getPiRunId } = await jiti.import("../pi-task-projector.ts");

const taskId = getPiTaskId("session-1");
const runId = getPiRunId("session-1");

test("maps legacy compaction start to kernel compaction.started", () => {
  const event = toKernelEventFromPiEvent({ type: "auto_compaction_start" }, { taskId, runId });
  assert.equal(event.type, "compaction.started");
  assert.equal(event.source.nativeType, "compaction_start");
});

test("maps modern compaction end to kernel compaction.completed", () => {
  const event = toKernelEventFromPiEvent({ type: "compaction_end", aborted: false, reason: "auto" }, { taskId, runId });
  assert.equal(event.type, "compaction.completed");
  assert.equal(event.payload.reason, "auto");
});

test("maps unknown events to native diagnostic", () => {
  const event = toKernelEventFromPiEvent({ type: "something_new" }, { taskId, runId });
  assert.equal(event.type, "native.diagnostic");
  assert.equal(event.payload.nativeType, "something_new");
});

test("maps omp notice event with readable message", () => {
  const event = toKernelEventFromPiEvent(
    { type: "notice", level: "warning", message: "Rate limit approaching", source: "provider" },
    { taskId, runId },
  );
  assert.equal(event.type, "native.diagnostic");
  assert.equal(event.payload.nativeType, "notice");
  assert.equal(event.payload.message, "Rate limit approaching");
  assert.equal(event.payload.level, "warning");
  assert.equal(event.payload.noticeSource, "provider");
});

test("maps omp ttsr_triggered event", () => {
  const event = toKernelEventFromPiEvent(
    { type: "ttsr_triggered", rules: [{ name: "no-secrets" }] },
    { taskId, runId },
  );
  assert.equal(event.type, "native.diagnostic");
  assert.equal(event.payload.nativeType, "ttsr_triggered");
  assert.equal(event.payload.message, "TTSR rule triggered");
  assert.equal(event.payload.rules.length, 1);
});

test("maps omp goal_updated event", () => {
  const event = toKernelEventFromPiEvent(
    { type: "goal_updated", goal: { title: "Refactor adapters" } },
    { taskId, runId },
  );
  assert.equal(event.type, "native.diagnostic");
  assert.equal(event.payload.nativeType, "goal_updated");
  assert.equal(event.payload.message, "Agent goal updated");
  assert.deepEqual(event.payload.goal, { title: "Refactor adapters" });
});
