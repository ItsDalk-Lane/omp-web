// 内嵌扩展验收：正向（mcpStatus 快照 + subagents 200 + 无 not found 警告）、
// 反向（临时改名 extensions/pi-mcp-adapter 必须报警且 mcpStatus 始终缺失）、恢复。
// 隔离方式仿 scripts/smoke-api.mjs：独立数据/Agent 目录 + 独立端口起服。
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const mcpAdapterDir = join(projectRoot, "extensions", "pi-mcp-adapter");
const mcpAdapterHiddenDir = `${mcpAdapterDir}.__verify_disabled__`;

const delay = (milliseconds) => new Promise((resolveDelay) => {
  setTimeout(resolveDelay, milliseconds);
});

let passed = 0;
async function check(name, operation) {
  await operation();
  passed += 1;
  console.log(`PASS ${name}`);
}

async function startIsolatedServer(port) {
  const root = await mkdtemp(join(tmpdir(), "pi-web-ext-verify-"));
  const dataDir = join(root, "data");
  const agentDir = join(root, "agent");
  const workspaceDir = join(root, "workspace");
  await Promise.all([
    mkdir(dataDir, { recursive: true }),
    mkdir(agentDir, { recursive: true }),
    mkdir(workspaceDir, { recursive: true }),
  ]);

  const server = spawn(process.execPath, [join(projectRoot, "server/launcher.cjs")], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PI_CODING_AGENT_DIR: agentDir,
      PI_WEB_DATA_DIR: dataDir,
      PI_WEB_HOSTNAME: "127.0.0.1",
      PI_WEB_PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let serverOutput = "";
  server.stdout.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (server.exitCode !== null) {
      throw new Error(`Server exited before becoming ready:\n${serverOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/home`);
      if (response.status === 200) break;
    } catch {
      // 服务尚未开始监听，继续等下一轮。
    }
    await delay(100);
    if (attempt === 119) throw new Error(`Server did not become ready:\n${serverOutput}`);
  }

  async function stop() {
    if (server.exitCode === null) {
      const exited = once(server, "exit");
      server.kill("SIGTERM");
      const stopped = await Promise.race([
        exited.then(() => true),
        delay(5_000).then(() => false),
      ]);
      if (!stopped && server.exitCode === null) {
        server.kill("SIGKILL");
        await once(server, "exit");
      }
    }
    await rm(root, { recursive: true, force: true });
  }

  return { baseUrl, workspaceDir, stop, getOutput: () => serverOutput };
}

async function createSession(baseUrl, workspaceDir) {
  const response = await fetch(`${baseUrl}/api/agent/new`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cwd: workspaceDir, toolNames: [], type: "ensure_session" }),
  });
  const body = await response.json();
  assert.equal(response.status, 200, `POST /api/agent/new: ${JSON.stringify(body)}`);
  assert.equal(body.success, true);
  assert.equal(typeof body.sessionId, "string");
  return body.sessionId;
}

// 轮询至 mcpStatus 出现非 null 快照；返回最终值（超时为 null）。
async function pollMcpStatus(baseUrl, sessionId, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const response = await fetch(`${baseUrl}/api/agent/${encodeURIComponent(sessionId)}`);
    const body = await response.json();
    if (body.running && body.state && body.state.mcpStatus != null) {
      return body.state.mcpStatus;
    }
    await delay(500);
  }
  return null;
}

try {
  // ---- 正向：适配器加载发快照，subagents 接口 200，日志无 not found ----
  const positive = await startIsolatedServer(30151);
  try {
    const sessionId = await createSession(positive.baseUrl, positive.workspaceDir);

    await check("mcpStatus snapshot appears within 15s (adapter loaded)", async () => {
      const snapshot = await pollMcpStatus(positive.baseUrl, sessionId, 15_000);
      assert.ok(snapshot, "mcpStatus stayed null for 15s; adapter did not publish a snapshot");
      assert.equal(typeof snapshot.version, "number");
      assert.ok(Array.isArray(snapshot.servers));
      console.log(`  mcpStatus: version=${snapshot.version} servers=${snapshot.servers.length}`);
    });

    await check("GET /api/subagents/agents returns 200", async () => {
      const cwdQuery = encodeURIComponent(positive.workspaceDir);
      const response = await fetch(`${positive.baseUrl}/api/subagents/agents?cwd=${cwdQuery}`);
      const body = await response.json();
      assert.equal(response.status, 200, `/api/subagents/agents: ${JSON.stringify(body)}`);
      assert.ok(Array.isArray(body.agents));
      assert.ok(Array.isArray(body.diagnostics));
    });

    await check("server log has no bundled not-found warning", async () => {
      assert.doesNotMatch(positive.getOutput(), /bundled .* not found/);
    });
  } finally {
    await positive.stop();
  }

  // ---- 反向：改名 extensions/pi-mcp-adapter，坏了必须响；期间不做其它事 ----
  await rename(mcpAdapterDir, mcpAdapterHiddenDir);
  let negativeOutput = "";
  try {
    const negative = await startIsolatedServer(30152);
    try {
      const sessionId = await createSession(negative.baseUrl, negative.workspaceDir);
      const snapshot = await pollMcpStatus(negative.baseUrl, sessionId, 15_000);
      negativeOutput = negative.getOutput();

      await check("renamed adapter dir triggers not-found warning", async () => {
        assert.match(negativeOutput, /bundled pi-mcp-adapter not found/);
        const warningLine = negativeOutput.split("\n").find((line) => /bundled pi-mcp-adapter not found/.test(line));
        console.log(`  warning: ${warningLine}`);
      });

      await check("mcpStatus stays missing while adapter dir is renamed", async () => {
        assert.equal(snapshot, null, "mcpStatus unexpectedly appeared without the adapter");
      });
    } finally {
      await negative.stop();
    }
  } finally {
    await rename(mcpAdapterHiddenDir, mcpAdapterDir);
  }

  // ---- 恢复：还原后正向断言再次成立 ----
  const recovered = await startIsolatedServer(30153);
  try {
    const sessionId = await createSession(recovered.baseUrl, recovered.workspaceDir);
    await check("mcpStatus recovers after restoring the adapter dir", async () => {
      const snapshot = await pollMcpStatus(recovered.baseUrl, sessionId, 15_000);
      assert.ok(snapshot, "mcpStatus did not recover after restoring extensions/pi-mcp-adapter");
      console.log(`  mcpStatus: version=${snapshot.version} servers=${snapshot.servers.length}`);
    });
    await check("recovered server log has no bundled not-found warning", async () => {
      assert.doesNotMatch(recovered.getOutput(), /bundled .* not found/);
    });
  } finally {
    await recovered.stop();
  }

  console.log(`VERIFY PASS ${passed} checks (positive + negative + recovery)`);
} catch (error) {
  console.error(`VERIFY FAIL after ${passed} checks`);
  console.error(error);
  process.exitCode = 1;
}
