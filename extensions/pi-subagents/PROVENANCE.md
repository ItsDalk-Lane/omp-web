# PROVENANCE

- 上游包：`pi-subagents`（npm），版本 `0.37.2`，许可证 MIT（见 `package.json`）。
- 本目录是上游 0.37.2 经 pi-web 补丁后的运行状态原样内嵌（2026-08-01 自 `node_modules` 复制，仅排除包内层 `node_modules`），自此与 npm 上游切断，由本仓库自行维护。
- 原补丁（`patches/pi-subagents+0.37.2.patch`，已随内嵌删除）做了四件事：
  1. 删除 `package.json` 里的 `pi.skills` / `pi.prompts` 清单引用。
  2. 删除 `src/extension/index.ts` 中的 `registerSlashCommands(pi, state);`。
  3. 删除 `src/watchdog/register-main.ts` 中的 `subagents-watchdog` 命令注册块。
  4. 删除 `agents/` 下 9 个内置 agent 文件（advisor、context-builder、delegate、oracle、planner、researcher、reviewer、scout、worker），`agents/` 保留为空目录。
