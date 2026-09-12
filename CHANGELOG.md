# Changelog

## 2026-09-12 - 升级 oh-my-pi 运行时到 18.1.17

### 依赖

- `@oh-my-pi/pi-coding-agent` 与 `@oh-my-pi/pi-agent-core` 从 `17.2.4` 升至 `18.1.17`（精确钉版，不再带 caret）。
- 新增 `optionalDependencies: @oh-my-pi/pi-natives-darwin-arm64@^18.1.17`，跟随平台自动拉取原生模块。
- lock 文件随之精简（-1154 行），去除 17.x 时代冗余间接依赖。

### 兼容性

- `npm run check` 全绿：typecheck exit 0、lint exit 0、`bun test` 234 个测试 233 pass / 1 skip / 0 fail。
- 18.x 行为与 17.2.4 保持一致：session 文件头部固定 256 字节 `{"type":"title"}` 槽位、`type: "session"` header 仍在第二行、`exportFromFile` 仍走写盘后读回路径、`AgentSession.generateTitle(firstMessage)` 仍是 omp 内置入口、`branch_summary` / `session_init` / `mode_change` / `credential_pin` / `ttsr_injection` 等扩展条目类型仍被 `buildSessionContext` 安全跳过。
- 仓库内 9 处「17.2.4」字样同步：`README.md` × 2、`README.zh-CN.md` × 1、`AGENTS.md` × 1，外加 5 处行为注释（`server/api/sessions/[id]/route.ts`、`server/api/sessions/[id]/export/route.ts`、`lib/session-title.ts`、`lib/session-reader.ts`、`lib/session-reader.test.mjs`）。

### 安装提示

- macOS arm64 上若 `node_modules/@oh-my-pi/pi-natives-darwin-arm64/` 缺失（npm 偶发不会拉取该 optional dep），`loadNative` 会抛「Failed to load pi_natives native addon for darwin-arm64」，导致 session-reader / phase3 测试集体红。补救命令：`npm install @oh-my-pi/pi-natives-darwin-arm64@18.1.17 --no-save`。

## 2026-09-12 - 高级设置新增「子代理模型」面板

为 omp 的 `task.agentModelOverrides` 设置新增可视化配置面板，不再需要手工编辑 `~/.omp/agent/config.yml`。

### 新增

- `GET /api/settings/task-agent-models`：读取当前子代理模型映射。
- `PUT /api/settings/task-agent-models`：整体替换映射（空对象即清除所有覆盖）。
- `GET|PUT /api/settings` 增加 `taskAgentModelOverrides` 字段，与新路由共享规范化逻辑（去空、过滤非字符串、清空统一为 `null`）。
- `lib/models-config-store.ts` 新增 `getTaskAgentModelOverrides` / `setTaskAgentModelOverrides`，读写 omp `Settings` 的 `task.agentModelOverrides` 键并触发模型缓存失效。
- `lib/app-settings.ts` 与 `lib/api-types.ts` 同步加字段，写入时只保留非空字符串值。
- `components/WorkspaceConfig.tsx` 新增「子代理」标签页，内置 omp 7 个子代理（task/scout/reviewer/security-reviewer/designer/init/librarian）并允许新增/删除自定义代理。
- `components/AppShell.tsx` 的初始标签类型扩展到 `"subagents"`。
- i18n（en/zh-CN）补齐标签页、标题、说明与按钮文案，双语平至 563 条。

### 行为约定

- 内置代理行可填写 provider/model-id，留空表示沿用会话主模型的对应角色。
- 自定义代理行可随时新增（命名自动取 `agent1`、`agent2`...）或删除，保存时一并持久化到 omp 配置。
- 该设置仅控制 omp 子代理的默认模型，不影响主会话的模型选择。

## 2026-08-01 - 发布 v1.0.0：独立服务、工作区能力与桌面体验升级

汇总 2026-07-28 至 2026-08-01 的主要变化。

### 用户可见变化

