import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";

/**
 * models-config-store behavior is exercised in an isolated bun subprocess:
 * omp's getAgentDir() snapshots PI_CODING_AGENT_DIR at import time, so the
 * temp agent dir must exist before the SDK loads. The fixture prints one JSON
 * line per step; any ok:false (or a crash) fails this test with the payload.
 */
function runIsolated() {
  const agentDir = mkdtempSync(join(tmpdir(), "omp-web-store-test-"));
  try {
    const result = spawnSync(
      process.execPath,
      ["lib/models-config-store.isolated.mjs"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PI_CODING_AGENT_DIR: agentDir,
          PI_WEB_DATA_DIR: join(agentDir, "pi-web-data"),
          OMP_NO_LOGO: "1",
        },
        encoding: "utf8",
        timeout: 120_000,
      },
    );
    return { result, agentDir };
  } finally {
    // Keep cleanup best-effort; failures keep the dir for inspection.
  }
}

test("models-config-store wholesale document + settings round-trip (isolated)", { timeout: 180_000 }, () => {
  const { result, agentDir } = runIsolated();
  const output = (result.stdout ?? "") + (result.stderr ?? "");
  try {
    assert.equal(result.status, 0, `isolated runner failed:\n${output}`);
    const steps = result.stdout
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line));
    const failures = steps.filter((step) => step.ok === false);
    assert.deepEqual(failures, [], "isolated steps reported failures");
    const names = steps.filter((step) => step.step).map((step) => step.step);
    for (const required of [
      "wholesale-save-mirror",
      "missing-key-rejected",
      "remove-key-blocked",
      "document-replacement-and-rotation",
      "validation-error",
      "untouched-inline-key-preserved",
      "concurrent-saves-serialize",
      "merge-added-models",
      "partial-cost-completed",
      "settings-round-trip",
    ]) {
      assert.ok(names.includes(required), `step missing: ${required}`);
    }
  } finally {
    rmSync(agentDir, { recursive: true, force: true });
  }
});
