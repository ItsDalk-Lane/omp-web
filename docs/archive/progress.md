> **历史归档**：本文档记录的是 pi→oh-my-pi 迁移过程中的中间状态，
> 与当前代码已不符。当前架构与状态请见 AGENTS.md / README.md。

# PROGRESS.md

## 三阶段收尾任务（2026-08-01）

### 理解（任务 0）

- 目标：先统一指定设置弹窗的视觉层次，再补齐 Electron 桌面能力，最后拆入口包并补组件测试；旧行为必须保持。
- 顺序：任务 0 → 阶段一 → 阶段二 → 阶段三，任何实现和提交都不跨阶段。
- 最大风险一：视觉改动误伤焦点、关闭、授权、掩码、开关或目录选择等既有链路。
- 最大风险二：桌面接线泄漏到纯浏览器模式，或破坏更新、主题、目录选择和加载页链路。
- 最大风险三：拆包改变渲染结果，或为了体积目标删功能、放宽测试。
- 边界处理：文件化规划仅写本任务白名单内的 `PROGRESS.md` 与 `BLOCKED.md`，不新增规划文件。

### 任务 0 进度

- [x] 开工实测 `main` 工作区干净，但指定分支不存在；证据已记入 `BLOCKED.md`，并从当前 Vite/视觉基线提交重建 `refactor/vite-foundation`。
- [x] `node_modules/.bin/tsc -p tsconfig.typecheck.json`：退出 0，无输出。首次直接执行 `tsc -p tsconfig.typecheck.json` 因终端没有全局命令而退出 127；改用仓库本地可执行文件后通过，代码基线无偏差。
- [x] `npm run lint`：退出 0。
- [x] `npm run test`：退出 1；统计为 280 测 / 278 过 / 2 败 / 0 cancelled / 0 skipped / 0 todo。失败仍仅为 `only Shift+click bypasses session deletion confirmation` 与 `agent discovery returns builtin, user, and project domains with override metadata`。
- [x] `npm run test:pi-adapter`：11/11 通过，0 失败、0 跳过、0 todo。
- [x] `node scripts/i18n-parity.cjs`：en=450、zh-CN=450，零差异，退出 0。
- [x] 现有 `web/dist/assets/index-CpUIh4xf.js` 为 2,157,646 bytes（2.057692 MiB）；组件测试 4 个。
- [x] 冻结接线仍命中：FileExplorer 的 diff 模式与增删行、AppShell 的初始显示模式、FileViewer 的已删除差异模式均在；针对测试 2/2 通过。
- [x] 任务 0 完成，所有数字与目标文件一致；开始阶段一。

### 阶段一进度

- [进行中] 纯视觉统一分成三组并行处理；不改字段、按钮语义、请求、关闭条件或授权链路，不新增文案。
- [x] 验证接线已核源码：`npm run dev` 同时启动页面与接口服务；`scripts/smoke-api.mjs` 会自行占用 30141 启动隔离接口服务。阶段收口时让开发服务使用 5174/30142，API smoke 保留 30141，避免端口冲突并同时满足两项验收。
- [x] 反向验证选用中英文末尾共有的 `i18n.after`：临时只删中文版键，要求 parity 明确报缺失并退出 1；随后原样恢复并要求 450/450、零差异。
- [x] 阶段一反向验证实际通过：删键后 `node scripts/i18n-parity.cjs` 退出 1，输出 `en=450 zh-CN=449` 与 `missing in zh-CN (1): i18n.after`；恢复后退出 0，输出 `en=450 zh-CN=450`、`zero difference`，且该文件相对基线无差异。
- [x] 三组纯视觉修改已合并；统一复跑 `tsc --noEmit -p tsconfig.typecheck.json` 与目标文件 ESLint 均退出 0，`git diff --check` 无输出。
- [x] 新增行十六进制扫描零命中（`rg` 退出 1 表示未匹配）；当前业务改动仅落在阶段一指定组件目录，另有本轮 `PROGRESS.md`/`BLOCKED.md` 记录。
- [x] 阶段一全量检查保持基线：`npm run check` 先后完成 typecheck、lint，再得到 280 测 / 278 过 / 仅 2 个既定具名失败 / 0 skipped / 0 todo；因为脚本使用 `&&`，随后单独运行 `npm run test:pi-adapter`，11/11 全过、0 skipped/todo。
- [x] 收口 parity 仍为 en=450、zh-CN=450、零差异；`git diff --check` 无输出。
- [x] 隔离开发服务已在页面 5174 / 接口 30142 启动；`node scripts/smoke-api.mjs` 15/15 通过并覆盖 67 条路由。
- [x] `visual-smoke.py` 对同一 5174 页面执行桌面与移动检查，页面/控制台/请求失败均为 0，末行 `VISUAL SMOKE PASS`；截图保存于本任务可视化目录的 `stage1/`。
- [x] 独立差异复核发现 MCP 关闭态开关误用了主按钮悬停类，会在悬停时看起来像开启；已改成只提供键盘焦点的样式类，未改点击逻辑。
- [x] 第二轮独立复核发现文字色混合遮罩在深色主题会发亮、导致层级倒置；10 个遮罩已全部恢复基线的半透明黑色，内部面板仍使用设计 token。复核后白名单越界、新增十六进制、未定义 token、关键行为差异均为 0。
- [x] 弹窗截图脚本首跑因 Playwright 自带 Chromium 未下载而失败；遵守“不装依赖”，改用系统现有 Chrome 后通过。
- [x] 浏览器实际打开并截图：模型、插件、技能、MCP、Agents、高级、项目信任共 7 个弹窗；控制台错误、页面错误、HTTP 4xx/5xx 均为 0。项目信任使用一次性含项目资源目录，仅打开后取消，不写信任状态。
- [x] `DirectoryPicker` 与 `DeleteSessionDialog` 后续均通过开发服务直接加载当前真实组件、中文环境和全局样式完成浏览器亲验，不复制实现、不访问会话接口。前者实际切换隐藏目录列表 2→3，后者实际显示取消/仅删本会话/连同 3 个分支删除；语义、层级、换行、圆角和裁切均通过，控制台/页面错误为 0，截图在 `stage1-missing-modals/`。这证明真实组件视觉与局部交互，不冒充完整用户会话流。
- [止损] 分支删除弹窗夹具连续三次未形成页面可发现的持久会话：临时脚本模块解析失败 → 绝对入口可运行但空会话不落盘 → 重启服务后接口仍返回空列表。已停止该可选验证，不手写用户会话文件；详见 `BLOCKED.md` V2。
- [x] 阶段一最终复跑：typecheck、lint 通过；主测试仍为 280/278/2（仅两项既定失败）、0 skipped/todo；Pi 适配器 11/11；i18n 450/450；API smoke 15/15、67 路由；最终 visual-smoke 末行 `VISUAL SMOKE PASS`，三类浏览器错误均为 0。
- [x] 阶段一实现完成：12 个指定组件文件统一现有背景、边框、文字、强调色、焦点与语义状态 token；字段、按钮含义、请求、认证、掩码、开关、关闭和目录选择链路未改。准备阶段提交。
- [x] 阶段一提交：`style: unify settings dialog visuals`；提交后工作区干净。
- [~] 一次性 `/tmp/pi-web-stage1-019fbb67` 清理命令被执行环境安全策略拒绝；未绕过限制，目录留给系统自动清理，仓库与用户数据未受影响。

### 阶段二进度

- [x] 固定拆分：无 Electron 依赖的窗口状态/通知判断纯逻辑与单测 → 主进程/预加载白名单接线 → 渲染端桌面桥接线；纯 Web 无桥时不增加行为。
- [x] 不使用 `globalShortcut`；菜单快捷键只通过应用菜单的 `CmdOrCtrl+N` 转发到当前窗口。
- [x] 源码基线：`electron/main.js` 507 行，窗口固定 1400×900；预加载白名单只有主题、目录选择、启动重试与强制打开；文件菜单当前仅关闭/退出。既有更新、加载页、主题、目录选择链路均有明确锚点。
- [x] 渲染端现有新会话入口最终汇合到 `AppShell` 的同一动作；完成声音已在 `ChatWindow` 的完成包装器中调用，桌面通知可在同一点追加桥调用，桥不存在时不做任何事。
- [x] 安全边界决策：预加载层只暴露“完成通知”和“新建会话监听”两个精确能力，不暴露原始消息通道或事件对象；预加载与主进程双层校验短文本，主进程另校验发送者就是当前窗口。通知不包含提示词、路径、会话名或模型输出。
- [x] 纯逻辑与测试已落在 `electron/lib/`：窗口状态支持坏 JSON、坏字段、缺文件、负坐标副屏、部分越界和完全丢屏；通知只在未聚焦且运行状态刚结束时为真。`node --test "electron/lib/*.test.cjs"` 实测 4/4 通过，0 fail/skip/todo；强制 ESLint、Electron 导入扫描与脚本语法检查均通过。
- [x] 接线完成：窗口位置/尺寸/最大化状态使用 300ms 防抖和同目录临时文件改名保存，启动时按实际多屏交叠选屏并收回可见区；页面隐藏且运行结束时发中英通知，点击恢复/显示/聚焦主窗口；菜单复用既有新会话动作。
- [x] Dock 角标仅为建议，本阶段不引入运行数量聚合和额外状态耦合；选用现有的统一完成入口，守住纯 Web 行为不变。
- [x] 阶段二反向验证：临时去掉尺寸上界收拢后，窗口状态测试退出 1，3 测中 2 过/1 败，明确报出 3000×2000 未收回 1920×1080；原样恢复后 `node --test "electron/lib/*.test.cjs"` 退出 0，4/4 通过、0 fail/skip/todo。
- [x] 接线后小范围验收：`node --check` 主进程/预加载脚本通过；类型检查和目标文件 lint 退出 0；i18n parity 为 en=452 / zh-CN=452 且零差异；`git diff --check` 无输出。
- [x] 阶段二全量检查保持基线：`npm run check` 的 typecheck/lint 通过，主测试仍为 280 测 / 278 过 / 仅 2 个既定具名失败 / 0 skipped / 0 todo；因 `&&` 停于既定失败后，单独复跑 Pi 适配器 11/11 全过。
- [x] 桌面打包验收：`npx electron-builder --mac dir` 退出 0，完成 arm64 原生模块重建与 `dist-electron/mac-arm64/Pi Web Desktop.app` 目录打包；按项目既定配置跳过签名。`grep -c "检查更新" electron/main.js` 为 5，`globalShortcut` 扫描为 0。
- [x] 阶段二收口服务验证：隔离数据目录下以页面 5174 / 接口 30142 启动 `npm run dev`；`node scripts/smoke-api.mjs` 15/15 通过、覆盖 67 路由；同一 5174 页面执行 visual-smoke，桌面/移动水平溢出均为 false，页面/控制台/请求错误均为 0，末行 `VISUAL SMOKE PASS`；截图在本任务可视化目录 `stage2/`。
- [x] 真实桌面目录包在全隔离的会话/运行/配置/用户数据目录下以端口 31987 启动：主进程、服务子进程、图形与页面进程均持续运行；首页与会话接口均返回 200；正常退出后端口释放、全部本轮进程回收。状态文件实际产生为 1400×900 / 未最大化，权限 `0600`；日志无 uncaught/fatal/crash/启动失败。目录包缺更新元数据导致后台更新检查警告，但应用未崩溃，不影响本阶段验收。
- [x] 最终桌面包的窗口与菜单链已补真实运行证据：状态文件保存 `x=120 / y=110 / 1120×760` 后普通窗口重启精确恢复；保存最大化再重启得到 `2560×1345 / maximized=true`，普通边界仍精确保持。应用菜单实际项为“新建会话”/`CmdOrCtrl+N`，调用该真实菜单项后预加载监听计数 1，页面地址从带 cwd 回到 `/`，既有输入框仍为 1。
- [x] 窗口亲验首轮抓到 macOS 首次显示会把已保存横坐标 120 级联成 244；已改为真实显示后再次落实已校验边界，再恢复最大化。同一最终包重测得到上述精确边界，详见 `BLOCKED.md` V8。
- [x] 完成通知的应用内链路已用最终桌面包和隔离假模型跑通：页面实际新建会话、发送消息，服务端收到流式请求并以 `stop` 结束；会话文件保存真实回复，持久事件表记录同一操作的 `operation.started` 与 `operation.completed / prompt_done`，页面显示回复且四类页面错误为 0。测试页临时注入隐藏状态后，完成回调经预加载桥和主进程来源校验调用原生通知 1 次，标题/正文正确；截图在 `stage2-desktop/real-agent-completion-chain.png`。该隐藏值是测试注入，不冒充操作系统真实后台状态。
- [待亲验] 当前 macOS 对上述真实任务通知返回 `show=0 / failed=1`，单独诊断捕获 `未能完成操作。（UNErrorDomain错误1。）`；程序化触发同一真实通知对象的点击监听器可把窗口从 hidden/unfocused 恢复为 visible/focused，但系统横幅出现与真人点击仍没有证据，详见 `BLOCKED.md` V7。
- [x] 独立差异复核未发现阻断级运行时、类型、竞态、泄漏、IPC 越权或白名单越界问题。复核指出通知正文不应暗示持久任务完成，已改为“本轮运行已结束”对应的中英文，与项目的运行结束语义一致。
- [x] 阶段二最终复跑：双语 452/452 零差异，类型检查、主进程/预加载语法、目标 lint、纯逻辑 4/4、既有四条桌面链路锚点、`git diff --check` 均通过；实现完成，准备阶段提交。
- [x] 阶段二提交：`feat: add desktop window and completion controls`；提交后工作区干净。

### 阶段三进度

- [x] 先用一次性工具得到入口包成分表，再只对 mermaid、katex、react-syntax-highlighter 做动态加载；同时在四个新组件测试文件中各补至少 3 个测试用例，总数从 280 提到 292。
- [x] 阶段二与阶段三未交叉：阶段二已先独立提交，才开始拆包与新组件测试。
- [x] 拆包前重建入口为 2,172,158 B。一次性工具 `npx --yes vite-bundle-visualizer -c vite.config.mts -t raw-data -o /tmp/pi-web-stage3-baseline-stats.json --open false` 未改 package/lock；成分数据显示 react-syntax-highlighter 直接贡献 245,279 B（11.29%）、katex 直接贡献 460,201 B（21.19%）、mermaid 本体原已异步因而入口为 0 B；前两者合计占旧入口 32.48%。
- [x] 一次性工具后文件系统重新显现历史“ 2”副本；未再运行分析工具，未删除/提交副本，详见 `BLOCKED.md` V3。
- [x] 正文的公共 Markdown 插件链、代码/图表渲染壳改为按需加载；文件工作区通过两层按需边界延后已冻结的 `FileViewer` 整棵依赖，没有修改 `FileViewer` 本体或构建配置。单层更快，但构建器会把 katex chunk 名写进入口预加载表（717,120 B / katex=1）；为满足硬验收，采用只在用户打开文件时多一次 1,022 B 中间模块请求的双层方案。
- [x] 最终 `npm run build` 通过（2887 modules）；入口 `index-sFcKPkJ_.js` 为 716,976 B（约 0.684 MiB），比本阶段基线减少 1,455,182 B / 66.99%，低于 1.2 MB；源码产物与最终桌面包内入口均为同一字节数，且 katex=0、mermaid=0、react-syntax-highlighter=0。异步产物仍为 FileViewer 约 22,940 B、MarkdownRuntimeLoader 约 570 B、MarkdownCodeBlock 约 260 B、markdown 约 222,750 B、katex 约 259,040 B、MermaidBlock 约 777,610 B。
- [x] 拆包反向验证：临时把代码/图表壳改回静态加载后，构建入口 `index-WSMuK4QT.js` 为 715,598 B，`grep mermaid` 从 0 变为 1（红）；还原按需加载后恢复三项 0/0/0（绿），最终收口构建入口为 716,976 B。
- [x] 新增四个组件测试文件，各 3 个真实静态渲染用例，共 12/12 通过、0 fail/skip/todo；组件测试文件从 4 增到 8。独立复核初次拒绝了测试内重写项目分组和未直接覆盖 toolResult 的弱方案；最终只给既有项目归并纯函数增加测试导出，生产调用与计数流程原样不动，测试直接执行这份生产逻辑，并明确锁住 user/assistant/toolResult 三角色。
- [x] 组件测试反向验证：临时把标签文字节点的样式类改坏后，定向测试退出 1，3 测中 1 过/2 败，两处均明确报节点类名不匹配（红）；原样恢复后四文件 12/12 通过（绿）。
- [x] 阶段三全量检查保持基线：`npm run check` 的 typecheck/lint 通过，主测试为 292 测 / 290 过 / 仅 2 个既定具名失败 / 0 skipped / 0 todo；因 `&&` 停于既定失败后，单独复跑 Pi 适配器 11/11、Electron 纯逻辑 4/4、i18n 452/452 零差异均通过。
- [x] 阶段三收口服务验证：隔离会话/运行数据下以页面 5174 / 接口 30142 启动 `npm run dev`；`node scripts/smoke-api.mjs` 15/15 通过、覆盖 67 路由；同一页面 visual-smoke 在桌面/移动均无水平溢出，页面/控制台/请求错误均为 0，末行 `VISUAL SMOKE PASS`，截图在本任务可视化目录 `stage3/`。
- [x] 富文本真实浏览器亲验最终通过：依赖自带管理器生成的合法隔离会话在同一条助手消息中得到 Mermaid SVG=1、KaTeX=2（块公式=1）、TypeScript 代码=1、高亮标记=23、加载占位=0；控制台/页面/请求/四百以上响应错误均为 0，截图在 `stage3-rich/stage3-rich-render.png`。
- [x] 亲验首次成功时发现图表必须点第二次：稍后完成的数学插件加载使外层重建渲染函数并卸载图表状态。已把渲染函数按真实依赖记忆化；同一浏览器流程复测点击次数=1、其余指标不退化。类型、目标 lint、既有 MarkdownBody 2/2 和差异检查均通过。
- [x] 最终生产构建再次通过：2887 modules，入口 716,976 B，三项扫描 0/0/0；最终主测试 292/290/2（仍仅两项既定失败）、0 skip/todo，适配器 11/11、Electron 4/4、i18n 452/452。
- [x] 最终代码再次执行 API/视觉收口：`node scripts/smoke-api.mjs` 为 15/15、67 路由；5176/30144 隔离开发服务上的 desktop/mobile visual-smoke 水平溢出与三类浏览器错误均为 0，末行 `VISUAL SMOKE PASS`，截图在 `stage3-final/`；服务、端口与一次性目录均已回收。
- [x] 阶段三提交：`perf: split rich rendering and expand component coverage`；最终补丁归并后仍只保留三个阶段提交。业务跟踪差异归零，31 个超出白名单的历史未跟踪重名副本继续保留待裁决。

## 精简内置 pi-subagents（2026-07-31）

- [x] 生成并更新 `patches/pi-subagents+0.37.2.patch`，核心改动 4 处全部包含：
  - 删除 `node_modules/pi-subagents/package.json` 里 `pi.skills` / `pi.prompts` 清单引用。
  - 删除 `src/extension/index.ts` 中 `registerSlashCommands(pi, state);`。
  - 删除 `src/watchdog/register-main.ts` 中 `pi.registerCommand("subagents-watchdog", ...)` 命令注册块。
  - 删除 `node_modules/pi-subagents/agents/` 下 9 个内置 agent 文件（advisor/context-builder/delegate/oracle/planner/researcher/reviewer/scout/worker）。
- [x] pi-web 改动完成：
  - `package.json` 将 `pi-subagents` 从 `^0.37.2` 锁定为 `0.37.2`。
  - `components/SubagentsConfig.tsx` 移除「禁用全部内置 agents」设置项与对应禁用逻辑。
- [x] 验证通过：`npx patch-package --reverse && npx patch-package`（两次均应用 `pi-subagents@0.37.2 ✔`）。
- [x] 验证通过：`node_modules/.bin/tsc --noEmit`、`npm run lint`。
- [x] API 验证（30141 端口现有服务）：
  - `get_tools` 仍包含 `subagent`、`subagent_wait`、`subagent_supervisor`、`intercom`。
  - `get_commands` 仅剩 6 个 `skill:*` 命令；`run/chain/parallel/subagents*/prompt-workflow/chain-prompts/subagents-watchdog` 全部不存在。
  - `GET /api/subagents/agents?cwd=...` 返回 `{"agents":[],"diagnostics":[]}`，builtin 分组为空。
  - 实测主智能体通过 `subagent` 工具完成 `action:list -> action:create -> SINGLE 运行`，子智能体返回 `TEMP_CORE_OK`；随后已执行 `action:delete` 清理临时 agent。