- 新增中英文界面框架、项目信任确认和扩展状态展示；未信任项目不会加载项目级可执行资源，并加强 Host/Origin 请求校验。
- 新增工作区设置、系统目录选择、快捷目录和新建目录；MCP 配置支持粘贴 JSON 导入，保存或启用后自动重连。
- 内置 `pi-subagents` 管理界面，支持 Agents、设置和 Chains；最终版本精简为核心工具链，移除内置角色、slash commands、skills 和 prompts。
- 重做主界面层级与设置弹窗，富文本和文件查看改为按需加载；桌面端新增窗口位置、尺寸和最大化状态恢复、菜单新建会话，并在窗口失焦且任务结束时尝试发送系统通知（是否展示仍受平台与系统权限限制）。

### 运行与可靠性

- 前端从 Next.js 迁移到 Vite，接口改为独立 Node/Hono 服务，网页、命令行和 Electron 共用同一服务入口。
- 实时事件加入持久序号和断线补发，普通接口统一错误呈现，同时保留运行状态对账，降低后台任务结束后界面仍停留在运行中的概率。

### 发布链路

- 版本升级至 `1.0.0`；标签流水线发布 Windows NSIS 安装包和 macOS universal DMG。
- 流水线会预先创建 GitHub Release，并覆盖依赖中的原生文件和无扩展名可执行文件，避免并发发布冲突、安装包缺失和 universal DMG 合并失败。
- `v1.0.0` 标签发布后又补充了 macOS 上传结束时自动取消草稿；该修复服务于后续发布，不属于 `v1.0.0` 标签本身。

## 2026-07-27 - 修复桌面端启动慢/长时间无窗口

- 问题:双击 `Pi-Web-Desktop.vbs` 后长时间没有任何窗口出现;日志显示 Next 已 `Ready` 但 Electron 健康检查全部"失败",白等约 19 秒才开窗。
- 原因一(`electron/main.js` `waitForServer`):3 秒超时后 `req.destroy()` 会再次触发 `error` 事件,同一次失败被计数两次并派生出重复检查链,60 次重试约 19 秒就耗尽;且 3 秒超时对冷启动首次请求(中间件/页面模块初始化)过于苛刻。
- 修复一:每次探测用 `settled` 标志保证只结算一次,`error` 改 `once` 注册;单次超时放宽到 8 秒,重试间隔 500ms、上限 120 次。
- 原因二:窗口要等服务器通过健康检查后才创建,启动期间零视觉反馈;启动中重复双击还会被单实例锁静默退出。
- 修复二:`app.whenReady` 后立即创建窗口并加载 `electron/loading.html`(新增,深色启动页 + 加载动画);服务器就绪后再 `loadURL` 切换到真实界面;健康检查最终失败时兜底仍尝试加载真实地址(服务器可能实际可用)。
- 影响范围:`electron/main.js`、`electron/loading.html`(新增,已随 `electron/**/*` 进入打包清单)。
- 验证方式:`node --check electron/main.js`、`npm run lint`。

## 2026-07-26 - 最终架构阶段推进：Capability/Policy/Evaluation/Context/Workspace 基线

- 新增 Runtime/Capability 基础接口：
  - `GET /api/runtimes`
  - `GET /api/capabilities`
  - `GET|PUT /api/tasks/:id/capabilities`
  - `POST /api/tasks/:id/capabilities/:capabilityId/invoke`
- 新增 Effect/Policy/Approval 流程基线：
  - `GET /api/tasks/:id/approvals`
  - `POST /api/tasks/:id/approvals/:approvalId`
  - 能力调用支持 `blocked / approval_required / completed` 三态返回
- 新增 Evidence/Evaluation/Completion Gate：
  - `GET /api/tasks/:id/evidence`
  - `GET|POST /api/tasks/:id/evaluate`
  - `POST /api/tasks/:id/complete`（要求最近评估通过）
- 新增 Context Compiler 与动态 Workspace 贡献接口：
  - `GET /api/tasks/:id/compiled-context`
  - `GET /api/tasks/:id/workspace`
