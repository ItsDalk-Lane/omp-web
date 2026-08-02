"use strict";

// omp (oh-my-pi) 以 TypeScript 源码为入口，且其原生依赖 @oh-my-pi/pi-natives
// 使用了 Bun 专属的 import.meta.dir。Node（任何 --experimental-strip-types /
// --experimental-transform-types flag）都无法加载，因此服务端必须用 bun 运行。
// 这里集中处理 bun 的发现、版本校验和错误提示，供 bin/pi-web.js、
// scripts/dev.mjs、electron/main.js 共用。

const { spawnSync } = require("child_process");

// omp 17.2.4 的 package.json engines 要求 bun >=1.3.14（pi-natives 的原生
// 加载器用到该版本引入的 import.meta.dir 语义）。低于此版本加载 pi-natives
// 会失败。与 ci.yml 的 setup-bun 版本保持一致。
const MIN_BUN_VERSION = "1.3.14";

function parseBunVersion(stdout) {
  // `bun --version` 输出形如 "1.3.9"（无 v 前缀）。
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(stdout || "").trim());
  if (!match) return null;
  return match.slice(1).map(Number);
}

function compareVersion(current, minimum) {
  for (let index = 0; index < minimum.length; index += 1) {
    if (current[index] > minimum[index]) return 1;
    if (current[index] < minimum[index]) return -1;
  }
  return 0;
}

/**
 * 探测可用的 bun 可执行文件路径。
 *
 * 优先级：
 * 1. PI_WEB_BUN_BIN 环境变量（显式覆盖，开发/打包自定义路径用）；
 * 2. PATH 中的 `bun`。
 *
 * 返回 { path, version } 或抛出带可读提示的 Error。
 */
function resolveBun() {
  const explicit = process.env.PI_WEB_BUN_BIN;
  const candidates = explicit ? [explicit] : ["bun"];

  for (const candidate of candidates) {
    const result = spawnSync(candidate, ["--version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (result.status !== 0 || result.error) continue;

    const version = parseBunVersion(result.stdout);
    if (!version) continue;

    const minimum = parseBunVersion(MIN_BUN_VERSION);
    if (minimum && compareVersion(version, minimum) < 0) {
      throw new Error(getBunTooOldMessage(result.stdout.trim()));
    }

    // 返回原始候选字符串而非 spawn 解析后的绝对路径：spawn 自己会再走 PATH 解析，
    // 避免在含空格的路径上引入额外的引号转义问题。
    return { path: candidate, version: result.stdout.trim() };
  }

  throw new Error(getBunMissingMessage());
}

function getBunMissingMessage() {
  return [
    "Pi Web 的服务端基于 oh-my-pi，需要 bun 运行时（其原生依赖 @oh-my-pi/pi-natives 使用了 Bun 专属 API，Node 无法加载）。",
    "未在 PATH 中找到 bun。",
    explicitHint(),
    "安装 bun：https://bun.sh/docs/install",
  ].join("\n");
}

function getBunTooOldMessage(version) {
  return [
    `Pi Web 的服务端需要 bun ${MIN_BUN_VERSION} 或更新版本。`,
    `当前 bun 版本：${version}。`,
    "升级 bun：https://bun.sh/docs/install",
  ].join("\n");
}

function explicitHint() {
  return process.env.PI_WEB_BUN_BIN
    ? `已通过 PI_WEB_BUN_BIN 指定 "${process.env.PI_WEB_BUN_BIN}"，但该路径无效或不可执行。`
    : '也可通过环境变量 PI_WEB_BUN_BIN 指定 bun 的绝对路径。';
}

module.exports = {
  MIN_BUN_VERSION,
  resolveBun,
  getBunMissingMessage,
  getBunTooOldMessage,
};