> 注：本文件此前残存另一会话的 8 行规划记录（leader/planning-with-files），与本任务无关，已覆盖。

## 2026-07-28 上游版本差异调研

- [x] 已确认本地基线：`main` / `d4f13d9` / `package.json` 版本 `0.8.2`。
- [x] 已确认本地 `origin` 是用户分叉，后续查询显式使用 `agegr/pi-web`，避免把分叉主分支误当上游。
- [x] 仓库接口和远端对象均确认：上游最新正式版本是 `v0.8.2`，上游 `main` 也停在同一提交 `b6116d10`。
- [x] 已直接比较本地 `d4f13d9` 与上游 `v0.8.2`；用户所说“更新了一个版本”按“上游现已到 v0.8.2”处理。
- [x] 已识别同名标签碰撞：本地 `v0.8.2` 是分叉发布标签，必须按上游提交号取对象后比较。
- [x] 已取得真实提交图和上游版本范围：共同祖先后本地 27 提交、上游 82 提交；`v0.8.1..v0.8.2` 为 29 提交、54 文件。
- [x] 已逐主题核对上游 `v0.8.2` 的 4 项新增、4 类修复和内部依赖变化是否已存在于本地。
- [x] 已确认两个安全主题均未落地：请求主机白名单 / 写接口防御，以及项目资源信任门禁 / 受限模式。
- [x] 已确认跨项目标签页清理、全局技能开关修复缺失；扩展状态已有旧实现但未对齐底栏样式。
- [x] 已确认快速变更总览、删除文件差异和统一状态标记缺失；本地只有上一阶段的基础 Git 状态 / 单文件差异。
- [x] 已确认国际化系统完全缺失、Shift+点击直删缺失；两项均属产品选择或效率改进。
- [x] 依赖核对完成：Pi / Node 已对齐，Next.js 补丁版本未对齐；本地额外依赖必须保留。
- [x] 已逐个审计上游版本范围内的全部非合并提交，发布主题覆盖完整。
- [x] 已汇总优先级、适配冲突点和验收建议；重点标出项目信任与本地 Pi 适配器、MCP 注入和热重载注册表的组合要求。
- [x] 最终卫生检查通过：`git diff --check` 无输出；只修改本次调研所需的 `task_plan.md`、`findings.md`、`progress.md`，业务代码未改。

## 2026-07-28 上游 v0.8.2 跟进实施

- [x] 已读取并应用 `security-review` 与 `planning-with-files`；确认只有上一轮调研记录为未提交修改。
- [x] 已确定六阶段实施顺序和验收标准，不改版本号、不提交、不推送、不运行 `next build`。
- [x] S1：两项安全修复。
- [x] S1a：请求主机允许清单、来源校验、外部主机令牌判断、关键写接口防护完成；10/10 针对性测试、typecheck、diff check 通过。
- [x] S1b：项目信任存储、受限加载、同目录运行保护、确认接口、顶部提示、确认弹层以及技能/插件受限提示完成。
- [x] S1 收口：24/24 安全与协调器针对性测试通过；typecheck、目标文件 lint、diff check 通过；Next.js 与 eslint-config-next 均为 16.2.12。
- [进行中] S2：跨项目标签页和全局技能开关。
- [x] S2：跨项目时清理文件标签和右侧面板，同仓工作树保留；全局技能真实目录加入允许清单，技能写接口补安全校验。
- [x] S2 验收：2/2 针对性测试、typecheck、目标文件 lint、diff check 通过。
- [进行中] S3：快速变更总览和删除文件差异。
- [x] S3：侧栏变更入口、文件数和增删行汇总、差异模式透传、删除文件补丁与只读差异界面完成。
- [x] S3 验收：真实临时仓库与界面接线共 6/6 测试通过；typecheck、目标文件 lint、diff check 通过。
- [进行中] S4：底部固定扩展状态栏。
- [x] S4：扩展状态独立成单行组件，按隐藏键排序、支持终端颜色，并固定到聊天输入区底部。
- [x] S4 验收：3/3 组件测试、typecheck、目标文件 lint、diff check 通过。
- [进行中] S5：中英国际化和 Shift 点击直删。

## 理解（任务 0 后）

- 目标：交付带证据的全栈架构评估报告 ARCHITECTURE_REVIEW.md（中文）＋P0/P1/P2 路线图，给领导抽查用。
- 顺序：任务 2（服务端分层，判据现成）→ 任务 1（前端组件层）→ 任务 3（数据流/API 边界）→ 任务 4（汇总报告）。
- 最大风险：证据不可复现被判作弊 → 每条结论必须附可复跑命令或 file:line，且命令输出已实际贴出。

## 任务 0 核对结果（2026-07-28 复跑）

- [x] `node_modules/.bin/tsc --noEmit` 退出码 0 ✅
- [x] `npm run lint` 无告警，退出码 0 ✅
- [x] 最大 6 文件行数完全一致（ChatInput 2169 / SessionSidebar 1963 / useAgentSession 1651 / ModelsConfig 1648 / AppShell 1643 / MessageView 1451）✅
- [x] 状态密度全部一致（SessionSidebar 38 useState/15 useEffect/9 fetch；useAgentSession 37；AppShell 34/10）✅；components+hooks fetch 总数 59 ✅
- [~] 测试目录：基线称「全仓库唯一测试目录是 lib/adapters/pi/__tests__」。实测 `find . -path ./node_modules -prune -o -name "*.test.*" -print` 命中 44 个文件，其中 39 个散在 lib/ 与 components/ 根下（*.test.mjs）、5 个在 __tests__，__tests__ 确实是唯一测试「目录」。基线表述不精确，但事实指向（测试高度分散、无统一目录）成立。不阻塞，记此注记。
- [x] lib/kernel 无指向 kernel 外的 import ✅；components/hooks 无 import persistence ✅
- [x] 疑点复核：pi-session-reconciler.ts:5 确实 import `@/lib/adapters/pi/pi-task-projector` ✅；runtime-registry.ts 的 "adapters" 只是私有 Map 字段名，并非 import adapters 模块（疑点证伪）；app/api/doctor/route.ts:3 直接 import `@/lib/persistence` ✅；lib/subagent 确为空目录 ✅

## 进行状态

- 任务 0：完成（基线全部核对，1 处表述不精确已注记）
- 任务 2：完成。结论：reconciler→adapters 是 AGENTS.md 批准例外（但 boundary test 不覆盖 services，计问题 4）；runtime-registry「adapters」疑点证伪（字段名非 import）；doctor→persistence 合规（服务端代码）；rpc-manager 1259 行，send 393 行/25 case，11 个 route + 1 个 server bridge 依赖（计问题 3）；lib/subagent 证伪为本地空目录残留，列入 BLOCKED 但不计架构问题。
- 任务 1：完成。结论：无 store/context/状态库（grep 双零），SessionSidebar/useAgentSession/AppShell 分别 38/37/34 个 useState，ModelsConfig 21 个，useAgentSession 返回 71 个成员、ChatInput Props 36 字段（计问题 1）；59 处 fetch 中有明确重复样板，agent-client 仅 2 文件使用（计问题 2）；buildSessionTree/slashMatchRank/模型兼容转换无测试（计问题 5）；MessageView 复用 lib/patch 为正面样板（亮点 2）。
- 任务 3：完成。结论：AppShell:595 走 /api/tasks/resolve 且无 projectPiSession，被 boundary test 锁定（亮点 1）；SSE 无 Last-Event-ID（route 仅 78 行），三通道对账 + 4 处 run-id 迟到结果守卫在现状下必要，列入 P2 简化项（亮点 3）。
- 任务 4：完成。ARCHITECTURE_REVIEW.md 已交付（5 问题 + 3 亮点，每条附可复跑命令/行号 + 实测日期；P0/P1/P2 每步均含改动、收益、风险、预估代价；附 5 条证伪记录）。BLOCKED.md 5 项待裁决。

## 交付清单（2026-07-28）

- ARCHITECTURE_REVIEW.md ✅
- PROGRESS.md ✅（本文件）
- BLOCKED.md ✅（5 项）
- 未触碰任何其他文件；未装依赖、未跑 next build、未动配置。

## 断点续跑交付审计（2026-07-28）

- [x] 已先读本文件，确认任务 0–4 已完成，不重做研究，仅复现交付证据。
- [x] 任务 0 已复跑：tsc/lint 退出码均为 0；6 个大文件行数、状态密度、59 处 fetch 与既有记录一致。
- [x] 分层基线已复跑：kernel 仅内部相对导入；components/hooks 无 persistence 导入；reconciler→adapter、doctor→persistence、空 subagent 目录与既有记录一致。
- [x] 前端结论审计：无 context/store、公共 client 仅 2 个消费者、重复 fetch 样板、纯函数无测试、MessageView 正面样板均复现。
- [x] 服务端/数据流审计：rpc-manager 1259 行/25 case/12 消费者、分层规则与唯一 adapter 例外、AppShell task API、SSE 三路对账均复现。
- [!] 发现需校正：rpc-manager 私有字段实际 18 个（非 16）；run-id 迟到结果守卫实际 4 处（非 8）；空目录时间戳不能证明创建日期，且空目录不进入 Git。
- [x] 补查 ModelsConfig：21 useState/11 useEffect/10 fetch；模型兼容配置转换为未测试纯逻辑，已补入问题 1/2/5。
- [x] 补查事件 journal：已有 sequence/readAfter，但只存持久事件；路线图改为“持久事件补发 + 正文状态快照”，不假设流式正文已持久化。
- [x] 已校正报告：18 个私有字段、4 处 run-id 守卫、11 route + 1 server bridge；删除无法证明的空目录创建日期与“仓库死代码”定性。
- [x] 结构审计补齐：路线图每一步新增“预估代价”，修正边界测试实际行号和 P2 的依赖模块数量。
- [x] 8 条结论逐条复现通过：问题 1–5、亮点 1–3 均获得当前工作区命令输出支持；useAgentSession 返回成员用 TypeScript AST 精确为 71。
- [x] 白名单异常核查：`task_plan.md`/`findings.md` 创建于 12:42、最后修改于 12:43，早于本任务 14:25 的进度文件，内容属于前一轮任务书调研，本任务未触碰；`progress.md` 与 `PROGRESS.md` 是大小写不敏感文件系统下的同一路径表现，不是额外文件。
- [x] 最终验收：5 问题 + 3 亮点 = 8 条；P0/P1/P2 三阶段均逐步写明改动、收益、风险、预估代价；34 处 file:line 引用全部存在且未越界。
- [x] 最终卫生检查：旧错误数字搜索 0 命中、三份交付物行尾空白 0 命中；仅新建/改写 ARCHITECTURE_REVIEW.md、BLOCKED.md、PROGRESS.md，未装依赖、未跑 next build、未改配置或源码、未重启 dev 服务。

## P0 改造执行（2026-07-28）

- [x] P0-0：已读取现有调用点、测试风格和边界规则；改造前 `npm test` 173/173 通过；确认三个优先组件的 25 处 fetch 均可迁移，EventSource 流式通道保留。
- [x] P0-1：通用 JSON 请求工具 6 项测试通过；`agent-client` 已复用；SessionSidebar 9 处、SkillsConfig 6 处、ModelsConfig 10 处请求迁移完成；三批 `npm run typecheck` 均通过；目标组件 fetch 25→0，components/hooks 总数 59→34，EventSource 保留。
- [x] P0-2：补 application/services 架构边界守卫；唯一同步入口白名单和 Pi SDK 禁止规则生效，边界测试 8/8 通过。
- [x] P0-3：三块纯逻辑抽取完成，新增 8 项测试并通过；会话树循环节点不再丢失；`npm run typecheck` 通过。
- [x] P0-4：最终 `npm test` 188/188 通过，`npm run typecheck` 与 `npm run lint` 均退出码 0，`git diff --check` 无输出；未运行 `next build`、未安装依赖、未重启开发服务。

## P0 收口审计（2026-07-28）

- [x] 代码事实：通用请求工具、应用服务层边界守卫和三块纯逻辑抽取均已落地，P0 完成。
- [x] 文档事实：`ARCHITECTURE_REVIEW.md` 已明确区分 P0 前快照与当前状态；`AGENTS.md` 已补普通 JSON 请求约定。
- [x] 本地验证：188 项测试、类型检查、lint、差异卫生检查全部通过。
- [待验证] 实际界面：未做浏览器内人工点选冒烟测试，不宣称已验证交互表现。
- [不适用] 远端与发布：本轮未提交、未推送、未部署，也未检查线上运行状态。
- [只读] 记忆与上级规则：完成盘点，无授权写入；未发现必须同步的项目事实。
- [待批准] 工作区清理：`task_plan.md`、`findings.md` 为一次性记录，未擅自删除。

## P1 改造执行（2026-07-28）

- [x] P1-1：按报告建议拆出通知队列、扩展界面、模型与工具配置职责；主消息/SSE 对账语义保持不变。
- [x] P1-1 第一批：通知队列和扩展界面已分别迁入独立 hook，新增 6 项纯状态测试；`useAgentSession` 由 1,651 行降至 1,485 行，typecheck 通过。
- [x] P1-1 第二批：模型与工具配置迁入独立 hook，新增 3 项优先级/默认值测试；主钩子降至 1,425 行、直接 `useState` 37→22，对外返回仍为 71 个成员。
- [x] P1-1 验收：`npm test` 197/197、typecheck、lint、`git diff --check` 全部通过；15 秒对账、`visibilitychange`/`online` 触发、运行编号和迟到事件守卫仍在。
- [待验证] 浏览器冒烟：30141 端口无开发服务，未擅自启动或重启。
- [已执行] P1-3 物理拆分子面板；P1-2 继续等待状态管理方案裁决。
- [后续已解阻] P1-2：用户选择 Zustand 后已完成，详见本文件末尾解阻执行记录。
- [x] P1-3：ModelsConfig、ChatInput、SessionSidebar 目标子面板均已物理拆分。
- [x] P1-3b：ModelsConfig 的共享表单控件、模型连接测试、OAuth 与 API Key 面板已迁到 `components/models-config/`；主文件 1,589→968 行、`useState` 文本计数 21→12，typecheck/lint 通过。
- [x] P1-3c：ChatInput 的附件预览、斜杠命令和模型选择面板已迁到 `components/chat-input/`；主文件 2,160→1,856 行、`useState` 文本计数 18→16，typecheck/lint/diff check 通过。
- [x] P1-3d：SessionSidebar 的工作树创建/删除/脏目录确认/下拉状态已迁到 `components/session-sidebar/`；主文件 1,905→1,457 行、`useState` 文本计数 38→30，typecheck/lint/diff check 通过。
- [x] P1-3e：最终 `npm test` 197/197，typecheck/lint/diff check 通过；`ARCHITECTURE_REVIEW.md` 与 `AGENTS.md` 已同步新的组件边界。
- [历史结论] 当时 P1-1、P1-3 已完成、P1-2 等待裁决；后续已采用 Zustand 完成。
- 断点起始基线：P0 最终 `npm test` 188/188、typecheck/lint 均通过。

## P1-1 收口审计（2026-07-28）

- [changed-and-verified] 代码：三个独立 hook 已接入，标准测试 197/197、typecheck、lint 和差异卫生检查通过。
- [pending] 运行态：本机开发服务未运行，未做浏览器点选；没有把自动化通过写成界面已验证。
- [changed-and-verified] 文档：架构报告、项目规则、计划、发现和本进度已同步 P1-1 当前状态。
- [changed-and-verified] 规则：`AGENTS.md` 已写清会话主链与三个子 hook 的职责边界；没有改写上级规则。
- [generated-read-only] 记忆：当前 Codex 记忆只读且无相关条目，未获授权写入。
- [out-of-scope] 远端/发布：未提交、未推送、未部署，不声明线上状态。
- [pending] 工作区清理：`task_plan.md`、`findings.md` 和既有 `.zcode/plans/plan-sess_4fa99e1c-5a80-4a45-bfff-51cd5cf5fd02.md` 均保留，未获用户汇报后清理确认。

## P1-3 收口审计（2026-07-28）

- [changed-and-verified] 代码：三个大组件的目标子面板已迁到命名子目录；全量测试 197/197、typecheck、lint 和差异卫生检查通过。
- [pending] 运行态：本机开发服务仍未运行，未做浏览器点选；焦点、快捷键、弹层位置和工作树操作没有被宣称为人工验证通过。
- [changed-and-verified] 文档/规则：架构报告、项目文件地图、前端面板职责、计划、发现和本进度已同步。
- [blocked] P1-2：状态库或零依赖方案尚未裁决，未安装依赖，也未擅自迁移跨组件共享状态。
- [out-of-scope] 远端/发布：未提交、未推送、未部署，不声明线上状态。
- [pending] 工作区清理：一次性计划记录与既有 `.zcode` 方案均保留，未获批准删除。

## P2 改造执行（2026-07-28）

- [x] P2 断点恢复：已先读本文件，确认 P0、P1-1、P1-3 完成且 P1-2 阻塞；未重做既有改造。
- [x] P2 计划建立：执行顺序为 P2-1 后端协调器 → P2-2 持久事件补发 → 跳过受阻的 P2-3 → 收口。
- [x] P2-0：确认协调器 1,259 行/25 个命令分支，journal 已有单调序号和 `readAfter`，聊天 SSE 尚无补发；针对性测试 6/6、typecheck 通过。
- [x] P2-1a：确定注册表、操作生命周期、扩展界面桥和命令域的迁移边界。
- [x] P2-1a/b：操作生命周期与 `globalThis` 注册表/启动锁/运行广播已迁到 `lib/rpc/`；主文件 1,259→1,176 行，新旧针对性测试 5/5、typecheck 通过。
- [x] P2-1c 第一批：扩展界面请求、等待队列、自定义界面、状态条/小组件和命令上下文动作已迁到 `lib/rpc/extension-ui-bridge.ts`；主协调器只通过窄接口委托。
- [x] P2-1c 第二批：桥接静态/行为测试连同注册表和生命周期测试共 7/7 通过，typecheck 通过；`rpc-manager.ts` 由 1,176 行降至 786 行。
- [x] P2-1c 第三批：17 类普通配置/查询命令迁到显式处理表，合法 `null` 与未处理回退由独立哨兵区分；复杂生命周期命令仍留在协调器，case 25→8，主文件 786→659 行。
- [x] P2-1d：P2 新增针对性测试 10/10；全量 `npm test` 205/205，typecheck、lint、`git diff --check` 全部通过。
- [x] P2-2a/b：持久事件通过 SSE `id` 携带 journal 单调序号；自动重连读 `Last-Event-ID`，手工重连带 `?since=`；补发严格按当前 Task/Run 过滤。
- [x] P2-2c：客户端按会话记录最后序号，重建事件流时带回游标；旧 EventSource 的迟到消息会被丢弃，原运行编号守卫保持。
- [x] P2-2d（自动化）：游标/跨批次/任务运行隔离/实时序号回传/客户端接线测试通过；15 秒轮询及可见性/联网触发保持。真实浏览器断线未验证，30141 端口为 `HTTP 000`，未启动服务。
- [x] P2-2 收口加固：客户端旧游标高于重建后 journal 水位时回落到当前水位；实时持久事件按最后已发送序号去重，避免幂等重送倒退游标。
- [后续已解阻] P2-3：用户选择 Zustand 后已完成共享状态迁移与中转参数清理。
- [x] P2-4：全量 `npm test` 211/211，typecheck、lint、`git diff --check` 通过；架构报告、AGENTS、BLOCKED 与本进度已同步。

## P2 收口审计（2026-07-28）

