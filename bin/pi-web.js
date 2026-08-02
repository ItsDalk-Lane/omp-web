#!/usr/bin/env node
"use strict";

// 注意：本入口仍是 Node 脚本（shebang 与 npx 兼容）。它只负责解析参数、
// 探测 bun，然后用 bun 启动服务端——omp 必须在 bun 下运行。
const { resolveBun } = require("./runtime");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const { parseLaunchOptions } = require("./pi-web-options");

const pkgDir = path.join(__dirname, "..");
const buildIndex = path.join(pkgDir, "web", "dist", "index.html");
const serverLauncher = path.join(pkgDir, "server", "launcher.cjs");

const { port, hostname, openBrowser } = parseLaunchOptions();
const loopbackHostnames = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

if (!fs.existsSync(buildIndex)) {
  console.error("Build artifacts not found. Please report this issue.");
  process.exit(1);
}

if (!loopbackHostnames.has(hostname)) {
  console.warn(
    `Warning: pi-web is listening on ${hostname} without authentication. Only use this on a trusted network.`,
  );
}

// omp 的 pi-natives 依赖 Bun 专属 API，服务端必须在 bun 下运行。
const { path: bunPath } = resolveBun();
const child = spawn(bunPath, [serverLauncher], {
  cwd: pkgDir,
  stdio: ["inherit", "pipe", "inherit"],
  env: {
    ...process.env,
    PI_WEB_HOSTNAME: hostname,
    PI_WEB_PORT: port,
    PI_WEB_NO_OPEN: "1",
  },
});

let browserOpened = false;
const url = `http://${hostname}:${port}`;

child.stdout.on("data", (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);
  if (openBrowser && !browserOpened && text.includes("Ready")) {
    browserOpened = true;
    const isWindows = process.platform === "win32";
    const isMac = process.platform === "darwin";
    const openCmd = isWindows ? "start" : isMac ? "open" : "xdg-open";
    const opener = spawn(openCmd, [url], {
      shell: isWindows,
      stdio: "ignore",
      detached: true,
    });

    opener.on("error", (error) => {
      console.warn(`Could not open browser automatically: ${error.message}`);
    });

    opener.unref();
  }
});

child.on("exit", (code) => process.exit(code ?? 0));