- 新增持久化迁移 `003_capability_policy_evaluation_workspace`，引入能力描述、任务能力绑定、审批、证据、评估、工作台贡献表。
- 新增 `GET /api/doctor` 运行诊断接口（schema/runtime/task 计数与基础告警）。
- 新增维护接口：`POST /api/kernel/backup`（SQLite 备份）与 `POST /api/kernel/retention`（事件保留清理，含每任务最近事件保留底线）。
- 安全加固：新增可选 `PI_WEB_LAN_API_TOKEN`（非 loopback API 必须带 token）并保留 same-origin 校验，作为浏览器调用链路的基础 CSRF 防护。

## 2026-07-26 - 补同步:输入历史回填 + 缓存写用量显示

 cherry-pick 自上游:`f66347f`(feat: add input history recall)、`105c4fc`(Show cache write usage in messages)。

### 新增:输入历史回填

- 修改目的:让用户可以复用当前会话中已经发送过的输入,而不需要重新输入或从聊天记录中复制。
- 修改内容:当输入框为空且没有正在生成回复时,按 `ArrowUp` 打开输入历史菜单;继续使用 `ArrowUp` 和 `ArrowDown` 选择记录,按 `Enter`(或 `Tab`)将选中的内容填回输入框。填入后允许继续编辑,下一次按 `Enter` 才会发送。`Escape` 或点击菜单外部关闭菜单。
- 排序与焦点规则:历史按时间从旧到新显示,最新输入位于列表底部;首次按 `ArrowUp` 打开菜单时,焦点默认落在最新输入。
- 数据范围:只读取当前会话的非空文本用户消息;相同文本只保留一条;最多显示最近 50 条不同输入。
- 影响范围:
  - `components/ChatInput.tsx`:新增历史菜单、键盘导航、选中回填和关闭逻辑。
  - `components/ChatWindow.tsx`:从当前会话消息中整理输入历史,并传入输入组件。

### 新增:消息显示缓存写用量

- 修改内容:助手消息的用量统计中,在"缓存读"之外新增"缓存写"(cacheWrite)展示;缓存读文案由"缓存"改为"缓存读"以作区分。
- 影响范围:`components/MessageView.tsx` 的 `formatUsage()`(保留本 fork 的中文文案风格)。

### 说明

- Cmd+I 引用文件选中行功能(上游 `a3810ba`)已在 v0.8.1 同步中带入,本次无需重复移植。
- 验证方式:`npm run check`(typecheck + lint + 单测 + pi 适配层契约测试)。

## 2026-07-26 - 同步上游 v0.8.1

上游基线记录:

- Upstream tag: `v0.8.1`
- Upstream commit: `678d01243ab4fccf0241280c31d05026efda3b9e`
- Fork 同步基线(merge-base with `upstream/main`):
  `0d1d0d1a36dd8a4ead77648ad2fc18e2b1291e55`(`v0.8.0-3-g0d1d0d1`)

### 同步自上游 v0.8.1

- 引入 API 安全加固:Origin 校验、路径真实路径校验、上传请求体与图片附件限制。
- 新增可浏览目录选择器(后端浏览路由 + 侧边栏目录选择弹窗)。
- 修复会话运行态与侧边栏刷新一致性问题,补齐会话路径规范化处理(Windows 友好)。
- 增强模型错误可见性:`/api/models` 错误链路透传到输入区。
- 增强 Markdown / FileViewer:Mermaid 预览与放大、行号引用 mention、本地图片预览。
- 同步 CLI 启动行为:默认 loopback、`PI_WEB_HOSTNAME`、Node 最低版本校验。
- 升级 Pi SDK 依赖到 `0.82.1`,并同步 `engines.node >= 22.19.0`。

### 本 fork 适配改动

- 保留 fork 的身份字段与发布策略(`name` / `description` / `bin` / `repository` / `publish` 相关配置)。
- 保留并兼容 fork 的 Pi adapter 架构,将图片校验落在 `lib/adapters/pi` 层而非直接内联到旧调用层。
- 保留中文化 UI 文案与 Electron 运行链路,并在新功能点补齐中文文案。
- fork 版本号按上游主版本推进为:`0.8.1-fork.0`。