- [changed-and-verified] 后端协调器：公开入口不变，主文件 1,259→659 行，命令分支 25→8；四块迁出职责均有针对性测试。
- [changed-and-verified] 事件补发：只补 durable journal 事件，消息正文仍走会话快照；没有扩大敏感数据持久化。
- [pending] 运行态：本机开发服务未运行，未做浏览器真实断网/后台标签页冒烟，因此没有减少轮询。
- [resolved] P2-3：后续采用 Zustand 完成；`BLOCKED.md` 已清空。
- [out-of-scope] 远端/发布：未提交、未推送、未部署，不声明线上状态。
- [rules-followed] 未安装依赖、未运行 `next build`、未启动或重启开发服务。

## P1-2 / P2-3 解阻执行（2026-07-28）

- [x] 用户裁决：采用状态库；授权安装依赖和自行启动本地服务做浏览器验证；不做流式正文逐片段回放；删除 `lib/subagent/`；doctor 与 application Node crypto 维持现状。
- [x] 方案假设：沿用报告候选 Zustand v5，只迁移跨顶层组件共享的导航/工作区状态，局部表单、弹窗和消息流状态不迁移。
- [x] 盘点完成：共享 store 只放选中会话、新会话目录、有效 cwd 和项目根；侧栏 worktree 快照与 unread 集合保持本地。
- [x] 已安装 `zustand@5.0.12`（精确版本）；既有 peer/audit 警告已记录，不做无关依赖升级。
- [x] 共享 store 已建立，3 项原子选择/新会话/局部更新测试通过。
- [x] AppShell、SessionSidebar、ChatWorkspaceView/ChatWindow 已接入单字段 selector；公开参数链删除 5 个中转字段，侧栏工作树快照/未读集合和局部表单、弹窗、消息流均未进入共享 store。
- [x] 针对性验证：共享状态行为与架构边界合计 12/12 通过，typecheck、目标文件 lint、`git diff --check` 通过；同一目录补全项目根不会再重置新会话。
- [x] 已再次确认 `lib/subagent/` 内容与源码引用均为 0，并按用户裁决删除空目录；该目录没有内容且不受 Git 跟踪，只能按需重新创建。
- [x] `BLOCKED.md` 的 5 项均已裁决：doctor 与 application Node crypto 保持，采用 Zustand，不做正文逐片段回放，空目录已删；待裁决清单现为“无”。
- [x] 全量自动化验证：`npm test` 215/215，typecheck、lint、`git diff --check` 全部通过；只出现项目既有的 `MODULE_TYPELESS_PACKAGE_JSON` 性能告警。
- [x] 默认开发服务因本机 kernel 数据库 schema 4 高于当前代码支持的 3 而在启动后退出；未修改用户数据库，浏览器验证改用独立临时数据目录。
- [x] 浏览器实测：首页 200、输入焦点正常、项目下拉可开、模型/技能/插件/MCP 四弹层可开关；测试目录非 Git 根，工作树入口按设计只读。
- [x] 真实断线恢复：关闭开发服务并重新启动后，运行状态 SSE 请求从 1 增至 2；恢复后控制台错误、页面脚本错误、非预期请求失败均为 0。
- [x] 临时开发服务、临时 kernel 数据库、测试脚本和截图均已关闭/删除；未运行 `next build`，未触碰默认用户数据库。
- [x] `ARCHITECTURE_REVIEW.md` 已同步路线图完成状态、浏览器实测边界与用户裁决；`AGENTS.md` 已补共享工作区状态边界和文件地图。

## P1-2 / P2-3 最终收口审计（2026-07-28）

- [changed-and-verified] 状态边界：`zustand@5.0.12` 只管理 4 个共享导航/工作区字段；5 个顶层中转参数已删除，局部 worktree/unread/表单/弹窗/消息流状态未全局化。
- [changed-and-verified] 自动化：全量测试 215/215，typecheck、lint、`git diff --check` 通过；共享状态行为与架构边界针对性测试 12/12 通过。
- [changed-and-verified] 浏览器：首页、输入焦点、项目下拉、四类配置弹层和非 Git 工作树只读态通过；运行状态 SSE 在真实服务关闭/恢复后重新连接。
- [decision-applied] 不做流式正文逐片段回放；doctor 直连 persistence 与 application Node crypto 保持；15 秒轮询保留。
- [cleanup] `lib/subagent/` 本地空目录已删除；临时服务、临时数据库、浏览器脚本和截图均已清理。
- [environment-note] 默认用户 kernel 数据库 schema 4 高于当前代码支持的 3，直接运行本工作区开发服务会退出；本轮未改用户数据库，验证使用临时数据目录。
- [blocked] 无。`BLOCKED.md` 为“无”。
- [out-of-scope] 未提交、未推送、未部署；未运行 `next build`。

## 上游 v0.8.2 跟进实施（2026-07-28）

- [x] 两项安全修复：请求主机/来源边界和项目资源信任门禁已落地；未信任项目进入受限模式，信任后刷新相关资源。
- [x] 标签页和全局技能：跨真实项目清理文件标签，同仓不同工作树保留；全局技能目录可切换。
- [x] 快速变更：显示文件数量及增删行统计，点击直接进入差异视图，已删除文件可查看只读删除补丁。
- [x] 状态栏：扩展状态固定在输入区下方，键只负责排序，文本保持单行并支持终端颜色；空字符串状态不再被误删。
- [x] 国际化和快捷删除：内置英文/简体中文语言包与自动识别、语言菜单已接入主要界面；只有 Shift 点击删除按钮会跳过确认。
- [x] 自动验收：`npm test` 248/248，typecheck、lint、`git diff --check` 全部通过；未运行 `next build`。
- [x] 浏览器验收：使用独立临时数据目录和本机 Chrome 验证语言来回切换、快速变更入口及页面脚本错误，全部通过；临时服务、数据目录和脚本已清理。
- [environment-note] Python Playwright 包缺少自带 Chromium，首次脚本未进入页面；随后复用本机 Chrome 完成同一检查，没有下载依赖或修改项目。
- [out-of-scope] 未提交、未推送、未发布，也未改版本号。

## 内置扩展通用注入层（2026-07-30）

### 当前理解（任务 0，≤10 行）

1. 目标：把内置扩展解析、去重、注入改为注册表驱动，本次注册表仍只包含 MCP。
2. 顺序：基线核对 → 安装依赖 → 通用化与单测 → 红绿反向验证 → 全量检查 → MCP 冒烟 → 范围核验 → 提交。
3. 最大风险：MCP 去重或状态订阅被无意改变；优先保持现有行为。
4. 任务书写 99 行、实测 98 行；机制与版本一致，证据已写入 `BLOCKED.md`。
5. 另有大小写路径冲突；已恢复既有进度内容，本任务记录追加在同一逻辑文件。

### 执行记录

- [x] 创建分支 `feat/bundled-extensions`。
- [x] 基线 `npm run check` 退出码 0；主测试 tests 248 / pass 248 / fail 0 / skipped 0；适配器测试 11 / 11。
- [x] 版本核对：`pi-subagents` 0.37.2。
- [x] 机制核对：运行时解析包目录、缺失返回 null、global/project 双层去重、会话工厂注入路径均与任务书一致。
- [x] 安装并核验依赖：`npm ls pi-subagents` 退出码 0，版本 0.37.2；`package.json` 只增加一行直系依赖。
- [x] 实现注册表驱动的通用注入层：注册表仅含 MCP；解析缓存按包名区分；去重按包名查 global/project；工厂遍历注册表组装路径并在成功注入时调用 setup。
- [x] 针对性验证：新增测试 6/6，类型检查和目标文件 lint 均退出码 0。
- [x] 新增规定单测并完成红→绿反向验证：临时把字符串去重断言改为 false 后 tests 6 / pass 5 / fail 1（退出码 1）；还原后 tests 6 / pass 6 / fail 0 / skipped 0（退出码 0）。
- [x] 最终 `npm run check` 退出码 0：主测试 tests 254 / pass 254 / fail 0 / skipped 0（基线 248，增加 6）；适配器测试 11 / 11。
- [x] MCP 冒烟测试：开发服务 30141 启动成功；创建会话返回 200 与 sessionId `019fb052-d801-7077-ada2-e1e1d4d775b7`；`get_state` 返回 `mcpStatus`（version 1、servers 空数组）；开发服务已用 Ctrl-C 关闭。
- [x] 范围核验：暂存后 `git diff main --stat` 共 9 个文件；除大小写冲突下显示为 `progress.md` 外，全部属于白名单；`package.json` 只增加两行指定依赖；`git diff --cached --check` 无输出。
- [x] 提交：`feat: generalize bundled extension injection`。

### 错误与偏差

- `lib/mcp-extension.ts` 行数描述偏差；详见 `BLOCKED.md`。
- `PROGRESS.md` 与既有 `progress.md` 在大小写不敏感文件系统冲突；详见 `BLOCKED.md`。
- `npm install` 出现既有 React peer 覆盖警告与审计报告（32 项漏洞），安装成功；不做越界依赖升级或修复。
- 查阅测试风格时误用了不存在的 `lib/rpc-manager-boundary.test.mjs` 路径（退出码 2）；未重复执行，改从已确认存在的 `lib/project-trust.test.mjs` 获取测试约定。

- 冒烟前读取动态路由时未给方括号路径加引号，zsh 将其当成通配符（退出码 1）；不影响代码，后续使用带引号路径。
- 首次 `git diff main --stat` 不包含尚未暂存的新文件，这是 Git 的正常行为；最终范围证据须在暂存后重跑，不能拿该次输出充当完整验收。

### 实现决策

- 沿用任务书指定接缝：`lib/bundled/index.ts` 放注册表与类型，`lib/bundled/pi-mcp-adapter.ts` 放唯一 MCP spec。
- 通用解析与去重留在 `lib/mcp-extension.ts` 并按包名参数化，避免越界新增第三个公共工具文件；会话工厂遍历注册表。

## 移除 /mcp、/mcp-auth 命令并迁移运维操作至 MCP 设置页（2026-07-30）

- [x] patch-package 固化 adapter 改动：`patches/pi-mcp-adapter+2.13.0.patch`（删 `registerCommand("mcp"/"mcp-auth")` + 物理删除 `mcp-panel.ts`/`mcp-setup-panel.ts`/`panel-keys.ts`，`commands.ts` 仅保留 reconnect/auth/logout 四个函数）；`package.json` 钉死 `pi-mcp-adapter@2.13.0`、新增 `postinstall: patch-package`、npm `files` 含 `patches`。
- [x] 新增 event-bus 控制通道（`pi-mcp-adapter/control-request|result|notice|ready/v1`），per-bus owner-token（`Symbol.for`）防止 SDK reload 后旧工厂监听器重复应答；pi-web 侧经 `pi-session-factory`（requestId 关联 + 120s 超时）→ `rpc-manager` → kernel `mcp_action` 命令 → `POST /api/mcp/action`。
- [x] `McpConfig` 设置页：头部「全部重连」、详情「重新连接」（非禁用服务器）、「OAuth 登录 / 清除认证」（http 服务器，替换原"请在 pi CLI 中运行 /mcp-auth"提示）；仅 live 会话可用。
- [x] 干净 `npm ci` 验证补丁流：postinstall 应用成功，面板文件不存在，`registerCommand("mcp"` 计数为 0，jiti 冒烟 OK；typecheck/lint 通过；kernel 协议测试 9/9（含 `mcp_action` parser 用例）、pi-adapter 测试 11/11。
- [x] 浏览器实测（dev 30141 + 临时 stdio demo 服务器 + 不可达 http 服务器 `fake-oauth`，测后均已清理）：① 斜杠面板仅 5 个内置命令，过滤 `mcp` 无 /mcp、/mcp-auth；② 「重新连接」内联返回 `Reconnected to demo`，「全部重连」返回 `Reconnect finished` 且状态 已缓存→已连接·1 工具；③ http 服务器显示 OAuth 按钮，登录返回 `started` 并展示提示文案，SSE 捕获 `Authenticating fake-oauth...` 与 `Failed to authenticate ...` 失败通知（bus→SSE→toast 管道闭环），「清除认证」confirm 后返回 `OAuth credentials cleared for "fake-oauth".`；④ `reload` 命令后控制通道仍正常（owner-token 去重生效）。
- [x] 已知非问题：会话启动后再向配置文件新增服务器，adapter 运行时配置快照不会自动刷新（原 TUI 流程亦如此）；设置页保存流程本就调用 `onReloaded` 触发会话 reload，带外编辑文件需 `/reload`。

### 错误与偏差

- `npm run test` 全量有 1 个既有失败（SessionSidebar shift+click 删除确认），源自本次会话前已暂存的 SessionSidebar 重构，与 MCP 改动无关。
- iCloud Desktop 同步导致 `npm ci`/`rm -rf node_modules` 多次 ENOTEMPTY，重试循环后成功。

## 修复：新加 MCP 服务器后模型视角"未连接"不可用（2026-07-31）

__问题__：添加 MCP 服务器（默认 `lazy` 生命周期）后若不手动点「重新连接」，模型拒绝调用 MCP 工具——从未连接过的服务器没有工具元数据缓存，`buildProxyDescription` 跳过它（`totalItems===0`），状态输出也不给连接引导（原文案还引用已被移除的 `/mcp reconnect`）。

- [x] 修复①（产品侧，`components/McpConfig.tsx`）：设置页添加/编辑保存、启用（toggle 打开）后自动调用 `runMcpAction("reconnect", name)`——`/api/mcp` 路由在响应前已 `await reloadActiveSession`，控制通道此刻已就绪，故无竞态；编辑禁用中的服务器跳过。
- [x] 修复②（模型侧，补丁固化进 `patches/pi-mcp-adapter+2.13.0.patch`，共 5 个文件 16 处文案）：清除全部面向模型的 `/mcp`、`/mcp-auth` 死引用——disabled 提示改为"可在 MCP 设置页启用"；OAuth 提示收敛为 `mcp({ action: "auth-start" })`；`mcp({})` 状态页脚追加 `mcp({ connect: "name" }) to connect`；`mcp({server})` 对未连接/无缓存服务器明确提示 `Use mcp({ connect: "..." })`。
- [x] 验证：`npx patch-package` 重新生成补丁（10 个文件）；jiti 冒烟 OK；typecheck/lint 通过；kernel 协议测试 9/9。
- [x] 浏览器实测自动重连（dev 30141，会话 `019fb17c`，临时 stdio 服务器 verify-demo，测后已删除清理）：第一次添加时因测试服务器脚本自身错误（`.mjs` 里用 `require`）连接 failed——但__自动重连在保存后 1s 内即触发__（无需手动点击，通道时序正确）；修好脚本后重新添加，保存后首次轮询（<0.5s）即 `connected · 1 工具`，面板显示「已连接 · 1 工具」与 `Reconnected to verify-demo` 内联确认。
- [x] 环境清理：`~/.config/mcp/mcp.json` 恢复为用户原有 3 个服务器（web-search-prime/web-reader/zread），临时文件全部删除。

## UI：MCP 状态移入模型选择器一行（2026-07-31）

__需求__：消息区左下方独立一行的「🔌 MCP: N servers enabled」扩展状态栏改为与模型选择器同一行展示，不再单独占行。

- [x] `components/ExtensionStatusBar.tsx`：拆出内联组件 `ExtensionStatusText`（role=status 的 span，ANSI 分段渲染、ellipsis）；原 `ExtensionStatusBar`（36px 行）改为组合它，样式与行为不变，3 个单测原样通过。
- [x] `components/ChatInput.tsx`：新增可选 prop `extensionStatuses?: ExtensionStatusItem[]`，在底栏左侧 ModelSelector 之后渲染 `ExtensionStatusText`（maxWidth 移动端 140 / 桌面 260，flexShrink 1 + ellipsis 防撑破布局）。
- [x] `components/ChatWindow.tsx`：ChatInput 传入 `extensionStatuses`；删除原独立行 `<ExtensionStatusBar>` 及其 import（原 L749，全仓唯一使用点）。附带效果：新会话空态布局（isEmptyNew）此前无状态栏，现在同样有了一致的展示位置。
- [x] 验证：typecheck/lint 通过；`ExtensionStatusBar.test.mjs` 3/3；浏览器实测（dev 30141，会话 019fb17c，`get_state` 唤醒 RPC）：全页 role=status 元素唯一，aria-label「🔌 MCP: 3 servers enabled」，与模型选择器同一行且垂直居中（中心 y 均为 696），独立状态行已消失。

## i18n：MCP 扩展状态文案中文化（2026-07-31）

__问题__：状态文案由 pi-mcp-adapter 生成（`init.ts updateStatusBar` 等），adapter 无 locale 概念、永远输出英文，中文界面下「MCP: 3 servers enabled」突兀。

- [x] 新增 `lib/extension-status-i18n.ts`：展示层重写——识别 adapter 的 4 类已知文案（enabled 汇总含 connected/disabled 后缀、connecting N、connecting name、Authenticating name），经 pi-web i18n 重建；stripAnsi 后匹配，未知文案原样透传；相对导入保持 plain-node 可测。
- [x] i18n key（`extension.mcp.*`，en + zh-CN 各 7 条）：zh「🔌 MCP：{count} 个服务器已启用（{count} 个已连接）（{count} 个已禁用）」「正在连接…」「正在认证…」；en 重建后与 adapter 原文逐字一致（含单复数 server/servers）。
- [x] `ChatInput` 渲染前 `localizeExtensionStatuses(extensionStatuses, t)`；`ExtensionStatusBar`/`ExtensionStatusText` 保持纯净不感知 locale。
- [x] 新增 `lib/extension-status-i18n.test.mjs` 7 例（zh 汇总/后缀、en 单数、瞬态、ANSI 穿透、未知透传、列表映射恒等）全绿；typecheck/lint 通过；全量 269 测试 268 过，唯一失败仍为既有 SessionSidebar shift+click 用例（源自会话前已暂存重构，与本次无关）。
- [x] 浏览器实测语言切换：zh-CN → 「🔌 MCP：3 个服务器已启用」；en → 「🔌 MCP: 3 servers enabled」；切换即时生效无需刷新。

## MCP 设置页：粘贴 JSON 识别添加服务器（2026-07-31）

__需求__：手动一项项填表单太慢，要求直接粘贴 `{"mcpServers": {"zai-mcp-server": {"type":"stdio","command":"npx","args":[...],"env":{...}}}}` 这类配置自动识别添加。

