# PROVENANCE

- 上游包：`pi-subagents`（npm），版本 `0.37.2`，许可证 MIT（见 `package.json`）。
- 本目录是上游 0.37.2 经 pi-web 补丁后的运行状态原样内嵌（2026-08-01 自 `node_modules` 复制，仅排除包内层 `node_modules`），自此与 npm 上游切断，由本仓库自行维护。
- 原补丁（`patches/pi-subagents+0.37.2.patch`，已随内嵌删除）做了四件事：
  1. 删除 `package.json` 里的 `pi.skills` / `pi.prompts` 清单引用。
  2. 删除 `src/extension/index.ts` 中的 `registerSlashCommands(pi, state);`。
  3. 删除 `src/watchdog/register-main.ts` 中的 `subagents-watchdog` 命令注册块。
  4. 删除 `agents/` 下 9 个内置 agent 文件（advisor、context-builder、delegate、oracle、planner、researcher、reviewer、scout、worker），`agents/` 保留为空目录。
- 2026-08-01 死代码精简（pi-web 维护方删除，非上游行为）：
  - 删除文件：`src/tui/render-helpers.ts`、`src/api/capability-ceiling.ts`、`src/api/preflight.ts`、`install.mjs`；`package.json` 的 exports 同步只删 `"./capability-ceiling"`、`"./preflight"` 两个子路径（原分别指向两个已删 API 文件）。
  - 依据：全仓静态零 import、零字符串路径引用（现役代码引用的是 `src/runs/shared/capability-ceiling.ts`，与已删的 `src/api/` 同名文件无关；`selector.ts` 的 `fuzzyFilter` 导自 `@earendil-works/pi-tui`，与已删 `render-helpers.ts` 的同名导出无关）；并逐一排查动态加载（子进程按路径加载扩展、运行时按目录读 prompts/、readFile 提供 bundle）确认无消费者。删除后 `npm run check`（303 测试）、`scripts/smoke-api.mjs`（15 项）、`scripts/verify-bundled-extensions.mjs`（7 项）全绿。
  - 已知残留（不在该次白名单内，留待后续裁决）：`package.json` 的 `"bin"` 字段仍指向已删的 `install.mjs`（仅影响 npm 安装场景，本仓库按目录加载，无运行时影响）；`README.md`/`CHANGELOG.md`/技能参考文档仍提及两个公开 API 子路径（保留为上游档案）。
