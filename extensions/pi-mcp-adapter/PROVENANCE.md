# PROVENANCE

- 上游包：`pi-mcp-adapter`（npm），版本 `2.13.0`，许可证 MIT（见 `LICENSE`）。
- 本目录是上游 2.13.0 经 pi-web 补丁后的运行状态原样内嵌（2026-08-01 自 `node_modules` 复制，仅排除包内层 `node_modules`），自此与 npm 上游切断，由本仓库自行维护。
- 原补丁（`patches/pi-mcp-adapter+2.13.0.patch`，已随内嵌删除）做了三件事：
  1. 删除 `/mcp`、`/mcp-auth` 斜杠命令及其 TUI 面板（`mcp-panel.ts`、`mcp-setup-panel.ts`、`panel-keys.ts` 整文件移除），运维操作改由 pi-web 的 MCP 设置页驱动。
  2. 新增 event-bus 控制通道（`pi-mcp-adapter/control-request|result|notice|ready/v1`），按 requestId 关联应答 reconnect/OAuth/logout 操作。
  3. 清理面向模型的失效 `/mcp`、`/mcp-auth` 文案引用（disabled/OAuth/状态页脚/未连接引导，共 5 个文件 16 处）。
- 2026-08-01 死代码精简（pi-web 维护方删除，非上游行为）：
  - 删除文件：`oauth-handler.ts`、`onboarding-state.ts`、`cli.js`、`banner.png`；`package.json` 同步只删 `"bin"` 字段（原指向 `cli.js`）。
  - 依据：全仓静态零 import、零字符串路径引用；并逐一排查动态加载（子进程按路径加载扩展、运行时 readFile、资源加载器目录扫描）确认无消费者。删除后 `npm run check`（303 测试）、`scripts/smoke-api.mjs`（15 项）、`scripts/verify-bundled-extensions.mjs`（7 项）全绿。
  - 已知残留（不在该次白名单内，留待后续裁决）：`package.json` 的 `files` 清单仍列有已删文件名（仅影响 npm 发布打包，本仓库按目录加载，无运行时影响）；`README.md` 仍相对引用 `banner.png`（保留为上游档案）。