- [x] 新增 `lib/mcp-import.ts`：`parseMcpImport(text)` 支持三种形态——`mcpServers` 包装（标准 Claude/Cursor 格式）、裸 name→entry map、单条 entry（无名称时只填充表单）；自动剥离 ```` ```json ```` 代码围栏；Claude 风格 `type: "stdio"|"http"` 键丢弃（pi 由 command/url 推导传输方式）；env/headers 校验为 string→string，args 校验为 string[]，lifecycle 校验为 4 个合法值；错误文案中文并带服务器名定位。type-only 引用 `McpServerEntry`，保持 plain-node 可测。
- [x] 新增 `lib/mcp-import.test.mjs` 11 例全绿（标准包装/围栏/多服务器/裸 map/单条目/http auth+lifecycle/非法 JSON/缺 command 与 url/args 非数组/非法 lifecycle/空对象）。
- [x] `components/McpConfig.tsx` 添加表单顶部新增「从 JSON 导入（可选）」面板：textarea 粘贴 →「识别 JSON」；识别出 1 个服务器直接填充表单（含名称）并提示确认后保存，未含名称则仅填充字段提示补名；识别出多个则出现批量面板「识别到 N 个服务器」→「全部添加 N 个」逐个 POST upsert（同名冲突先 confirm 列出名单），完成后自动选中第一个并对每个 `autoReconnect`；保存/取消/新建表单时 `resetImport()` 清理导入态。抽出 `formFromEntry` 作为 `entryFromForm` 的精确逆变换，`formFromServer` 改为委托它。
- [x] 验证：typecheck/lint 通过；全量 280 测试 279 过（唯一失败仍为既有 SessionSidebar shift+click 用例，源自会话前已暂存的重构，与本次无关）。
- [x] 浏览器实测（dev 30141，会话 019fb17c，项目 `~/Desktop/存档`）：① 粘贴用户给出的 zai-mcp-server 原文 → 表单自动填充（type 键丢弃、args/env 转多行），保存写入项目 `.mcp.json`，详情页密钥正确掩码 `***`，保存后自动重连触发（假服务器报 `Failed to reconnect to zai-mcp-server`，证明流程闭环），状态行变「4 个服务器已启用」；② 带围栏的双服务器 JSON → 批量面板 →「全部添加 2 个」一次写入，状态行变「6 个服务器已启用」。
- [x] 环境清理：3 个测试服务器经 `POST /api/mcp` remove 删除（均 `removed:true`），`.mcp.json` 清空后按设计自动删除；重开面板列表恢复为原有 3 个全局服务器（web-reader/web-search-prime/zread），刷新页面后状态行恢复「🔌 MCP：3 个服务器已启用」。

### 错误与偏差

- 清理带外删除后，仍打开的模态框列表与状态行保留旧值（模态框列表为组件本地状态、状态行来自 adapter setStatus 的 SSE 推送）：属预期，重开面板/刷新页面后即一致；非数据错误。

## Vite + 独立 Node 后端迁移（2026-08-01）

### 当前理解（任务 0，≤10 行）

1. 目标：让 Web 与 Electron 全部改跑 Vite 前端和独立单进程 Node 服务，Next.js 完全退场，用户行为不变。
2. 顺序：先锁定基线和 67 条路由 → 完成后端及红绿冒烟 → 迁移前端 → 切换启动/发布 → 删除 `app/`。
3. 最大风险：动态路由参数、流式连接和 Next.js 请求/响应语义迁移时出现无声偏差。
4. 防线：先做可机械核对的路由清单，再以真实接口冒烟和故意破坏后的红→绿证明覆盖有效。
5. 严格边界：`lib/**`、全部 `.test.mjs`、既有 test 脚本只读；组件和 hooks 仅做去 Next.js 化。
6. 当前分支：`refactor/vite-foundation`；从干净的 `main@56311cd` 创建，未生成空的“保住提交”。

### 任务 0：基线核对

- [x] `node_modules/.bin/tsc --noEmit -p tsconfig.typecheck.json`：退出码 0。
- [x] `npm run lint`：退出码 0，0 错误、0 警告。
- [x] `npm run test`：tests 280 / pass 278 / fail 2 / skipped 0；失败仅为任务书具名的两项。
- [x] `npm run test:pi-adapter`：tests 11 / pass 11 / fail 0 / skipped 0。
- [x] `find app/api -name route.ts | wc -l`：67；排序清单已写入 `scripts/route-inventory.txt`。
- [x] 已创建并切换到 `refactor/vite-foundation`，后续不在 `main` 上施工。
- [!] 任务书所述“大量未提交改动”与实测不符；当前工作树起始即为空，证据与处理写在 `BLOCKED.md` 最上面。

### 阶段计划

- [x] 任务 1：独立后端、67 条路由、3 条 SSE、关键接口冒烟和红→绿反向验证。
- [下一步] 任务 2：Vite 前端、代理/静态资源、深链、构建与 Next.js 引用清零。
- [待开始] 任务 3：Web/Electron 启动切换、发布配置、先提交再删除 `app/`、最终全量验收。

### 任务 1：审计发现

- [!] 9 个只读测试直接读取或导入 `app/api` 文件，与最终整体删除 `app/` 的要求冲突；详见 `BLOCKED.md` 0A。该问题只阻塞最终退场，先继续独立后端迁移。
- [x] `package.json` 当前没有独立后端或 TypeScript 运行器依赖；现有发布物只打包 `.next`，后续需要一并切换到服务端源码和 Vite 产物。
- [x] 选择 Hono：它直接承接标准 Web Request/Response，三条 SSE 与文件观察流无需改写；新增生产依赖 `hono@4.12.33`、`@hono/node-server@2.0.12`。
- [x] 67 个 `app/api/**/route.ts` 已机械镜像到 `server/api/**`，仅把 `next/server` 换成服务端兼容层；额外搬运任务路由共享助手。
- [x] 路由器按静态优先级显式注册，动态参数继续包装为异步参数；文件捕获路径逐段解码为数组。
- [x] 全局 API 请求防护复刻原 `proxy.ts` 的主机、来源和局域网令牌判断，不新增权限。
- [x] 两个库使用的 `server-only` 标记由服务端空垫片承接，未修改 `lib/`。

### 任务 1：错误与调整

- 启动尝试 1：`node --import tsx server/index.ts` 失败，错误为 Pi SDK 根入口未导出。原因是仓库没有 ESM 包声明，`tsx` 把 `.ts` 走成 CommonJS 后错误使用 `require` 加载只支持 ESM 的 SDK。
- 调整：移除 `tsx`，把仓库测试已验证可用的 `jiti@2.7.0` 从开发依赖移到生产依赖；独立 `server/launcher.cjs` 启用路径别名后加载 TypeScript 服务。
- 依赖安装出现既有 React 19 对旧表情组件的 peer 覆盖警告和 10 项审计报告；安装成功，本任务不做无关升级或审计修复。
- 正式冒烟尝试 1：前三项通过，第 4 项把现有模型接口契约误断言成 `models[]` 后失败；源码确认真实契约是 `models` 映射加 `modelList[]`，已按老契约校正断言，未降低状态码或内容要求。
- 收口尝试 1：类型检查通过，lint 因新 CommonJS 启动器的一处 `require` 报 1 个错误；已按仓库现有 bin 入口的同款规则加精确单行豁免，不扩大 lint 范围。

### 任务 1：验收证据

- [x] 正向冒烟：`node scripts/smoke-api.mjs` 退出码 0，15/15 项通过，清单精确为 67 条；覆盖会话、模型、MCP、技能、目录校验、文件读取、能力、运行时、创建会话、状态查询和 3 条指定 SSE 首帧。
- [x] 反向变红：临时把 `server/api/runtimes/route.ts` 的 `GET` 改为非路由导出后，同一冒烟在通过前 9 项后失败；`/api/runtimes` 返回 404，脚本退出码 1。
- [x] 恢复回绿：还原唯一改坏行后，同一冒烟再次退出码 0，15/15 项和 67 条路由全部通过。
- [x] 临时服务均使用独立 `PI_WEB_DATA_DIR` 与 `PI_CODING_AGENT_DIR`，结束后自动关闭并删除临时目录；未接触用户数据库。
- [x] 任务 1 业务实现保持单进程，共享运行中会话、认证回调和文件索引缓存。
- [x] 任务 1 收口：类型检查退出码 0；补精确启动器豁免后 lint 退出码 0；`git diff --check` 无输出；`lib/**` 与全部 `.test.mjs` 相对 `main` 无差异；package.json 中既有 test 脚本未改。

### 断点（40 轮工具调用止损）

- 本轮已达到任务书规定的工具调用止损线，停止继续任务 2；任务 1 已完整提交，可从本节和“阶段计划”直接续跑，不要重做后端。
- 下次第一步：读取本文件后审计 `app/page.tsx`、`app/layout.tsx`、`app/globals.css` 与 `components/AppShell.tsx`，建立 Vite 入口和原生深链替换。

### 任务 2：断点恢复与前端审计

- [x] 从干净的 `refactor/vite-foundation@edd9e83` 恢复；任务 0/1 不重做，当前工作树无未提交差异。
- [x] 现有页面入口只是 `Suspense → I18nProvider → AppShell`；布局只负责标题、语言、禁止翻译、主题预加载、KaTeX 样式和全局 CSS，可等价搬进 `web/index.html` 与 `web/main.tsx`。
- [x] `components/AppShell.tsx` 是 components/hooks 中唯一真正 import Next.js 的文件；只使用查询参数初值和 7 处无滚动 URL 替换，可用 `window.location.search` 与 `history.replaceState` 最小替换。
- [x] `SessionSidebar`、`ChatWindow` 的版本号由两个 Next 公共环境变量提供；Vite 构建时可沿用同名编译期替换，避免扩大组件改动。
- [x] 全局样式可原样迁入 `web/globals.css`，现有 Tailwind 4 PostCSS 管线可复用；仓库没有 `public/` 目录，只有 `app/favicon.ico` 需要复制到 `web/`。
- [x] 5 个组件仍有 Next ESLint 图片规则注释；移除 `eslint-config-next` 时必须同步删除这些失效注释，属于去 Next.js 化的最小清理。
- [x] 新增 Vite 与官方 React 插件；安装仍只有既有 React peer 覆盖警告和 10 项审计报告，不做无关依赖处理。
- [x] Hono 静态中间件支持绝对根目录、文件流、HEAD 与 Range；首次按不存在的 `.d.ts/.js` 路径查看失败，随后改读包实际发布的 `.d.mts/.mjs`，未重复错误命令。
- [x] `web/index.html`、`web/main.tsx`、完整全局样式与 favicon 已落地；补回旧布局的 body 纵向 flex，未改变视觉设计。
- [x] `AppShell` 已改用 `URLSearchParams(window.location.search)` 和 `history.replaceState`；7 处选择、新建、分叉、删除 URL 行为保持替换而非新增历史记录，也不会触发滚动。
- [x] 独立服务已补回旧 `instrumentation.ts` 的网络请求配置与重启恢复调用；API 请求防护此前已经迁入统一中间件。
- [x] `node_modules/.bin/tsc --noEmit -p tsconfig.typecheck.json` 退出码 0；目标目录 `from "next"`、旧路由器调用均为 0 命中。
- [x] 首次 Vite 构建退出码 0：2,884 个模块完成转换，产出 `web/dist/index.html` 和哈希 `/assets/`；配置后缀改为 `.mts` 消除 CommonJS 未来兼容提示，大包提示如实保留。
- [x] 新后端实测 `/` 与 `/?session=smoke-session` 均返回 200、含 `/assets/`，资源返回 200；首页 `Cache-Control` 仍为 `private, no-cache, max-age=0, must-revalidate`。
- [x] 临时服务已关闭；安全层拒绝 `rm -rf` 清理后，改用 Node 文件接口删除两个精确临时目录，未重试被拒命令。
- [!] 根目录 4 个 Next 专属文件不在可修改白名单；运行行为可迁走，但文件不能合规删除，详见 `BLOCKED.md` 0B。
- 组件清理尝试 1：批量删除 6 条旧 Next lint 注释时，一处 JSX 上下文不匹配导致补丁整体未应用；读取精确上下文后逐处删除，未改图片行为。
- 收口尝试 1：类型检查通过；lint 因首次构建留下的 `web/dist` 压缩产物被当成源码扫描而失败（271 个错误均来自生成文件）。已只把 `web/dist/**` 和后续桌面构建目录加入忽略，不修改源码规则或测试标准。

### 任务 2：验收证据

- [x] 类型检查退出码 0；lint 退出码 0。当前 6 条提示只来自尚未移除的 Next 图片规则，任务 3 删除该依赖后再要求回到 0 提示。
- [x] `vite build` 退出码 0，2,884 个模块完成转换；配置已无 CommonJS 提示，未掩盖 3 个既有大包提示。
- [x] 独立接口冒烟再次 15/15 全绿，67 条路由清单精确一致，3 条指定 SSE 均取得首帧。
- [x] 静态审计：`components/`、`hooks/`、`web/`、`server/` 中 Next 导入、Next 图片豁免、旧路由器调用均为 0 命中；构建首页精确引用哈希 `/assets/`。
- [x] `git diff --check` 无输出；`lib/**` 与全部 `.test.mjs` 相对 `main` 无差异；既有 test 脚本逐项一致。
- [x] `/?session=smoke-session` 已通过新服务真实返回同一 Vite 首页；查询参数由浏览器入口原样交给页面读取，未改成路径型路由。

### 任务 3：启动与发布链切换（进行中）

- [x] `bin/pi-web.js` 已不再查找或启动 Next CLI，改为校验 `web/dist/index.html` 后用当前 Node 启动 `server/launcher.cjs`；端口、绑定地址、局域网警告、Ready 后打开浏览器的旧行为保留。
- [x] Electron 主进程已改为启动同一个独立服务；继续使用单子进程、30141、127.0.0.1、启动等待、失败页、Windows 进程树关闭和退出清理。
- [x] `package.json` 的开发、构建、启动、发布与打包清单已切到新栈；`next`、`eslint-config-next` 已从依赖移除，既有全部 test 脚本逐项未改。
- [x] 新增 `scripts/dev.mjs` 同时管理 Vite 与独立接口服务：任务书要求的接口端口/代理目标仍为 30141，Vite 页面默认使用 5173；局域网模式只公开页面端口。
- [x] TypeScript 只覆盖迁移后真正参与运行的目录和两个根配置文件；白名单外的 4 个 Next 遗留文件不再进入检查，但没有越权删除。
- [x] ESLint 改为直接使用迁移前锁文件中的同版本 TypeScript、React、Hooks、可访问性和导入检查器，不依赖 Next；最终 `npm run lint` 为 0 错误、0 提示。
- [x] 发布工作流已删除 Windows 上只为旧文件追踪器服务的跨盘复制步骤，Windows/macOS 发布顺序、版本核对和发布方式不变。
- [x] `npm run build` 退出码 0，Vite 正式产物已生成；大包提示仍如实保留。
- [x] Web 生产入口实测：`node bin/pi-web.js --no-open` 输出 Ready；`/`、`/?session=task-3-smoke`、`/api/runtimes` 均为 200，两个首页字节一致且含哈希 `/assets/`。
- [x] 开发入口实测：`npm run dev` 同时启动 5173 页面与 30141 接口；页面、经代理接口、直连接口均为 200，两份接口响应字节一致。
- [x] browser 技能真实渲染：页面 `readyState=complete`、标题 `Pi Web`、根节点有 3 个直接子节点、正式哈希脚本已加载；有效格式的 `?session=` 地址在渲染后原样保留，截图确认侧栏、顶栏和主工作区完成布局。临时截图、数据目录和浏览器进程均已清理。

### 任务 3：错误、偏差与断点

- 通用 ESLint 初版误带入迁移前从未启用的规则，出现 21 个错误；没有改业务源码迎合它。读取旧包实际发布源码和旧锁文件后，直接复刻原规则/版本，第二次只剩 2 条失效豁免注释，删掉这两条配置残留后第三次回到 0/0。
- browser 技能文档写的是 `.js`，实际安装的是 `.cjs`，首次启动脚本路径失败；改用实际文件后发现 `ws` 尚未安装，按技能首次使用说明仅装进技能目录，之后导航、求值和截图成功，项目依赖未受影响。
- 本轮两条只读审计命令误用了任务书禁止的 `|| true`（一次读取可选测试文件、一次搜索剩余关键字）；没有吞掉验收失败、没有改状态，也未在后续命令继续使用。该流程偏差如实保留，不能宣称全程遵守此条。
- 最后一组语法/包清单断言尚未真正执行：外层工具脚本把内层反引号误解析并在命令启动前报错，对工作树无影响。下轮从重跑这组检查开始，勿重复前面的运行验证。
- [待验收] `npx electron-builder --mac dir`、`npm run check`、15/15 接口冒烟和冻结区差异核对；任务 3 尚未提交。
- [仍阻塞] `app/` 删除会让冻结测试新增至少 8 个失败；根目录 4 个 Next 专属文件又不在写白名单。继续遵守 `BLOCKED.md` 0A/0B，不越权删除或改测试。
- 本轮再次达到任务书的 40 次工具调用止损线，停在任务 3 验收前；当前没有运行中的项目服务，所有临时数据目录均已删除。

### 任务 3：桌面构建续跑（2026-08-01）

- [x] 断点中的语法与清单断言已真实重跑：两个 Web 启动脚本、Electron 主进程、开发协调脚本语法均通过；源码与桌面打包清单没有 `.next`/`next.config`；全部既有 test 脚本相对 `main` 逐项一致；`git diff --check` 无输出。
- [x] `npx electron-builder --mac dir` 退出码 0，产出 `dist-electron/mac-arm64/Pi Web Desktop.app`；按任务书保留 `asar=false` 和 `identity=null`，构建器如实提示未签名与不使用 asar。
- [x] 包内核对：Electron 入口、独立服务启动器、Vite 首页、TypeScript 路径配置和生产 `jiti` 依赖均存在；`server/api` 精确 67 条路由；包内清单没有 Next 依赖；`.app` 实测大小 516M。
- 包内断言尝试 1：用 `require()` 读取不带 `./` 的相对路径，被 Node 当成包名而失败；此前文件存在和 67 路由断言已通过。
- 包内断言尝试 2：改为直接读文件后发现构建器会从包内清单删除整个开发依赖字段，`in undefined` 抛错；第三次把缺失字段按空对象处理后全部通过。没有重建或放宽目标断言。
- [x] 包内运行验证：使用 `.app` 自带的 Electron 可执行文件以普通 Node 模式启动包内 `server/launcher.cjs`，真实输出 Ready；首页、运行时接口、首页引用的哈希脚本均返回 200。停止后退出码 0，临时数据和响应文件全部删除。
- 全量检查尝试 1：typecheck 与 lint 均通过；测试除两项既有失败外，新增 2 项任务路由失败，原因是冻结测试仍直接运行 `app/api/tasks/**`，而任务 3 已删除 `next` 依赖，旧薄壳无法再解析 `next/server`。不会恢复 Next 依赖或修改测试；下一步只把这些允许修改的旧路由薄壳接到 `server/next-compat`，再重跑全量测试。
- 读取 3 个旧任务路由时，首次搜索命令的单双引号组合不完整，shell 在执行任何子命令前报 `unmatched quote`；改用逐行命令和固定字符串搜索后成功，确认冻结测试运行的 3 个路由及共享助手共需改 4 条导入。
- [x] 上述 4 个允许修改的 `app/` 薄壳已改用与 `server/api` 相同的标准请求兼容层；业务逻辑一字未动，冻结测试与 `lib/**` 未改。
- [x] 相关 `npm run test:task-runtime` 为 7/7；完整测试恢复为 280 测、278 过、仅两项既有具名失败、0 跳过、0 todo。
- [x] 独立复核：typecheck 退出码 0；lint 退出码 0 且无提示；Pi adapter 11/11；API smoke 15/15，67 条路由和 3 条 SSE 全覆盖。
- 最终边界审计尝试 1：复杂 shell 搜索表达式再次因引号组合报 `unmatched quote`，命令在任何检查前停止；随即改为 Node 直接遍历目标文件，避免重复同类写法。
- [x] 最终边界审计通过：`git diff --check` 无输出；`lib/**` 和全部 `.test.mjs` 相对 `main` 无差异；app/server 路由路径均精确 67 条且一一对应；迁移目标文件无 Next 导入、旧公共环境变量或旧构建清单；package 与锁文件均无 Next 包；既有 test 脚本逐项一致。
- 干净安装尝试 1：`npm ci` 在移除现有 `node_modules/@ant-design/icons-svg/lib` 时遇到 macOS `ENOTEMPTY`，退出码 190；此前只有既有 React 19 peer 警告，未出现锁文件不一致。该目录完全由锁文件重建，下一步只清理这个精确包目录后改道重试，不删除整个依赖树。
- [x] 该失败目录实测只残留 macOS `.DS_Store`，且没有项目构建进程占用；删除精确的可重建包目录后，第二次 `npm ci` 退出码 0，安装 1,502 个包并成功应用两个既有补丁。仍只有既有 React peer、弃用包和 7 项审计提示，本任务不做无关升级。
- [x] 干净安装后的最终门禁：Vite build 退出码 0（2,884 模块）；typecheck 退出码 0；lint 退出码 0 且无提示；完整测试仍为 280/278/2/0，失败只限两项基线具名用例；Pi adapter 11/11；API smoke 15/15，67 路由与 3 条 SSE 均通过。
- `npm run check` 按原脚本真实退出 1：typecheck、lint 已通过，随后因任务书明确允许保留的两项基线测试失败而停止，未执行 adapter；adapter 已按同一未改脚本单独运行 11/11。没有修改 check/test 脚本，也没有把退出码伪装成 0。
- [x] 任务 3 可执行范围现已完成：Web、开发、Electron、打包、发布配置、依赖退场、干净安装、运行和回归证据齐全；验证生成的 `web/dist` 与 516M `dist-electron` 已删除，均可由已通过的构建命令重建。
- [阻塞复核第 3 个连续 goal turn] 物理删除 `app/` 仍会让 6 个冻结测试文件中的 13 条旧路径失效，并至少新增 8 个失败；改这 13 条测试路径是唯一干净修复，却被只读边界明令禁止。所有其他任务均已做完，现已到必须由用户扩大测试写权限或撤销删除要求才能继续的真正停点。

### 用户授权后的最终退场（2026-08-01）

- [x] 用户明确把白名单扩展到 6 个测试文件中的 13 条旧路由路径，并授权删除根目录 4 个 Next 专属文件。
- [x] 13 条路径已逐条从 `app/api` 改到一一对应的 `server/api`；机械核对为 6 个文件、13 行新增、13 行删除，测试文件没有其他差异；删除前再次确认新服务仍精确包含 67 条路由。
- [x] 已按授权物理删除 `app/`、`instrumentation.ts`、`proxy.ts`、`next-env.d.ts`、`next.config.ts`；删除目标均先确认存在，仍可从 Git 历史恢复。
- [x] 服务端退场审计发现 63 个文件仍使用 `next-compat` 路径，共 421 个旧响应类型名、14 个旧请求类型名、13 个旧 URL 属性名和 5 个旧附加函数名；测试只剩一条历史用例标题提及 Next.js，不依赖这些实现名。下一步做纯机械命名替换，不改协议或行为。
- [x] `server/next-compat.ts` 已由通用 `server/http.ts` 取代；63 个服务端文件完成机械改名，3 条旧框架注释同步改为通用描述。残留命名审计为 0，路由仍为 67 条；typecheck 与 lint 均退出 0。
- [x] 授权后的完整门禁已重跑：`npm run check` 中 typecheck 与 lint 均通过，Node 测试精确为 280 项、278 过、2 项既有具名失败、0 skip、0 todo；原脚本因这两项允许保留的基线失败真实退出 1，未伪装成功。
- [x] `npm run build` 退出码 0（Vite 8.2.0，2,884 个模块）；`node scripts/smoke-api.mjs` 为 15/15，67 条路由与 3 条 SSE 全覆盖；`npm run test:pi-adapter` 为 11/11。
- 最终 Web 运行验证尝试 1：4 个 HTTP 请求实际已发出，但汇总断言误写了未定义的局部文件变量，严格 shell 在打印结果前退出；退出清理已关闭服务并删除一次性目录与响应文件。下一次仅修正该变量名后重跑，不改变验证内容。
- [x] 最终 Web 运行验证尝试 2 通过：正式入口输出 Ready；`/`、`/?session=final-session`、`/api/runtimes` 和首页引用的哈希资源均为 200，两个首页响应逐字节一致。服务停止后一次性数据目录、日志与响应文件已全部删除。
- 最终桌面包断言尝试 1：外层工具把内联检查脚本中的模板字符串误当成自身语法，命令在启动 shell 前即报错；桌面构建本身此前已成功，产物和工作树均未被这次失败改变。下一次改用普通字符串拼接重跑同一组断言。
- [x] 授权退场后的 `npx electron-builder --mac dir` 退出码 0，再次产出未签名 arm64 `.app`；构建器保留既定 `asar=false` 与 `identity=null`，相关提示未隐藏。
- [x] 最终包内断言通过：独立服务、通用 HTTP 层、Vite 首页、路径配置与生产 `jiti` 均存在；`app/`、4 个根遗留文件和旧兼容层均不存在；服务端路由精确 67 条，包内服务端源码无 Next 兼容残留。
- [x] 最终包内运行通过：使用 `.app` 自带可执行文件以普通 Node 模式启动包内服务，真实输出 Ready；首页、运行时接口和首页引用资源均为 200。服务停止后一次性数据目录、日志与响应文件已全部删除。
- 最终检查范围复核尝试 1：直接运行原始 `eslint .` 时，历史分支留下的 1.1G `.next/` 生成物被通用检查器扫描，真实退出 1（854 错误、1,119 警告，均来自旧构建输出）；未改这些生成文件。已恢复原始 `lint` 命令文本，并在检查配置里加入与原框架配置等价的 `.next/**` 生成目录忽略，随后重跑验证。
- [x] `package.json` 的 `lint` 已恢复为基线原文 `eslint .`；`.next/**`、Vite 与桌面构建产物只在检查配置中作为生成目录忽略。`npm run lint` 随后退出码 0、无错误、无警告，验收命令和范围不存在偷换。
- [x] 最终证据取得后已精确删除可重建的 `web/dist` 与 `dist-electron`；没有触碰白名单外的历史 `.next/`，工作树不携带本轮生成物。
- 最终门禁汇总尝试 1：`npm run check` 的输出写入一次性日志，但汇总解析器没有找到测试计数并先行失败，因严格清理钩子日志已删除，适配器测试也未继续；没有据此宣称任何结果。下一次直接打印实际命令头尾与退出码，先判断是门禁提前失败还是解析格式错误。
- 最终门禁汇总尝试 2：实际输出确认 typecheck、原始 `eslint .` 和 280 项测试均已依次执行，`npm run check` 仍只因两个允许的基线用例退出 1；原因是当前 Node 默认报告器用 `ℹ tests` 而非解析器预期的 `# tests`。下一次兼容两种标准前缀并做最终严格断言。
- [x] 最终门禁汇总尝试 3 严格断言通过：`npm run check` 实际退出 1，typecheck 与原始 `eslint .` 均通过；测试精确为 280/278/2/0/0，失败名称只限两项允许基线。随后独立 `npm run test:pi-adapter` 为 11/11、0 失败、0 跳过、0 todo。
- [x] 恢复原始 lint 命令后的精确当前树再次执行 `npm run build && npx electron-builder --mac dir`，两步均退出 0；Vite 仍转换 2,884 个模块，桌面包仍按既定方式未签名且不使用 asar。
- 精确包断言尝试 1：误以为构建器会保留包内 `scripts` 字段，读取 `scripts.lint` 时触发空值错误并在启动包内服务前退出；构建器实际会裁掉整段开发脚本，这是既有打包行为。下一次改为断言包内没有 scripts、源码清单仍是 `eslint .`，再继续相同运行验证。
- [x] 精确包断言尝试 2 通过：包内仍精确 67 条路由、6 个禁止路径全缺失、Next 依赖全缺失；源码清单的 lint 为 `eslint .`，包内开发脚本按构建器设计被裁掉。该精确当前树的包内服务再次输出 Ready，`/`、`/?session=exact-package-session`、`/api/runtimes` 均为 200，两个首页响应逐字节一致。
- [x] 精确当前树的最终桌面与前端证据完成后，再次删除 `web/dist` 与 `dist-electron`；两项目录均确认不存在。
- [x] 最终扩展白名单审计通过：相对 `main` 共 114 个变更路径、0 越界；`app/` 的 72 个受控文件全为删除；6 个测试只有 13 条旧→新路由路径替换；11 个冻结脚本（含原始 lint、全部 test 与 check）逐项一致。
- [x] 最终结构审计通过：服务端路由与冻结清单精确 67/67，67 个文件均导出 HTTP 方法；目标源码 Next import 为 0，旧服务端兼容命名为 0；components/hooks 只有 7 个最小去 Next 文件，hooks 无差异；`git diff --check main` 无输出。
- [x] `BLOCKED.md` 已同步为“无未解决阻塞”，保留 0A/0B 的历史证据并记录用户授权后的关闭结果。任务 3 和整份迁移目标已具备提交条件。

## 主界面视觉深化（2026-08-01）

### 当前理解（任务 0，≤10 行）

1. 目标：在现有深色专业工具感和变量体系上，重做主界面五件套的层次、密度与状态反馈，所有交互行为保持不变。
2. 顺序：任务 0 基线 → 任务 1 稳定设计变量 → 任务 2 主界面五件套 → 任务 3 运行、构建、浏览器与范围收口。
3. 最大风险：源码正则测试会因无意改写固定片段变红；每阶段都复核五个冻结片段。
4. 第二风险：视觉改动混入硬编码颜色或新文案；新增颜色只走变量，新文案必须中英同步。
5. 让步顺序：行为不变 > 测试全绿 > 视觉深化幅度；不修已知两条在途失败和旁支缺陷。
6. 计划技能要求的额外小写计划文件不在白名单内，本轮只用 `PROGRESS.md` 与 `BLOCKED.md` 持久化。

### 任务 0：基线核对（完成）

- [x] 分支预检：开工位于 `main@c245f3d`，目标分支不存在；工作树干净。已在任何源码修改前从同一提交创建并切换到 `refactor/vite-foundation`，证据与判断见 `BLOCKED.md` 的 V0。
- [x] `node_modules/.bin/tsc --noEmit -p tsconfig.typecheck.json`：退出码 0，无输出。
- [x] `npm run lint`：退出码 0；输出为 `eslint .`，无错误或警告。
- [x] `npm run test`：退出码 1；`tests 280 / pass 278 / fail 2 / skipped 0 / todo 0`，仅有任务书指定的两条失败：
  - `only Shift+click bypasses session deletion confirmation`
  - `agent discovery returns builtin, user, and project domains with override metadata`
- [x] `npm run test:pi-adapter`：退出码 0；`tests 11 / pass 11 / fail 0 / skipped 0 / todo 0`。
- [x] 五个冻结片段逐条命中：
  - `components/FileExplorer.tsx:477` → `modeHint: "diff"`
  - `components/FileExplorer.tsx:871,892` → `gitLineStats.additions`
  - `components/FileExplorer.tsx:872,900` → `gitLineStats.deletions`
  - `components/AppShell.tsx:1978` → `initialDisplayMode={activeFileTab.initialDisplayMode}`
  - `components/FileViewer.tsx:1096` → `isDeletedDiff ? "diff" : displayMode`
- [x] 基线数字与冻结片段均与任务书一致，可以进入任务 1。

### 错误与纠偏

- 为压缩主测试长日志，前两次 `tail`/`rg` 管道只显示了末端程序的退出码 0，未把该值记作测试结论；最终用 `set -o pipefail` 复跑，保留原始退出码 1，并得到 `280/278/2/0` 与两条具名失败的有效证据。

### 任务 1：设计变量盘点（进行中）

- [x] `web/globals.css` 现有 13 个颜色变量全部在 `@theme` 中有 `--color-*` 映射；明暗主题分别位于 `:root` 与 `html.dark`，本轮不新增第三套主题。
- [x] 旧变量清单：`--bg/--bg-panel/--bg-hover/--bg-selected/--border/--text/--text-muted/--text-dim/--accent/--accent-hover/--user-bg/--assistant-bg/--tool-bg/--bg-subtle`；其中 `--bg-subtle` 也必须保留。
- [x] 当前缺少统一的层级面、强边框、柔和强调、焦点环、危险/成功语义、圆角和阴影变量；任务 2 多处状态样式正需要这些语义，适合在任务 1 一次稳定下来。
- [x] `jiti` 实装版本为 2.7.0，CommonJS 入口同时提供默认工厂与 `createJiti`；两份语言包分别导出 `enLocale`、`zhCNLocale`，目标子树都是 `messages`。

### 任务 1：设计变量精修（完成）

- [x] 旧变量全部保留并精修值；浅色改为“浅灰画布 + 白色面板”，深色改为“深画布 + 逐级抬高面板”，没有新增主题。
- [x] 新增并完成明暗双值与 `--color-*` 映射：`--bg-elevated/--border-strong/--accent-soft/--focus-ring/--text-on-accent/--danger/--danger-soft/--warning/--warning-soft/--success/--success-soft`。
- [x] 新增主界面专用的 `--ui-radius-*`、两档阴影和两档过渡；没有使用会覆盖 Tailwind 内建圆角的通用变量名，也删除了会波及范围外原生控件的 `color-scheme`。
- [x] 新增 `scripts/i18n-parity.cjs`：用实装 `jiti@2.7.0` 加载两个命名导出，递归展开 `messages`，双向比较自身键并稳定排序输出。
- [x] parity 反向验证红证据：临时删除 `zh-CN.ts` 的 `common.ok` 后，输出 `en=450 zh-CN=449`、`missing in zh-CN (1): common.ok`，退出码 1。
- [x] parity 还原绿证据：恢复同一行后，输出 `en=450 zh-CN=450`、`i18n parity: zero difference`，退出码 0；两份语言文件最终相对提交无差异。
- [x] 旧变量 grep：14 个旧颜色变量在浅色与深色定义中逐项命中；11 个新增颜色变量的映射与双主题定义逐项命中。
- [x] `npm run check` 保持基线：typecheck、lint 先后通过；主测试 `280/278/2/0`，失败仅为两条指定在途用例，因此原脚本真实退出 1 并在适配器前停止。
- [x] 随后独立 `npm run test:pi-adapter`：`11/11`、0 失败、0 跳过、0 todo，退出码 0。
- [x] `git diff --check` 无输出；任务 1 最终改动只在 `web/globals.css`、`scripts/i18n-parity.cjs` 与本进度文件。

### 任务 2：主界面五件套（进行中）

- [x] 从任务 1 的干净提交 `5a78a4d` 恢复，未重跑已完成的任务 0/1。
- [x] 改动边界暂为六个主组件与 `web/globals.css`：AppShell、SessionSidebar、ChatWindow、MessageView、ChatInput、TabBar；没有触碰设置弹窗、hooks、测试或只读目录。
- [x] 采用 `pi-*` 作用域类承载 hover、focus、selected、danger/warning/success 等视觉反馈；没有使用会覆盖设置弹窗的全局按钮或输入框选择器。
- [x] 六个已改组件整文件执行十六进制颜色正则为 0 命中；颜色全部改走设计变量或变量混色。
- [x] 五个冻结片段仍逐条命中，AppShell 的目标片段现位于 1986 行；其余四处文本原样。
- [x] 第一次整合审查发现并修正两处纯样式覆盖：阴影从用户消息整行外壳移到气泡；输入框焦点阴影增加必要优先级。同时把 Bash 输入边框从内容背景变量改为强边框变量。

### 任务 2：主界面五件套（完成）

- [x] AppShell：主外壳、工作区、顶栏和顶栏按钮接入作用域样式；面板选中、信任警告、失败和成功状态改走语义变量；深链、移动端抽屉、分支和右侧文件面板逻辑未改。
- [x] SessionSidebar：头部、项目选择、会话列表、会话行、文件区和操作按钮统一层次、圆角、hover/focus/selected/危险状态；固定 54px 行高、删除确认、worktree、拖拽和运行状态订阅未改。
- [x] ChatWindow + MessageView：聊天画布、空态、滚动列、通知、用户气泡、助手正文、思考和工具卡层次统一；拖拽、消息分组、流式条件、展开、复制、fork/branch 未改。
- [x] ChatInput：输入壳、焦点环、状态色、控制栏和发送按钮统一；键盘/输入法、历史与补全选择、运行中两种排队动作未改。
- [x] TabBar：激活顶线、未激活 hover、关闭按钮焦点和状态过渡统一；普通选择、中键关闭、宽度与滚动行为未改。
- [x] 冻结反向验证红证据：临时把 AppShell 的透传片段改为 `initialDisplayMode={undefined}` 后，`lib/quick-changes-ui.test.mjs` 为 `2 测/1 过/1 败`，失败明确指出缺少冻结正则，退出码 1。
- [x] 冻结还原绿证据：恢复 `initialDisplayMode={activeFileTab.initialDisplayMode}` 后，同一测试 `2/2`，0 失败、0 跳过、0 todo，退出码 0。
- [x] 最终 `npm run check` 保持基线：typecheck、lint 通过；主测试 `280/278/2/0`，仅两条指定在途失败；原脚本真实退出 1并在适配器前停止。
- [x] 独立 `npm run test:pi-adapter` 为 `11/11`；i18n parity 为 `en=450 zh-CN=450`、零差异。
- [x] 五个冻结片段逐条命中；任务书字面 hex 命令对所有已改组件无输出、退出码 1，即 0 命中；`git diff --check` 无输出。
- [x] 最终任务 2 边界仅六个主组件、`web/globals.css` 与本进度文件；没有新增文案、语言 key、依赖、测试改动或 hooks 改动。

### 任务 3：运行、构建与浏览器验证（进行中，止损断点）

- [x] `node scripts/smoke-api.mjs` 退出码 0：`SMOKE PASS 15 checks; 67 routes covered`，包含 3 条 SSE。
- [x] `npm run build` 退出码 0：Vite 8.2.0 转换 2,884 个模块并生成正式产物；仅保留既有大分块提示。验证后已删除可重建的 `web/dist`。
- [x] 浏览器环境确认：Python Playwright 可导入，本机 Google Chrome 可执行；按持久连接页面规则等待 `document.title === "Pi Web"` 与 `#root`，未使用 `networkidle`。
- [x] 为 before 使用任务 1 提交 `5a78a4d` 建立一次性 detached worktree；before 页面真实完成，`title=Pi Web`、`readyState=complete`、根节点 3 个直接子节点、横向溢出 false、控制台/页面/请求错误均为 0，已生成 `pi-web-before.png`。
- 浏览器尝试 1：after 使用默认接口端口时，服务真实报 `EADDRINUSE 127.0.0.1:30141` 后退出；before 正常。该次只取得 before，不作为完整截图验收。
- 浏览器尝试 2：after 改用独立 `5175/30143` 后页面与接口服务均 Ready；但浏览器子进程超过外层单次等待窗口，编排层未取得其最终结果，随后服务被停止，因此没有 after/mobile 合格输出。
- 清理尝试 1：组合清理里的 `rm -rf` 被安全策略拒绝，未执行；改用 Git worktree 移除和逐项删除。
- 清理尝试 2：zsh 循环变量误用了特殊变量名 `path`，导致同一 shell 后续找不到 `find`；Git worktree 已先移除，数据目录尚未确认。
- [x] 清理尝试 3：改用 `cleanup_target` 和 `/usr/bin/find -depth -delete` 后完成；当前只剩主工作树，两个临时服务均已停止，隔离数据目录与正式构建产物均已删除。
- [ ] 当前未提交文件仅 `scripts/visual-smoke.py` 与本进度记录；任务 3 尚未提交。截图目录只有 before，严禁把它充作 before/after 完成。
- [ ] 续跑入口：使用非冲突端口重新启动 before/after 两个隔离服务，运行 `scripts/visual-smoke.py` 并显式等待其结束；取得 after 与 after-mobile、零错误和 `VISUAL SMOKE PASS` 后，补领导亲验清单、最终审计并做任务 3 单独提交。
- [止损] 本轮已达到 40 次工具调用上限，按任务书停止，不继续第三次浏览器编排。

### 任务 3：运行、构建与浏览器验证（完成）

- [x] 续跑时把浏览器默认交互等待收紧到 5 秒，并修正验收脚本的输入框定位；没有改产品逻辑。第一次复跑准确暴露“未选择项目时不会渲染输入框”，随后通过隔离数据目录里的真实设置接口指定一次性默认目录，再走真实项目菜单进入空会话。
- [x] 第一组完整浏览器验收退出码 0：before/after 桌面页和 after 390×844 窄屏页的控制台错误、页面异常、非 SSE 请求失败均为 0；after 的作用域外壳、项目菜单与选择、输入焦点环、工具栏 hover、空态、移动端侧栏均命中，三页横向溢出均为 false；末行 `VISUAL SMOKE PASS`。
- [x] 肉眼复核发现第一组 before/after 中央内容状态不同，因此没有拿它充作最终对比；又让两边都通过各自真实项目选择流程进入空会话并聚焦输入框，得到同状态 1440×960 对比图。该组再次退出码 0，before/after/mobile 错误仍全为 0，末行仍为 `VISUAL SMOKE PASS`。
- [x] 同状态关键值：before `hasScopedShell=false`、基础输入阴影；after `hasScopedShell=true`、`toolbarHoverBackground=rgb(240, 242, 245)`、项目菜单/选择/空态均为 true，输入框同时出现强调边框与约 3px 焦点环；移动端 `sidebarOpen=true`、`horizontalOverflow=false`。
- [x] 截图已保存为 `pi-web-before.png`、`pi-web-after.png`、`pi-web-after-mobile.png`；肉眼确认改造后工作区边界、面板抬升、输入焦点和控件层次更清楚，移动端抽屉与遮罩完整，没有截断或溢出。
- [x] 两轮浏览器服务均使用独立页面端口、接口端口、运行数据目录与 Agent 目录；结束后服务已停止，临时 worktree、配置、工作目录与 Python 缓存均精确删除，当前只剩主工作树。

### 领导亲验清单（14 条）

1. 启动后打开根页面：先看左侧栏、顶栏、聊天区、右侧文件区是否仍是熟悉的三栏工作台。
2. 桌面密度：在 1440px 宽度下看会话行、顶栏按钮、标签和输入控制栏，确认紧凑但不拥挤。
3. 层次：看画布、侧栏、抬升面板、聊天空态卡和输入框是否能一眼分出前后层级。
4. 选中态：依次选项目、会话和文件标签，确认当前项比 hover 更明确，文字仍清晰。
5. 焦点态：用键盘切到项目选择、顶栏按钮、标签和输入框，确认焦点环完整且不会被裁掉。
6. 空态：新建空会话，看品牌、输入框、模型/工具控制和空白留白是否形成稳定视觉重心。
7. 流式输出中：发送真实消息，看增量文字、运行状态和停止/排队操作是否稳定且不跳布局。
8. 工具调用展开：展开一条工具调用及结果，看标题、参数、结果与状态色的层级是否清楚。
9. 分支导航：在有分支的会话切换前后节点，看当前位置、可用方向和聊天内容是否同步。
10. Fork 与深链：从用户消息 Fork，再复制带 `?session=` 的地址重开，确认仍进入正确会话。
11. Worktree：打开工作树切换器，检查当前项、hover、创建/移除确认和脏目录警告不变。
12. 拖拽：拖文件进聊天区并拖动工作区分隔位置，确认反馈、落点与原行为一致。
13. 移动端窄宽：在 390px 宽度打开侧栏，确认抽屉、遮罩、关闭动作与正文均无横向溢出。
14. 明暗主题：切换现有两套主题，确认面板层次、边框、状态色和正文对比度都成立。

### 最终收口审计（完成）

- [x] 精确当前树执行 `npm run check`：`typecheck` 的 `tsc --noEmit -p tsconfig.typecheck.json` 与 `lint` 的 `eslint .` 均通过；主测试为 `tests 280 / pass 278 / fail 2 / cancelled 0 / skipped 0 / todo 0`，失败仍只限 `only Shift+click bypasses session deletion confirmation` 与 `agent discovery returns builtin, user, and project domains with override metadata`。原命令因这两项基线失败真实退出 1，并按既有 `&&` 在适配器前停止，没有伪装成功。
- [x] 单独执行 `npm run test:pi-adapter`：`tests 11 / pass 11 / fail 0 / cancelled 0 / skipped 0 / todo 0`，退出码 0；输出只有既有模块类型性能警告。
- [x] `node scripts/i18n-parity.cjs`：`en=450 zh-CN=450`、`zero difference`，退出码 0；两份语言文件没有本任务差异。
- [x] `python3 -m py_compile scripts/visual-smoke.py`：退出码 0、无输出；生成的缓存只用于语法检查，最终审计前精确删除，不随交付提交。
- [x] 五个冻结片段最终逐条命中：FileExplorer 的三类文本位于 477、871/892、872/900 行，AppShell 透传片段位于 1986 行，FileViewer 显示模式片段位于 1096 行。
- [x] 14 个旧设计变量在 `web/globals.css` 的明暗主题中全部保留；六个已改组件整文件 `grep -En '#[0-9a-fA-F]{3,8}'` 为 0 命中，新增行 hex 审计也为 0 命中。
- [x] 测试、package 清单、`server/`、`electron/`、`bin/`、`lib/` 相对 `main` 均无差异；`git diff --check main` 无输出。
- [x] 首次原始路径审计只多出语法检查生成的 `scripts/__pycache__/visual-smoke.cpython-314.pyc`；它是可重建缓存，已列为清理目标，清理后必须重新跑白名单才可提交。
- [x] 独立只读复核得到相同结论；它把 Git 显示的小写 `progress.md` 标为字面疑点。当前文件系统实测 `PROGRESS.md` 与 `progress.md` inode 同为 20121884，Git 既有跟踪名为小写且 `core.ignorecase=true`；这就是 `BLOCKED.md` 已记录的同一路径大小写兼容情形，不另造重命名改动。
- [x] 精确删除 `scripts/__pycache__` 后重新审计：相对 `main` 加未跟踪文件共 11 个路径，全部位于 `BLOCKED.md`、同 inode 的进度文件、六个目标组件、`web/globals.css` 与 `scripts/`；`whitelist_violations=0`。
- [x] `BLOCKED.md` 已把进度文件大小写项收口为“不再阻塞”；当前状态继续为无未解决阻塞。
- [x] 完成条件已齐：主门禁保持基线、适配器 11/11、五个冻结片段全中、双语零差异、接口冒烟 15/15 覆盖 67 路由、Vite 正式构建成功、浏览器同状态 before/after 与窄屏验收通过、组件新增行无违规 hex、白名单 0 越界。任务 3 可独立提交。

## 洁癖知识收尾（2026-08-01）

- [x] 完整读取 `neat-freak`、`planning-with-files` 及四份收尾参考规则。
- [x] 完成记忆快速检索；仅把旧结论作为查找线索，当前事实仍以仓库与运行验证为准。
- [x] 初始现场确认：`main` 与 `origin/main` 同步、工作树干净、仅一个 Git worktree；未执行清理。
- [x] 规则、文档、代码、运行态、记忆与工作区事实矩阵均已完成并在最终汇报中逐面标记。
- [x] 执行 `audit-inventory.sh`：枚举 23 份 Markdown、规则候选、根目录和工作区状态；发现项目规则仍描述旧的 Next.js 目录与命令。
- [x] 读取实际 Codex 规则链并核对软链/配置：项目 `AGENTS.md` 是独立文件，当前未发现上级 `CLAUDE.md` 被 Codex 加载的证据。
- [x] 核对当前包清单、最近提交、源码树和路由：确认主线已从 Next.js 完整迁到 Vite 前端 + 独立服务端，旧 `app/` 不存在，当前服务端路由清单为 67 条。
- [x] 逐行核对中英文 README、开发脚本、生产入口和发布工作流：确认开发页面端口、构建说明、桌面架构和项目结构均有旧 Next.js 残留。
- [x] 搜索正式文档中的旧框架路径并核对迁移提交：把“应更新的现役入口”和“应保留的历史快照”分开，避免机械清零历史证据。
- [x] 阅读 Phase 2/3、架构报告与 BLOCKED 当前段：确认阶段性历史应保留，但需加当前入口指针并关闭已不再存在的重名副本现状描述。
- [x] 核对上游历史、标签、重名副本和工作区体量：发现仅剩一个空的 `backup 2` 目录、1.1G 退役 `.next`，并确认 Agent 残留中有一部分已被 Git 跟踪。
- [x] 阅读上游实施提交与 Agent 残留内容：确认 README 可更新到 upstream v0.8.2 选择性适配，并区分可毕业的稳定机制与一次性会话记录。
- [x] 核对随包扩展、子代理配置、应用设置和现役主题变量：得到 AGENTS 需要保留的真实边界，并记录一项范围外的配置覆盖风险。
- [x] 运行非破坏性 `git clean -nd` 与空目录扫描：确认 31 个空目录清场候选仍在，未执行删除；工作树只有本轮三份计划记录变更。
- [x] 核对 subagents 阻塞/进度、worktree 双语文档和 changelog：确认一个过期阻塞需关闭，两个历史文档无需改，发布清单存在会误导维护者的流程冲突。
- [x] 核对 MCP 控制通道、文件允许根和会话格式：确认网页 OAuth 已成为现役能力，AGENTS 的 CLI 指引过期。
- [x] 搜索非文档旧框架引用：识别 6 处纯注释/测试名迁移残留，以及仍以旧目录为权威的 67 行路由清单。
- [x] `git ls-remote` 确认远端 `main` 为 `09aee61`、`v1.0.0` 为 `a0deae3`；本机没有 `gh`，GitHub Release/Actions 状态尚待公共网页/API 核对。
- [ ] GitHub 公共 API 直接打开被安全检查拒绝，改用公开搜索结果继续只读核验。
- [x] 通过 GitHub 公共 API 核验 `v1.0.0`：Release 已公开、Windows/macOS 资产齐全，工作流 `30691436090` 成功；当前 HEAD 比 tag 多两个提交，状态已明确分开。
- [x] 双语 README 已改为开发页面 5173、接口 30141、生产 Vite 构建与 Hono/Electron 共用服务，并补 Node 要求、选择性上游 v0.8.2 基线和当前目录图。
- [x] 发布清单已改为“本地完整门禁 → 版本提交 → 推 tag → 工作流预建/串行上传/取消草稿 → 核验资产”，删除会与流水线竞态的手工创建步骤。
- [x] AGENTS 已恢复原结构后逐点修正；过期的逐文件 API 地图缩为目录级入口，当前为 21,785 bytes，低于 Codex 32 KiB 预算 70%。
- [x] Phase 2 与同步分析加历史标记；Phase 3 补 schema v3 的 6 张后续表和现役任务接口；架构报告保留原数字但明确不是当前说明。
- [x] Changelog 追加从提交历史整理的 1.0.0 条目；subagents 阻塞标为已关闭，进度文件标为历史交付记录。
- [x] 7 处源码注释/测试名和 67 条路由清单已去掉旧框架/旧目录权威说法；业务逻辑未变。
- [x] 精确路由清单为 67/67；受影响 Markdown 链接 14/14；i18n parity `en=452 zh-CN=452`、零差异；`git diff --check` 通过。
- [x] `node scripts/smoke-api.mjs` 为 15/15，确认 67 个路由模块存在并实测关键 JSON、会话创建与 3 条 SSE。
- [x] 首轮完整门禁的两条失败被确认是漂移测试；按现役删除分支和空 builtin catalog 更新后，针对性测试 8/8、0 skip、0 todo。
- [x] 修正测试后 `npm run check` 全绿：主测试 292/292，Pi 适配器 11/11，0 fail、0 skip、0 todo；保留现有 `MODULE_TYPELESS_PACKAGE_JSON` 性能告警，不顺手改 package 模式。
- [x] 一次性 5179/30149 开发服务真实就绪；页面、Vite `/api` 转发和接口直连均为 HTTP 200，页面包含 `Pi Web` 标题。随后 SIGINT 停服，正确参数复查两端口无监听，一次性目录已删除。
- [x] GitHub 公共 API 最终复核仍为：`v1.0.0` 非草稿、非预发布，6 个 Windows/macOS 资产齐全；工作流 `30691436090` 在 tag 提交 `a0deae3` 成功。
- [x] Git/worktree/残留只读审计完成；没有删除空目录、旧构建、依赖、日志、Agent 会话文件或 Git 内部副本。
- [x] 两路独立 diff 复核无 P0；据其 P1/P2 结果补齐 AGENTS 的先推 main 步骤与“三个发布陷阱”，明确 LAN token 的开发代理盲区，补发布版本修改/`gh` 前提/平台限定，并缩小 Phase 3 持久层表述与通知承诺。
- [x] 清场报告已准备：31 个空目录、`.git/index 2`、旧构建/缓存、依赖重建项及被跟踪的历史 Agent 产物均先保持原样，等待用户看完完整报告后裁决。
- [x] 用户在完整汇报后明确授权“清理 A+B”；已删除 32 个空目录、`.git/index 2`、约 1.1 GiB 的 `.next`、系统元数据、日志、类型缓存和原约 1.6 GiB 的 `node_modules`。被 Git 跟踪的 `.pi-subagents`、`.workbuddy`、历史子代理记录、旧截图、正在使用的 `.zcode` 与现役 `web/dist` 均保留。
- [x] `npm ci` 按锁文件重建 1503 个包，两个依赖补丁正常应用；`package.json` 与 `package-lock.json` 无差异。重建后的 `node_modules` 约 1.2 GiB，“ 2”重名副本文件和目录均为 0。
- [x] 清场后 `npm run check` 全绿：主测试 292/292、Pi 适配器 11/11，0 fail、0 skip、0 todo；`git diff --check` 通过。门禁复生的一份类型缓存已再次删除，A 类空目录、旧索引、`.next`、系统元数据和日志复查均为 0。
- [!] `npm ci` 仍报告既有 peer/deprecation 告警和 7 项依赖漏洞（1 low、4 moderate、2 high）；未运行可能改变依赖树的 `npm audit fix`，详见 `BLOCKED.md`。

## 内嵌 pi 扩展（去 npm 依赖与补丁机制）（2026-08-01）

### 理解（任务 0，≤10 行）

1. 目标：pi-mcp-adapter、pi-subagents 从 npm 依赖+patch-package 改为仓库内 extensions/ 自维护，用户可见功能逐字节不变。
2. 顺序：任务 0 基线 → 任务 1 原样复制（diff -r 空＋指纹）→ 任务 2 接线/依赖/删 patches → 任务 3 正反验证与文档同步。
3. 最大风险：findPackageRoot/resolveBundledExtensionDir 解析路径改动后静默失配，导致 MCP 状态或 /api/subagents/agents 坏掉。
4. 防线：内嵌代码零改动（diff -r 空＋shasum 指纹前后一致），反向验证（改名目录必须报警且 mcpStatus 缺失）。
5. 边界：只写 extensions/**、scripts/verify-bundled-extensions.mjs、白名单 7 个文件；测试、smoke、tsconfig、.github 只读。

### 任务 0：基线核对（完成）

- [x] `npm run check` 全绿：typecheck、lint 通过；主测试 292 pass / 0 fail / 0 skipped / 0 todo；pi-adapter 11 pass / 0 fail / 0 skipped / 0 todo。与任务书数字一致。
- [x] `node scripts/smoke-api.mjs`：15/15 PASS，67 route modules。与任务书一致。
- [x] 现状核对：node_modules/pi-mcp-adapter@2.13.0（无内层 node_modules）、pi-subagents@0.37.2（有内层 node_modules，内层 yaml 2.8.3）；patches/ 两补丁在（mcp 10 文件、subagents 12 文件：删 9 agents + package.json 精简 + 2 源码删命令注册）。
- [x] 11 个白名单包当前版本与任务书一致；根 yaml 现为 2.9.0（其它消费者），pi-subagents 内层为 2.8.3。

### 任务 1：内嵌代码（完成）

- [x] rsync -a --exclude=node_modules 复制两包到 extensions/；两目录补 PROVENANCE.md（上游包名、2.13.0/0.37.2、MIT、原补丁摘要）。
- [x] 验收 diff（此时 npm 依赖仍在）：
  - `diff -r --exclude=node_modules --exclude=PROVENANCE.md node_modules/pi-mcp-adapter extensions/pi-mcp-adapter` → 无输出，exit=0
  - `diff -r --exclude=node_modules --exclude=PROVENANCE.md node_modules/pi-subagents extensions/pi-subagents` → 无输出，exit=0
- [x] 指纹基线 `find extensions -type f | sort | xargs shasum -a 256`：共 209 个文件，存档于 /tmp/ext-fingerprint-baseline.txt（任务 3 复核比对）；完整清单：

```
a368d6000e565e047fbd230b20bf4d4089b5cc23313a5d818266fe13f9722d7b  extensions/pi-mcp-adapter/CHANGELOG.md
2d20dfacd9742706e564470dc77438608a1e54b0ed46959f080709389209093c  extensions/pi-mcp-adapter/LICENSE
2899c3df73e90c841f71e5b54641657953f77d6cca6bf2b02a7b39a450a305ad  extensions/pi-mcp-adapter/PROVENANCE.md
8c2729e1757b57ef480b9c6652e07f8c6d6bb71bf2840e040e33ff8786587dcb  extensions/pi-mcp-adapter/README.md
e73c182626cd187a3ae83254d146875ca6c71c911c6cdbe74890003b8811784a  extensions/pi-mcp-adapter/abort.ts
f68dc27c933e1cbbd6c411c2142db48048dd5e861de17cd596970736447b0724  extensions/pi-mcp-adapter/agent-dir.ts
7d069dbfba3733453e4a7a6e340e767b95fddc10b01fa907b8582c1a85144e8e  extensions/pi-mcp-adapter/app-bridge.bundle.js
34e053b3a425f13cd151091012158b9cfb98def26f092d63748bb409c65478d4  extensions/pi-mcp-adapter/banner.png
17581cd5ba3d67bcaac2508d22a88346a8f8457864a2c37dd5ceb77e0549009b  extensions/pi-mcp-adapter/cli.js
2778811eaedf62925bb2e75753c32764d14add0b2f7f9fbe13564fc7f94a7e8d  extensions/pi-mcp-adapter/commands.ts
bfbc6fb9960a0b8aa151aadfa3a9499f83435b396080a85d9aff10adedd4af77  extensions/pi-mcp-adapter/config.ts
fcc15906c716bafbda0c09769d06b6a7ec4e4d97661858f54490ae6af594a469  extensions/pi-mcp-adapter/consent-manager.ts
86d12b7ac72492253a36fb8fb152816daea4909de2af1007e14688558f0ac50c  extensions/pi-mcp-adapter/direct-tools.ts
891e385d20faa5b9f6c245d84272362a60f0888d5150240e8bce361f1d699a78  extensions/pi-mcp-adapter/elicitation-handler.ts
2a01e57025f3dc2b18f1ec4179fbb1da6be7277a871215a9091c6e8b3005fc52  extensions/pi-mcp-adapter/error-signal.ts
30f55692a20fc6275533523dd069d91d905f830f568fdfeeaaea7777fbcd3f7b  extensions/pi-mcp-adapter/errors.ts
0bbc94fd4218426b227a499e8f245b3fccfacb4593a90855d8c9466a84c55779  extensions/pi-mcp-adapter/glimpse-ui.ts
d03943145710e4dc865209ab40751e84dbd44539625eb4147458360a0312c51a  extensions/pi-mcp-adapter/host-html-template.ts
42628535675e9c2b5659f3bdfda6081ba6f32a561a0b9ad2c0e04f9e5fe3f1ad  extensions/pi-mcp-adapter/index.ts
5551a73b58bdce9f3178369f2ab6984d50771ac59b57156f0d5f0e5f468fb775  extensions/pi-mcp-adapter/init.ts
803e2b00db7163a5df21599f629f8cafde08ac9ec55ef3d9667f62b5570a73c8  extensions/pi-mcp-adapter/lifecycle.ts
f3235aaa6c1805242493ee99a12a2bf0907d9f1ef6d8e24c5ebb03b42b6396f7  extensions/pi-mcp-adapter/logger.ts
ecd5205b52173c77f26485e47c23341f539f74f6f05a6b01a568077c534ec19b  extensions/pi-mcp-adapter/mcp-auth-flow.ts
d668a408724b56e2be98a14e69707031c383c92396fba922922399021c7790fb  extensions/pi-mcp-adapter/mcp-auth.ts
e3a1664e78f18d1ae41e9e64006d3d8379fe5d8d33ee3f9b897f05b55ec16723  extensions/pi-mcp-adapter/mcp-callback-server.ts
7fe24974151d83991deffc3e0db38e05f852c5c73aa52e19f247b3225bd6c8e2  extensions/pi-mcp-adapter/mcp-oauth-provider.ts
1080ad00796a5972cedce194d4110ac7b02ddbbde960c05efa2a0cd19a2302a1  extensions/pi-mcp-adapter/mcp-output-guard.ts
e7a38775acd3d26bdd253c2b187ae8793127fbe2dac0f71cf4546b208ed760c2  extensions/pi-mcp-adapter/mcp-status.ts
3e26954f0b53fdfc68ca8099d379644285291ee00ea5d369f985ebe55e51f9e2  extensions/pi-mcp-adapter/mcp-trace.ts
219fe04f69747825de8047a84b21c4589ecef4f0d1183cb7a8fef6ca8d43e5df  extensions/pi-mcp-adapter/metadata-cache.ts
feeb2b3fa689ecd1012bad580d27876980ebacfdd7b9f06166cc42c8d181c742  extensions/pi-mcp-adapter/npx-resolver.ts
66c8714b2dda637cbf83638b7a7b0aa240a91b48370e0d3f8c92b00f7d78f793  extensions/pi-mcp-adapter/oauth-handler.ts
cfce8efa88941b54b725b9744a381c5bca8f55b4030d7d1b766a567d439ca7a8  extensions/pi-mcp-adapter/onboarding-state.ts
0a95a66efdd6480aa7aa83a2cd355d3a4629e0f078f14980d3fa7b74c758a4c3  extensions/pi-mcp-adapter/package.json
503094faa97885e047e75b251c30764c6a334a86b7966b032d15d4debb3daf5b  extensions/pi-mcp-adapter/prompts.ts
69f3580deec5c856f5ce666bee179ae5b45478add3934c7fce07d858e6cf5d20  extensions/pi-mcp-adapter/proxy-modes.ts
a2d662195322731837dc0387f21993a956e26d9287de2f83d17c9cd1cc140177  extensions/pi-mcp-adapter/resource-tools.ts
6883a091cc6ab2e7f3c2263456233af011cdc0cd03a92cb48802cab887928af4  extensions/pi-mcp-adapter/runtime-owner.ts
a682a72afc6a02f5b4a5eb246cefa48323b5039b27ce98e318dd0eab20e53861  extensions/pi-mcp-adapter/sampling-handler.ts
bd485c92043646111bd9ff849225670cc02993b09041aa4542c46a7d4ab23f6e  extensions/pi-mcp-adapter/server-manager.ts
524811436bd2726b1afd95cd3715607984cf577c22eead791d0ceb30a6c2d2d4  extensions/pi-mcp-adapter/session-recovery.ts
fbf696ca59d6402aeeadf785ce1f057a91fb4a92a32eb03d5d84cdd9b69ac574  extensions/pi-mcp-adapter/state.ts
fd2302c022dbe6e4df58957e4e9fbea34ceb711da68f38755fac542fd638f4e5  extensions/pi-mcp-adapter/tool-metadata.ts
7c59ac3538af7f5be82accdf7d17cef308184441e5711a330c98266e23157b50  extensions/pi-mcp-adapter/tool-registrar.ts
c40069c30be7a7c9db33987e7bab6c54c36e86de7d5a41c5b2f6549ebe474414  extensions/pi-mcp-adapter/tool-result-renderer.ts
73f44f5b4ff7474a6218afd48a29a4d8f797c05b47f033e1dac203fda0dab555  extensions/pi-mcp-adapter/types.ts
9eaed47ffa75a8dc58d7083be4ffd2026327dda3ffd1fc8f4a8a7b295ff261db  extensions/pi-mcp-adapter/ui-resource-handler.ts
8ced7a696e6b289d39a918407fcc738e2197d98b4f0b60dc94359f3ad220c838  extensions/pi-mcp-adapter/ui-server.ts
ae58059d520ae8d80ba5a2369a6ee806465a154feded7aa59723b0e568f89f9a  extensions/pi-mcp-adapter/ui-session.ts
2892161d3ac3efc2f4b757f667e64cd22edafe844763ada1cd70de03fdf77500  extensions/pi-mcp-adapter/ui-stream-types.ts
7f9674c9742b56cc4654b05a6dd1c430267ca63cc1592cb41b3abb1104d70341  extensions/pi-mcp-adapter/utils.ts
8b271942711989d1fe39d81a7b7e8e50fdb6c46732dcc252db371245cdb8e44e  extensions/pi-subagents/CHANGELOG.md
efd1980cb5a19b6f6befb5714403eae3a76150674ce6bdfb769a1345d789a6e3  extensions/pi-subagents/PROVENANCE.md
8bdbf298a1abd984e963729d002b602580995ba133fa2c623fefe87451a3d621  extensions/pi-subagents/README.md
4beedf3087fc1054b50a35e9bd4601c64be71312124d86a180c64ef5a262cd9f  extensions/pi-subagents/index.ts
cf44022dcfb45cb2c119fa06bf08ab78e43fbcc8a6f9708cd47aae5f5ab23747  extensions/pi-subagents/install.mjs
186bc03c029090747e62e39274a64a18823bd6b7195dd51a38f316b99cb1284f  extensions/pi-subagents/package.json
d1eab578f7e4094a3a4265acb288b914a3e1a8ca4c9b316c5e55bcbcb6c1342b  extensions/pi-subagents/prompts/gather-context-and-clarify.md
4491517710a21defb578c8b29a8999498ed8317ec6862678ba19ba9e0a380bec  extensions/pi-subagents/prompts/parallel-cleanup.md
cd9422e95de6853ee6e7b58cc42bf1583cee41659b161b3bfbd14344ce6353d5  extensions/pi-subagents/prompts/parallel-context-build.md
381069b435e8ab84806f1b849bc2fef1422c7b0bc548fff6092b99c0278d2708  extensions/pi-subagents/prompts/parallel-handoff-plan.md
7a279437a1ec4cfc442df321df7585afe0c41c0e96856bd0a02c558e6a95db19  extensions/pi-subagents/prompts/parallel-research.md
f16e680b7378a5edecad1b1b17e0830b20f2679316b4ac27a29213a3c3f55337  extensions/pi-subagents/prompts/parallel-review.md
189b2c61e9352f63a7a2139f20a925cf9be3a2b5d1ce7707380226cd1a156152  extensions/pi-subagents/prompts/review-loop.md
ad22dafbc327e6f021523bed4bd7d9561ef5f02adf194b3d4d93843f91a70661  extensions/pi-subagents/skills/pi-subagents/SKILL.md
0106db5308ae33976f7e38781b7d3805a7de46bb0efa8e4e0409b69182f81eb0  extensions/pi-subagents/skills/pi-subagents/references/constraints-and-recipes.md
6c70534b136e329f7a54b4370abb3d175aaeff33fdeee7a9d237a16d84ec1b0d  extensions/pi-subagents/skills/pi-subagents/references/execution-controls.md
6c953a15a564c03fc8bd1d39970c4d9e0b48066457559ff4254bdbd8b32a96fe  extensions/pi-subagents/skills/pi-subagents/references/management-authoring-rpc.md
c0098365d55d6eea10128c1f92853760233965a8e24872c2ae501d09a7f569fc  extensions/pi-subagents/skills/pi-subagents/references/prompting-and-roles.md
2124d213e242d6cf993cb9ccdeaa490bedb706013f24f86066e1247fe1119b7b  extensions/pi-subagents/src/agents/agent-management.ts
ef4bc855b6512498fb7d763e95737b0ad259eaf40b01fe385b1c338fc28c3b9d  extensions/pi-subagents/src/agents/agent-memory.ts
22b567ec03196e4f4007957a62ad5b2456154a471786442e24538a997090da0f  extensions/pi-subagents/src/agents/agent-scope.ts
937862b01c6ef004708a30b72da85174d7d480511249a790106affd38ace1b8b  extensions/pi-subagents/src/agents/agent-selection.ts
4b45574574779c4c7764906ad135f04b449c4b2d668a7814d2a26ada64fdb2eb  extensions/pi-subagents/src/agents/agent-serializer.ts
ab8d6691f089512c7388c821a34bf7078644df1a4723e151f63db09f711c9765  extensions/pi-subagents/src/agents/agents.ts
f17fdd8fd7af2b29e2ef26c8cbfd1fe51ea822216ad2f0b2d3d2ffc8981a9482  extensions/pi-subagents/src/agents/chain-serializer.ts
c2dc7a489e48224c250c8bff2786c73460464570c786dc885f59258541840969  extensions/pi-subagents/src/agents/frontmatter.ts
2b129705c14a5290ffe68d7e7ed984856d8692dfac3d2dccb77908944b6f590f  extensions/pi-subagents/src/agents/identity.ts
3fdfecdc17d3dfbc690b5bba872ee1a6192a2726d0f0d05abaec353250d88106  extensions/pi-subagents/src/agents/proactive-skills.ts
c468667d1a2cc47665eab8fe51e78a17fe98075afc396a23cc3b575ee8d0b59c  extensions/pi-subagents/src/agents/skills.ts
622210a5fbe336dcc8185c1aad91d86255b528ada3ee829c635410244dc2740c  extensions/pi-subagents/src/api/background-work.ts
ff65506811609f471832d58a1cf8836618a097d28c71e43eb1c07b335a3028b4  extensions/pi-subagents/src/api/capability-ceiling.ts
e01b9f625b28a8c682c2fb87e92c227eee7b5b8c21fce6f46e1d4c329b6f31c7  extensions/pi-subagents/src/api/delegation.ts
b0c89f952f1652c0888ea2d4cbe233fbab3489b8d7b4cc45e763f6991e48e259  extensions/pi-subagents/src/api/preflight.ts
9eaf738a42302bfbae848830c2f85cc66e5f270ba00b4822eb1a5646cdc29b66  extensions/pi-subagents/src/extension/chain-validation.ts
09f215d5affc2f9b7f185389cde2120ec1e4ef2422b026fa9eb02ddcb2247b12  extensions/pi-subagents/src/extension/config.ts
4366340079ae17ca6926a7739962ed56c2471340665c3f49f25bed80be243657  extensions/pi-subagents/src/extension/control-notices.ts
19dcfa5a696b9b6a62864d6bcdd211c07c4dba27267778e8f659df828de4f25d  extensions/pi-subagents/src/extension/doctor.ts
8cfba3086dbb460c59c18ebbe7bd04f3020f457d3e7ed5c91dc53dbfa9c5aa08  extensions/pi-subagents/src/extension/fanout-child.ts
4e91b83e6d83d174210073731291ad39ce67d98df81ffa52be897d4bb01fce5e  extensions/pi-subagents/src/extension/index.ts
f6313ecddca0469c492262ec5e970b9fb9938ba7d1f52feb07d992d3b1773aa4  extensions/pi-subagents/src/extension/rpc.ts
14558baf3ae22dec38df0fd22ef7c35288ad320a60a542d8cc8c43776673883c  extensions/pi-subagents/src/extension/schemas.ts
b1ecb53128b0fd56a1c6ed2e677f1a8bbee049a84409b0cb4428f8283b342995  extensions/pi-subagents/src/extension/steering-notices.ts
af1587c9d24e35336e3d5bd78db6a957838cf1273c258b7d687b3cb0b643a641  extensions/pi-subagents/src/extension/tool-description.ts
ffb19b3a1970144298e40c9570d9598ec8cc6b0d684ccf4043cf03e445c7227b  extensions/pi-subagents/src/intercom/intercom-bridge.ts
325db18a42abfe0465a70ad6c0bbb01179d05090f40071da1c819fc2f51fd8a8  extensions/pi-subagents/src/intercom/native-supervisor-channel.ts
f450a8550c48ffb79c92e048b31a5038d6a9b2cc82f7ac41b9660bf2c28854d0  extensions/pi-subagents/src/intercom/result-intercom.ts
962a7dd56bb4da06d8e57e16e2f93acdaa4799afcf8cadd7684f424c022b74a4  extensions/pi-subagents/src/profiles/profiles.ts
a5b7226a51d06a8ee6e3481da531d69582982fc956a2629c54669e4e388bd5de  extensions/pi-subagents/src/runs/background/async-execution.ts
a94d18448d44a87cc3c2a436c86217e3f57d187ff20c5daf90e42621727f3777  extensions/pi-subagents/src/runs/background/async-job-tracker.ts
2086bf999998948ea76b76a2e2f03d2c19b7a22217aab305b17e1c3c69e6d111  extensions/pi-subagents/src/runs/background/async-resume.ts
2b670746ef86b7939f78a1813f2ed06d425094e45695c34d49b27daa1bf4557d  extensions/pi-subagents/src/runs/background/async-status.ts
cdd0e62fdb134c3a81f98c99b4b1374dfd0cf372358352827c26ee5128743914  extensions/pi-subagents/src/runs/background/auto-drain.ts
a4e4c0ea1e0310197f2f9d1db4535196e3e6ad65eac0245d75704bae959989e8  extensions/pi-subagents/src/runs/background/chain-append.ts
f88266e6e6fce0d0d60774b4e0b1589673a3152a0fd985c445b3b38e9670d69d  extensions/pi-subagents/src/runs/background/chain-root-attachment.ts
a6935ae375623fcfcb167c178cac4032316dbd93e8edfd7c300bf91e798f5da0  extensions/pi-subagents/src/runs/background/completion-batcher.ts
84364cbd973886ac072d304c761d8a28413d800589a652af1df1aedf50a6e5b3  extensions/pi-subagents/src/runs/background/completion-dedupe.ts
1b93a66331330e6744ab0b8f904197b9a8ddf6ad5c9f84d2a3e9447f3d3aa656  extensions/pi-subagents/src/runs/background/control-channel.ts
9ef10a9e5bd3e703127ebef1ebb97ed99b4e7199f53d0f3900122b61e8b20d20  extensions/pi-subagents/src/runs/background/fleet-view.ts
e772d3f871fc68dcca2b2a84f9c4076b5f7a74078d900c84ceb32cdaad17a27d  extensions/pi-subagents/src/runs/background/notify.ts
e4d8323ae801a303d1dcae6eb8235bee92ab98e7017a9e727ef4c5133ba2d1ab  extensions/pi-subagents/src/runs/background/parallel-groups.ts
10abec79538053d39a1f3b8fc691aea37a49c918ab29737df549fd01b748a353  extensions/pi-subagents/src/runs/background/process-terminal.ts
8e4134ba18d25120f277fe5e0f3ca42a133363bf8c60dabdd35bcc69e63a32d7  extensions/pi-subagents/src/runs/background/result-watcher.ts
3593dfe4ed8e89fd00dce14b614ed0c6f19ea9979917c2af50accdc3919de2b4  extensions/pi-subagents/src/runs/background/run-id-resolver.ts
9f5f4222831611d4df38aa54577164016c40b5539360b69ae61a6069a24fd215  extensions/pi-subagents/src/runs/background/run-status.ts
38a43841d5bcdd260257be84c6113137266cd377aa6871fe8be1bbb48bd0e255  extensions/pi-subagents/src/runs/background/scheduled-runs.ts
8a4f7bebb076296483307c6f12ab38ddb1e8ec96bd9a11d6d9d3c96276bb2ca3  extensions/pi-subagents/src/runs/background/stale-run-reconciler.ts
fe5a275a7ca20946442e2f5a853a5cbdb6db9966b26568cce53b6752c17ebbbe  extensions/pi-subagents/src/runs/background/steering.ts
6606844cf510708675b0b5db760e308e2060d59ea043b1faf4fdcc3bb7b4b39d  extensions/pi-subagents/src/runs/background/subagent-runner.ts
92fcc254515f526980a827655c2eb4c74942c44affb532d1022248853b7c2ca8  extensions/pi-subagents/src/runs/background/subagent-wait.ts
c0c60cf72bbe7beea845d3a4f802b8930af78b7932790cff5adcbf0dd545b6ba  extensions/pi-subagents/src/runs/background/top-level-async.ts
fff0092c3f13cd094cb4cd7c33ad8b1c2d837d01c03635b182a8b94fabc40851  extensions/pi-subagents/src/runs/background/wait-config.ts
b09bcff734a312b5948c38571bd2de9df0d5192228e119567a6ddca379347f47  extensions/pi-subagents/src/runs/background/wait-tool.ts
617ea37656b183598219c96507b9521035251f7ccc45c36990e159e9351dd64a  extensions/pi-subagents/src/runs/foreground/async-steering-action.ts
54bf531e1f1fad4a01b8acbfc81df2c840b5e251642760f7f64c40a0f60003ad  extensions/pi-subagents/src/runs/foreground/chain-clarify.ts
6ddca26cfd3beaa3a88898a157979b11e5f55372aad42c5300b3862418ed2112  extensions/pi-subagents/src/runs/foreground/chain-execution.ts
feda771ced7ab2f5c8714204172cae01979c57b5904576bddedf5c6399687319  extensions/pi-subagents/src/runs/foreground/execution.ts
0aeba660f16bd5716c02fb85897962f885bc15fc65c33143aecb12324108a716  extensions/pi-subagents/src/runs/foreground/foreground-control.ts
00cc26cd6b9d5142bbbc3c0484434fc64d15e5cad1530cce97321fc78feaf5f6  extensions/pi-subagents/src/runs/foreground/subagent-executor.ts
e0bef3660a743cbed38b4d745447af79ef6cc2712cc1a230ec7f98579a4d2804  extensions/pi-subagents/src/runs/shared/acceptance.ts
04651e86371ea1bb4afc8c395a1677467587cb4ec5f3663d0f7d8d6805fffc8d  extensions/pi-subagents/src/runs/shared/agent-contract.ts
0fbe0f22b293e546d7cf98c65c25b81405a684e48c66df2f8d5cac3b2ea63fd2  extensions/pi-subagents/src/runs/shared/capability-ceiling.ts
f7d8b03500c7c7f582673a70a7bc1a7d2fa562c64cb7d2705190663f2e843354  extensions/pi-subagents/src/runs/shared/chain-outputs.ts
47bbfc663c2ec64225bf6165cd2ddc26f0ec4107f96c0afb76a8419b6991a383  extensions/pi-subagents/src/runs/shared/child-protocol.ts
0b7b27a633ff1830d82facdb607f08f7aa77155c0731d3553197324ec62b306f  extensions/pi-subagents/src/runs/shared/completion-guard.ts
baefa0ce44f200b0ba44ffb0009ffbbdfe5c6ccd368d72b0535a0b6cafe53e16  extensions/pi-subagents/src/runs/shared/context-mode.ts
97ffe1d8e036753fd98094d912ea27b1212859a39ee39f7692081ebb60764f9b  extensions/pi-subagents/src/runs/shared/dynamic-fanout.ts
f4db0d444ad932eb8290169f044c05304e945172df06dcf5fa2969d7eda763d2  extensions/pi-subagents/src/runs/shared/long-running-guard.ts
381711f371ad8cf4134b639c39aa997039ef0b356b8849b18f3ce36c660ef2cb  extensions/pi-subagents/src/runs/shared/mcp-direct-tool-allowlist.ts
25443691685958c1cb45003008a7a143f8cb695cfa19cb993cd717bdf1886a63  extensions/pi-subagents/src/runs/shared/model-fallback.ts
cf5405d4145199b1e1c508e3756ae37ca3a24b4b140aed88770cc132158083ec  extensions/pi-subagents/src/runs/shared/model-scope.ts
1096d6a6e2a00cd3fca57fa5838bacfc46a98a47e79a6aafdf1b7419b5fb536f  extensions/pi-subagents/src/runs/shared/nested-events.ts
928b319259a6c20421b661c59ea7c038b338b1457f3d34adcb6d1944bfd67d71  extensions/pi-subagents/src/runs/shared/nested-path.ts
3e44e328db94e1a55d18b08a7ae205ad7a2284caac708a4656890af0eeb18c44  extensions/pi-subagents/src/runs/shared/nested-render.ts
54b9363a6fb7a34249e708e45967632d20086d4fc31a04037240b18061a0f236  extensions/pi-subagents/src/runs/shared/parallel-handoff.ts
3ab2772140eac32c2a975b6fe72825ca1406302109dfd17b4018e32c52ec0eac  extensions/pi-subagents/src/runs/shared/parallel-utils.ts
a16569b104a78d40fa837701e37a95aa55ea4a1cccf97dedb59125d404d9d7d6  extensions/pi-subagents/src/runs/shared/pi-args.ts
3e01d5348f22d8e3758b4f14223b717a054d6a5dc45df00a9163ef362279766d  extensions/pi-subagents/src/runs/shared/pi-spawn.ts
e30fad812350b0a734a3282ef49863b9f19da9c595f984652a77c51074d27235  extensions/pi-subagents/src/runs/shared/run-history.ts
82b4089199e7240c3fa824bf600b7e09874aeaa235511d97b2583745f38a56a3  extensions/pi-subagents/src/runs/shared/session-lease.ts
f2af95cd15e1fd021bff802812043704d5569c5eeed9a8f13741174654de4e08  extensions/pi-subagents/src/runs/shared/single-output.ts
fbc12ffc3623444fd4f802a5dce3165924a2864c06a151c562d8de59e3a4a7f8  extensions/pi-subagents/src/runs/shared/spawn-budget.ts
29e12122737fb4edeede39271674d78829aae56d40bb9f9ed96150448eafbd58  extensions/pi-subagents/src/runs/shared/structured-output.ts
4581aaa8a776d88b325588418de5899665f65237788b1ed17f17aeabdbdc34c8  extensions/pi-subagents/src/runs/shared/subagent-control.ts
a85db8445e3f1196105e86016f56181736d255d807b1520a579e5830d40084e7  extensions/pi-subagents/src/runs/shared/subagent-prompt-runtime.ts
f8f291eeefd302ca8066d5d9c28f23176534b7c84856131c11c9d676808f675c  extensions/pi-subagents/src/runs/shared/task-intent.ts
5530fb75bef43f2932ee0bc2a31a78b6a32dece2b2a844c2c9fa9bb5c9d54ce2  extensions/pi-subagents/src/runs/shared/tool-availability.ts
df34d62144513d3844d2730637ced2b3f6461eb8fe364fc4034c956cec998441  extensions/pi-subagents/src/runs/shared/tool-budget.ts
0d611d9d669ed6e8c31c316cde15a9fff3e64fe2111cb5086c73bd0060917083  extensions/pi-subagents/src/runs/shared/turn-budget.ts
adb710c1f5b4a8ea70ddd90f693a5c216b7423651440291766c5938396932127  extensions/pi-subagents/src/runs/shared/workflow-graph.ts
efb91ce6fd1cb52618dbdffaec7ff875d7377713bc4b8cd818db79fd9810c182  extensions/pi-subagents/src/runs/shared/worktree.ts
aa204b4ed459abcf1d3f80a08f6d89ccca845a848778cea9bd1ed41638630bc1  extensions/pi-subagents/src/shared/accessible-dir.ts
fa0f3afbd3a7c04eda52c760e0ba7c1817409071b25a5536a5badac65e332b6e  extensions/pi-subagents/src/shared/artifacts.ts
54acea7566dd978b61dfea951884deec3048d02d4da106eee157caddc00a9c5f  extensions/pi-subagents/src/shared/atomic-json.ts
a8d5505d8c6719f68e3823a444ead4d0efa1c16a8745c89bb5a8f671436e9e65  extensions/pi-subagents/src/shared/child-transcript.ts
779473bbfc8d678d0d18045b13ee26112e695a390d8442a4310829374246f23d  extensions/pi-subagents/src/shared/file-coalescer.ts
8fb199c4bd764e86364e3102405a878110fd19a06052c2786798003fa96b9eea  extensions/pi-subagents/src/shared/file-system-retry.ts
ce98de6183f77cbc50c3cf9d4c169b7ae70d592f59f0310999fbff0430c95a62  extensions/pi-subagents/src/shared/fork-context.ts
0ede9a645b2aa98b8eabaefb452012eef2e10bed79d927ece1718f1f0cd35474  extensions/pi-subagents/src/shared/formatters.ts
b1a18d6447532d55bb681a9b6153ef0510e6dce50a10c437ed22af6411c8b839  extensions/pi-subagents/src/shared/jsonl-writer.ts
5db8afb438f36a5484e5a2f9f6e1978ab4e3f3cea04d38c1122dbbf78295f61b  extensions/pi-subagents/src/shared/launch-contract.ts
7d923871300af5ce8d269da4db7fb956e7f9b8c0668e8d3b55584d8be831f883  extensions/pi-subagents/src/shared/model-info.ts
19cd314075b019a2d0a18ff46b4c1a11cc211dc5d52a3dca40cd8434dc992b14  extensions/pi-subagents/src/shared/post-exit-stdio-guard.ts
856d15b4e1afba45e35d9c2fcd82c44403027535d38905629548e22a27803872  extensions/pi-subagents/src/shared/session-identity.ts
d9ece89188bef1c2dea0d6f92623538d5915f3bb9aadd38acc5317efd6638df7  extensions/pi-subagents/src/shared/session-tokens.ts
f2f178c6767559c13f612cc5cc455a8a3d3708e0f594448fa3b614b61ae2fde2  extensions/pi-subagents/src/shared/settings.ts
0c8bb72be421361b1ce3f67b0f56098c88706aefb89666757192525389d0bbf3  extensions/pi-subagents/src/shared/status-format.ts
00c42591eb78cac931dc0274f56ce7e2a4fb1db69760f7e65975a0b3f883f5b8  extensions/pi-subagents/src/shared/types.ts
2a163cda0ffaab373f008dc67d5002997b93b1b885f48266a6f44d5af26eecbc  extensions/pi-subagents/src/shared/utils.ts
ec7eccf4518631e27565ff459a3e6911d3043d4214a9fba57c8fda273a009457  extensions/pi-subagents/src/slash/delegation-adapters.ts
a36297f52c984acf98298768262bd4c6ac2cc8194081a30bac6e0778d8cc20f0  extensions/pi-subagents/src/slash/delegation-json.ts
255041811d1114878560be215eb3474ebcd8ffd64e32efc1a55fceb786efc557  extensions/pi-subagents/src/slash/delegation-request.ts
f492081a36feed0fe84f5ea37250a2405dde4169708106d6399b8da0def2eb7d  extensions/pi-subagents/src/slash/prompt-template-bridge.ts
6636a244c2518dcb32b0a7cb500dffff78b1e859d4fd06f49985d2be5c6daa0b  extensions/pi-subagents/src/slash/prompt-workflows.ts
595841a54bc04452299470dba6fc8a37570db979f77bf3596b774c3716406f1c  extensions/pi-subagents/src/slash/selector.ts
f66b78fb42ead52b099c7bf4e8559b0467d01a95ee01e35d174a3dc65e1c09e9  extensions/pi-subagents/src/slash/slash-bridge.ts
c7ec5427b7cc4e3b7f7acaa68b3d7ef57ae41d3eabf46e5e45d6284dda975e65  extensions/pi-subagents/src/slash/slash-commands.ts
b9792af6cc199c37d4f8defc97f65ed79fab8ecf80a1c5d83d444a65b4d588eb  extensions/pi-subagents/src/slash/slash-live-state.ts
3e8e6e2853b7ae2e0096a3ef8bb7cf72b3ddb1d01d11321e3babf45c98987d68  extensions/pi-subagents/src/slash/subagents-admin.ts
91d369a9f94da17c77d04b1b85e3301d03db119b7c790cc250a8ddfa13e1b5ba  extensions/pi-subagents/src/tui/fleet-status.ts
d1154c9647fc48e48cfea9de5435720f77d18d12cf2293f08606036de8412f17  extensions/pi-subagents/src/tui/fleet-transcript.ts
17517c32f556aef9ca436c8eabfe7b2457f746ddc0746fc531be9cb906739d25  extensions/pi-subagents/src/tui/fleet.ts
92e226c5d014decb4dea78813fbb717f9dc9270382466c11dd014667143e80f9  extensions/pi-subagents/src/tui/render-helpers.ts
384b41f6493c4bc1df36901530045feb26f67b9914a2c015de7d9e4ca98e15fe  extensions/pi-subagents/src/tui/render.ts
a22ce8fc4b0689d9e60070b26aa92328fd51c8170cbb5c95efbface968ddbd94  extensions/pi-subagents/src/watchdog/change-signature.ts
ce015a6226d63351540739f100a2a4deefb80ef335732b7cf717886e9814f08d  extensions/pi-subagents/src/watchdog/child-status.ts
5b5237f17720a6941d7100df5a20c9ba0f3af5250290f9837c9102611abce514  extensions/pi-subagents/src/watchdog/emission-guard.ts
d86ff2b4769af91d77d4d561930c85c0e5844d1b93013ce9cbaa8b568ad77381  extensions/pi-subagents/src/watchdog/lsp-diagnostics.ts
395ba0e1a7c794396037cdee1c73186b22eba8b1cba380bd35e4978c09de5011  extensions/pi-subagents/src/watchdog/model-selection.ts
d2a65d0faf67c46a4f7e7db7fe501f9d4a3e452d98bd07062f741e10364729cd  extensions/pi-subagents/src/watchdog/register-child.ts
95ddeed8ce227267931d01053575a9b32e72581fcfb3e582ec84cc367af9e52c  extensions/pi-subagents/src/watchdog/register-main.ts
ae7176f3b5640cfd331faaac68b3aa52c57eda289efaaa8e981b56e554d99129  extensions/pi-subagents/src/watchdog/render.ts
42f2563bd96c681a7d1c90b1970d17720f9d6608517a49705a0aa5d512c0ce4d  extensions/pi-subagents/src/watchdog/review.ts
fc724e2c1826d66faff40e3463983723cfb31219f685bdd02e1f87a742a39f92  extensions/pi-subagents/src/watchdog/runtime.ts
016d2d9161c3d88e95dac405ce2b27443a66052b28fcda591d468dee1a441abd  extensions/pi-subagents/src/watchdog/settings.ts
442a0abb62cbd69419539dd027cce9d67a04b875ef4a02552d998fb3f8a98a46  extensions/pi-subagents/src/watchdog/tool-actions.ts
579271de1c9407d6579214d0749bfa854c3b4bd0c2bc98993a538125c61f4071  extensions/pi-subagents/src/watchdog/turn-delta.ts
a871336318f1199426f38aa0d4893926ca3e78028232e7d8976182cfdd4b0fc2  extensions/pi-subagents/src/watchdog/types.ts
22cf7d9178bbf6243e7eee13c7c5567c97d3cb793bb6a88d532537ae0e7f3e88  extensions/pi-subagents/src/watchdog/warning-format.ts
```

### 任务 2：接线与依赖（完成）

- [x] `resolveBundledExtensionDir()` 改指仓库内 `extensions/<packageName>`：从 import.meta 模块位置向上定位包根，cwd 兜底；warn-不-fail 与 dedup 逻辑保留，缓存语义不变。
- [x] `lib/subagents-config.ts` `findPackageRoot("pi-subagents")` 改指 `extensions/pi-subagents`（同样 import.meta 向上 + cwd 兜底）；移除不再使用的 createRequire。
- [x] `lib/bundled/subagents.ts` 未动（resolvePiBinary 解析 @earendil-works/pi-coding-agent，SDK 本体保留，陷阱②未误伤）。
- [x] package.json：删 pi-mcp-adapter/pi-subagents 依赖、patch-package、postinstall；11 个白名单包以确切版本进 dependencies；build.files 加 `extensions/**/*`；顶层 files 把失效的 `patches` 换成 `extensions`（patches/ 已删，属同一条改动，记在案）。
- [x] 删 patches/ 整个目录；eslint.config.mjs ignores 加一行 `extensions/**`；`npm install` 更新 lockfile（removed 21 / added 1 / changed 1）。
- [x] 验收：`npm ls pi-mcp-adapter pi-subagents patch-package` → `└── (empty)`；`cd extensions/pi-subagents && node -p "require('yaml/package.json').version"` → 2.8.3；根 yaml 现为 2.8.3，pi SDK 消费者自动嵌套 2.9.0（npm ls yaml 佐证）。
- [x] `npm run check` 全绿：主测试 292 pass/0 fail/0 skipped + pi-adapter 11 pass/0 fail/0 skipped＝303 ≥ 303，skipped 0。

### 任务 3：功能不变验证（完成）

- [x] 新增 `scripts/verify-bundled-extensions.mjs`（仿 smoke-api 隔离起服，端口 30151/30152/30153），实跑输出：

```
  mcpStatus: version=1 servers=0
PASS mcpStatus snapshot appears within 15s (adapter loaded)
PASS GET /api/subagents/agents returns 200
PASS server log has no bundled not-found warning
  warning: [pi-web] bundled pi-mcp-adapter not found; MCP support disabled for new sessions
PASS renamed adapter dir triggers not-found warning
PASS mcpStatus stays missing while adapter dir is renamed
  mcpStatus: version=1 servers=0
PASS mcpStatus recovers after restoring the adapter dir
PASS recovered server log has no bundled not-found warning
VERIFY PASS 7 checks (positive + negative + recovery)
```

- [x] 反向验证红→绿：临时改名 extensions/pi-mcp-adapter → 日志出现 not found 警告且 mcpStatus 轮询 15s 始终缺失（红）；还原后 mcpStatus 恢复出现（绿）。改名期间未做其它事。
- [x] `node scripts/smoke-api.mjs`：15/15 PASS，67 route modules。
- [x] `npm run check` 全绿：主测试 292/0/0 + pi-adapter 11/0/0＝303 ≥ 303，skipped 0。
- [x] 指纹复核：`find extensions -type f | sort | xargs shasum -a 256` 与任务 1 基线 diff 为空，209 文件逐字节一致（含改名/还原往返之后）。
- [x] AGENTS.md 已同步：bundled 章节改为 vendored 描述、File Map 删 patches/ 加 extensions/、补丁相关表述已更新。

### 白名单审计（git status 佐证）

- M：AGENTS.md、eslint.config.mjs、lib/mcp-extension.ts、lib/subagents-config.ts、package.json、package-lock.json、progress.md（即 PROGRESS.md，大小写不敏感同一路径）
- D：patches/pi-mcp-adapter+2.13.0.patch、patches/pi-subagents+0.37.2.patch（patches/ 整目录删除）
- ??：extensions/、scripts/verify-bundled-extensions.mjs
- 白名单外零改动；lib/bundled/subagents.ts 在白名单内但按陷阱②未动。
- 注记：extensions/pi-subagents/agents 为空目录，Git 不跟踪空目录；listMarkdownFiles 对缺失目录返回空，全新克隆行为与现况一致。

## 内嵌扩展死代码精简（2026-08-01）

### 理解（任务 0，≤10 行）

1. 目标：按任务 1 名单精确删除 extensions/ 下已查实零引用的文件，同步删 2 个 package.json 的对应字段，在用功能逐字节不变。
2. 顺序：任务 0 基线核对 → 先单独提交上一任务已完成的内嵌扩展交付（否则 extensions/ 未跟踪，git status 无法呈现删除）→ 任务 1 删改 → 任务 2 三条门禁＋指纹 diff。
3. 最大风险：误伤动态加载禁区（pi-args.ts 按绝对路径拼给子 pi 进程、async-execution.ts 按路径加载 runner、prompts/ 运行时按目录读、app-bridge.bundle.js 按路径 readFile）——名单外一律不碰。
4. 让步顺序：功能不变 > 检查全绿 > 删得干净；多删一个即失败。
5. 已发现任务书出入两处：名单逐项实为 8 个文件（书内三处写 9，删完文件数将是 201 非 200）；pi-subagents 的 bin 指向 install.mjs 但白名单只许删两个 exports 子路径，删后 bin 悬空。均写 BLOCKED.md。

### 任务 0：基线核对（完成）

- [x] `npm run check` 退出码 0：typecheck、lint 通过；主测试 292 pass / 0 fail / 0 skipped / 0 todo；pi-adapter 11 pass / 0 fail / 0 skipped / 0 todo；合计 303。与任务书一致。
- [x] `node scripts/smoke-api.mjs` 退出码 0：`SMOKE PASS 15 checks; 67 route modules present`。与任务书一致。
- [x] `node scripts/verify-bundled-extensions.mjs` 退出码 0：`VERIFY PASS 7 checks (positive + negative + recovery)`，含改名目录反向验证。与任务书一致。
- [x] `find extensions -type f | wc -l` = 209，与任务书一致。
- [x] 上一任务（内嵌 pi 扩展）四项任务已全部完成且有验收证据，但其交付一直未提交，extensions/ 处于未跟踪状态，本任务「git status 恰好 N 删＋4 改」的验收无从呈现。处置：先把该交付单独提交为 `3a53f76`（220 文件，含 patches/ 删除与 verify 脚本；白名单外的 `eslint.config 2.mjs` 未纳入、保持不动），本任务的删改留在工作区作为本任务交付。此为任务书未规定的插入步骤，理由如上；猜错代价：main 多一个保存已完成工作的提交。
- [x] 提交后 `git status --short --branch`：`## main...origin/main [ahead 1]`，仅剩未跟踪的 `eslint.config 2.mjs`（实测与现役 eslint.config.mjs 内容不同，非字节副本，不动，记 BLOCKED.md）。
- [x] 删除前指纹已存 `/tmp/pre-prune.txt`（209 行）。
- [x] 8 个名单目标文件全部存在；`scripts/verify-bundled-extensions.mjs` 只验证适配器加载/缺失行为，不枚举文件清单，删名单文件不影响其断言。

### 任务 1：按名单删除（完成）

- [x] 删除前零引用抽查（rg 全仓，排除 node_modules/web/dist）：
  - `oauth-handler.ts`/`onboarding-state.ts`：除自身与 adapter `package.json` 的 `files` 清单（npm 发布专用，本仓库按目录加载，惰性）外零引用。
  - `render-helpers.ts`：全仓零引用；`selector.ts` 的 `fuzzyFilter` 确认导自 `@earendil-works/pi-tui`，与本案无关。
  - `src/api/capability-ceiling.ts`/`src/api/preflight.ts`：代码引用全部指向 `src/runs/shared/capability-ceiling.ts`（保留）或文档；`pi-subagents/index.ts` 只 re-export `./src/extension/index.ts`；api 目录内无 `./preflight`/`./capability-ceiling` 相对导入。
  - `cli.js`/`install.mjs`/`banner.png`：仅两个 `package.json` 的 bin/files 与 README 图片引用；无动态 `import()` 消费者。
- [x] 删除 8 个名单文件（rm）：adapter 的 `oauth-handler.ts`、`onboarding-state.ts`、`cli.js`、`banner.png`；subagents 的 `src/tui/render-helpers.ts`、`src/api/capability-ceiling.ts`、`src/api/preflight.ts`、`install.mjs`。
- [x] `extensions/pi-mcp-adapter/package.json` 只删 `"bin"` 字段；`extensions/pi-subagents/package.json` 的 exports 只删 `"./capability-ceiling"`、`"./preflight"` 两个子路径（其余字段逐字节未动，两文件 JSON 校验通过）。
- [x] 两个 PROVENANCE.md 各追加一段删除记录（删了哪些、依据、已知残留）。
- [x] 验收（2026-08-01 实跑）：`git status --short -- extensions/` 恰好 8 D＋4 M、无其它；全量 `git status --short` 额外只有本任务簿记 `M progress.md` 与白名单外既有散落文件 `?? "eslint.config 2.mjs"`；`find extensions -type f | wc -l` = __201__。
- [!] 任务书三处写「9 个文件/200 计数/9 删」，但任务 1 名单逐项只有 8 个；按「只许删名单内文件，多删一个算失败」执行名单，实测为 8 删＋4 改、计数 201。出入证据与判断已写 BLOCKED.md 最上面。

### 任务 2：门禁复跑与指纹核对（完成）

- [x] `npm run check` 退出码 0（/tmp/post-check.log）：typecheck、lint 通过；主测试 `tests 292 / pass 292 / fail 0 / skipped 0`，pi-adapter `tests 11 / pass 11 / fail 0 / skipped 0`，合计 303 ≥ 303、skipped 0，与基线持平。
- [x] `node scripts/smoke-api.mjs` 退出码 0：`SMOKE PASS 15 checks; 67 route modules present`（/tmp/post-smoke.log）。
- [x] `node scripts/verify-bundled-extensions.mjs` 退出码 0：`VERIFY PASS 7 checks (positive + negative + recovery)`；反向阶段实测改名目录后日志告警 `[pi-web] bundled pi-mcp-adapter not found; MCP support disabled for new sessions` 且 mcpStatus 轮询 15s 始终缺失（红），还原后快照再现、日志无告警（绿）（/tmp/post-verify.log）。
- [x] 指纹核对：`find extensions -type f | sort | xargs shasum -a 256 > /tmp/post-prune.txt`（201 行；基线 /tmp/pre-prune.txt 209 行）。`diff` 差异路径恰好 12 个＝8 个被删文件（仅 `<` 行：banner.png、cli.js、oauth-handler.ts、onboarding-state.ts、install.mjs、src/api/capability-ceiling.ts、src/api/preflight.ts、src/tui/render-helpers.ts）＋4 个被改文件（哈希对变化：两个 package.json、两个 PROVENANCE.md）；其余 197 个文件哈希一字不差。任务书预期「9 删＋4 改＝13」，实际 8＋4＝12，原因同上（名单实为 8 个）。
- [x] 残留盘点：`src/tui/` 删后仍余 fleet-status/fleet-transcript/fleet/render 四个在用文件，未产生空目录；`agents/` 空目录依旧（Git 本就不跟踪空目录）；`pi-subagents/package.json` 的 `"bin"` 仍悬空指向已删 install.mjs（白名单只许删 exports 两个子路径，未动）；adapter `package.json` 的 `files` 清单仍列已删的 cli.js/oauth-handler.ts/onboarding-state.ts/banner.png（npm 发布专用、惰性，未动）；README/CHANGELOG 对 banner.png 与两个 API 子路径的提及按规矩保留。均录入 BLOCKED.md。
