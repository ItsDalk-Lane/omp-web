# Pi Web - Development Notes

## Quick Start

```bash
npm run dev   # UI port 5173; API port 30141
```

Requires **bun ≥1.2** for the API server (the oh-my-pi runtime's `@oh-my-pi/pi-natives` uses Bun-only APIs) and **Node.js `>=22.19.0`** for the Vite dev server, typecheck, and lint. `bin/runtime.js` discovers bun via `PI_WEB_BUN_BIN` or PATH.

Typecheck: `npm run typecheck` (Node + tsc)
Lint: `npm run lint` (Node + eslint)
Tests: `npm run test` (bun — omp loads only under bun)
Full gate: `npm run check`

`npm run build` writes the Vite production bundle to `web/dist` and should only be used when the task needs production, desktop, or release proof.

## Runtime: oh-my-pi (omp) core

pi-web runs on **@oh-my-pi/pi-coding-agent@18.1.17** (a Bun-first fork of pi-mono), not the upstream `@earendil-works/pi-*` SDK.

- **Why bun is mandatory**: omp's `@oh-my-pi/pi-natives` (Rust addon loader) and `@oh-my-pi/pi-utils` use Bun-only globals (`import.meta.dir`, top-level `Bun.env`). Node cannot load `createAgentSession` under any flag; bun loads it natively.
- **Why persistence uses `bun:sqlite`**: bun has no `node:sqlite` built-in. `lib/persistence/sqlite-driver.ts` is the single seam that re-exports bun:sqlite; flip it back to `node:sqlite` if the runtime ever returns to Node.
- **Config dir**: `~/.omp/agent` (omp default). `PI_CODING_AGENT_DIR` is still honored by omp as an override. Old `~/.pi/agent` sessions are NOT migrated — fresh start by decision. omp maintains a SQLite index (`~/.omp/agent/agent.db`, `models.db`) alongside the `.jsonl` session files; the `.jsonl` files are still the source of truth for session content.
- **Built-in features disabled in web sessions**: `createAgentSession` is called with `enableMCP: false`, `disableExtensionDiscovery: true`, `spawns: ""` (no MCP manager, no auto-discovered extensions, no subagent task tool).
- **Test runner**: `bun test`. `lib/http-dispatcher.test.mjs` is skipped under bun (undici proxy agent doesn't drive bun's native fetch; bun proxy config goes through `BUN_HTTP_PROXY` / bunfig.toml).

## Releasing the Desktop App

- Version numbers must be **plain semver** (`0.8.2`, not `0.8.1-fork.0`) — prerelease-style versions make electron-updater derive a bogus update channel.
- Release flow:
  1. Bump `"version"` in `package.json` and `package-lock.json`, run the release gate, and commit.
  2. `git push origin main`
  3. `git tag v<version> && git push origin v<version>`
  4. `.github/workflows/release.yml` builds the Windows NSIS installer, then the universal macOS DMG, and publishes both to GitHub Releases (uses the built-in `GITHUB_TOKEN`, no secrets to configure).
- Packaged clients check GitHub Releases ~15s after startup, download in the background, and prompt to restart when ready. 帮助 → 检查更新 triggers a manual check with feedback dialogs.
- Local fallback: `GH_TOKEN=<token> npm run release:win` (or `release:mac` on macOS) publishes from your machine.
- The app is unsigned, so Windows SmartScreen will warn on install/update — expected.
- macOS: the workflow's `build-macos` job produces a universal (arm64 + x64) DMG. It is intentionally **unsigned** (`identity: null`), so:
  - first launch requires right-click → 打开 (or `xattr -dr com.apple.quarantine /Applications/Pi\ Web\ Desktop.app`);
  - **macOS auto-update does not work without a code signature** (Squirrel.Mac requirement) — Mac users update by downloading the new DMG from Releases manually. Windows clients auto-update normally. Enabling Mac auto-update later requires an Apple Developer account ($99/yr) + signing/notarization secrets in CI.
- The macOS job runs after the Windows job (`needs:`) because concurrent electron-builder publishes to the same Release can create duplicate draft releases.
- Three release-pipeline traps found while stabilizing v1.0.0:
  - The workflow **pre-creates the GitHub Release** (`gh release create --generate-notes`) before electron-builder runs. Without it, electron-builder's per-artifact publishers race to create the release themselves; the loser gets `422 already_exists` and fails the job mid-upload (that's how a release can end up with a `.blockmap` but no `.exe`).
  - electron-builder leaves a pre-existing release as **draft** after uploading assets, so the macOS job ends with an explicit `gh release edit --draft=false`.
  - The universal DMG merge requires `mac.x64ArchFiles: "**/node_modules/**"` — dependency native binaries (`.node` prebuilds AND extensionless executables like `recheck-macos-arm64/recheck`) are byte-identical in the x64/arm64 app bundles, and `@electron/universal` refuses to merge identical Mach-O files unless this rule covers them. Files with genuinely different per-arch bytes are still lipo'd normally; this rule only matches identical ones. Note this means Intel (x64) Macs get arm64-only copies of a few optional native helpers (napi keyring, recheck) — a pre-existing limitation of shipping per-arch npm optional deps in a universal build.

---

## Architecture

```
Browser                 Hono API Server             AgentSession (in-process)
  │                        │                               │
  ├─ GET /api/sessions ────▶ reads ~/.omp/agent/sessions/  │
  ├─ GET /api/sessions/[id] reads .jsonl file directly     │
  ├─ GET /api/agent/running/events ───▶ running id SSE     │
  │                        │                               │
  ├─ send message ─────────▶ POST /api/agent/[id]          │
  │                        │   startRpcSession() ─────────▶│ createAgentSession()
  │                        │   session.send(cmd) ─────────▶│ session.prompt()
  │                        │                               │
  ├─ SSE connect ──────────▶ GET /api/agent/[id]/events    │
  │                        │   session.onEvent() ◀─────────│ session.subscribe()
  │◀── data: {...} ─────────│                               │
```

Development uses Vite on `5173` and proxies `/api` to Hono on `30141`. Production, the CLI, and Electron use one Hono service for both `server/api/**` and `web/dist`. Pi is currently the only registered runtime; the generic kernel is an adaptation boundary, not proof that other runtimes are supported.

oh-my-pi migration phase 1 removed bundled MCP/subagents, plugin and skill management, the Pi extension runtime, and web model/auth management.

## Phase 2 Kernel Baseline (General Agent Kernel)

- `lib/kernel/**` now defines shared, runtime-agnostic domain/protocol primitives:
  - `Task`, `Run`, `Artifact`, `WorkspaceView`
  - `RuntimeCommand` discriminated union
  - `KernelEvent` v1 envelope + decoder/factory
- `lib/kernel/**` must stay free of:
  - Pi SDK imports
  - React / Next.js imports
  - Node-only modules (`fs`, `path`, `crypto`, etc.)
- Pi-specific mapping remains in `lib/adapters/pi/**`:
  - Session projection: `SessionInfo -> Task + default Run`
  - Native event translation: `Pi event -> KernelEvent`
- Branch semantics remain unchanged:
  - **Fork** creates a new session file and now projects to a new Task with `parentTaskId`
  - **In-session branch** (`navigate_tree`) stays in the same Task/Run
- `agent_end` is **operation-level completion**, not Task completion.
  - Task persistence/completion workflows are intentionally out of scope for this phase.
- File viewing is now Artifact-based:
  - `filePath -> Artifact` via `lib/artifacts/file-artifact.ts`
  - UI selection uses renderer registry (`components/artifacts/*`)
  - `FileViewer` remains the backward-compatible entry point.
- Workbench model is generalized:
  - tabs use `WorkbenchTab` (`artifact` or `view`) instead of hard-coding `filePath`
  - chat/file panes keep current layout; wrappers (`ChatWorkspaceView`, `ArtifactWorkspaceView`) provide view boundaries.

**Session browsing** (read-only): reads `.jsonl` files through SDK `SessionManager` helpers and `lib/session-reader.ts` — no AgentSession created.  
**Sending a message**: `startRpcSession()` in `lib/rpc-manager.ts` creates an AgentSession in-process.

## Phase 3 Durable Runtime Baseline

- Persistent local runtime state now lives in SQLite under:
  - `PI_WEB_DATA_DIR`, or
  - `<PI_CODING_AGENT_DIR or ~/.omp/agent>/pi-web/kernel.sqlite`
- Keep the layering strict:
  - `lib/kernel/**`: pure domain/protocol types only
  - `lib/application/**`: ports + services using kernel types
  - `lib/persistence/**`: SQLite adapters only, never imported by client code
- `server/api/tasks/**` is now the durable task surface:
  - `/api/tasks/resolve` maps `runtimeKind + nativeRuntimeId` to persistent Task/Run
  - `/api/tasks/[taskId]` accepts only durable `TaskId`
- `PiSessionReconciler` is the only place that should import/sync Pi sessions into persistent Task/Run state.
- `AppShell` must resolve active Task/Run through the task API, not via client-side `projectPiSession()`.
- Event durability split:
  - Journal durable task/run/artifact/operation/capability/compaction/retry events
  - Do not persist streaming token/message bodies by default
- Service restart rule:
  - any persisted `running` run without a live in-memory runtime becomes `interrupted`
  - do not auto-replay prompts or tools

---

## File Map

```
web/                  Vite entrypoint and global styles
server/               Hono service, route discovery, and server/api/** route modules
components/           React workbench and feature panels
hooks/                session, configuration, and browser-state hooks
lib/kernel/           runtime-neutral domain and protocol
lib/adapters/pi/      Pi session/event/message/runtime boundary
lib/application/      task/run/artifact/event/capability services and ports
lib/persistence/      SQLite database, migrations, and repositories
lib/rpc/              live session registry, commands, and operations
electron/             desktop main process, preload, and launch helpers
scripts/              development, audit, smoke, and release helpers
```

`scripts/route-inventory.txt` is the exact current list of `server/api/**/route.ts` modules. Use source search for individual component or hook ownership instead of growing another exhaustive map here.

---

## Key Design Decisions & Traps

### Browser JSON requests
- Ordinary JSON endpoints should go through `requestJson()` in `lib/api-client.ts` so serialization, HTTP errors, `{ error }` responses, and empty bodies have one behavior.
- `ApiRequestError` preserves the HTTP status and parsed response body for flows such as dirty-worktree confirmation.
- Keep streaming and non-JSON transports specialized: SSE, uploads, and downloads should not be forced through this helper.

### Frontend session hook boundaries
- `useAgentSession` owns session/message state, SSE connection, reconciliation polling, monotonic prompt run ids, and late-event guards.
- Model/tool/thinking state and timed notices live in their dedicated hooks; keep them independent from the SSE state machine.
- Refactors must preserve the existing reconnect protections unless the event transport itself gains durable replay.

### Frontend panel boundaries
- `ChatInput` and `SessionSidebar` keep cross-panel orchestration; self-contained popover, attachment, and worktree interaction state lives in their named subdirectories.
- Worktree loading remains in `SessionSidebar` because project grouping depends on the loaded project root; create/remove/confirmation UI belongs to `session-sidebar/WorktreeSwitcher`.
- Moving panels must preserve focus, outside-click, keyboard, and dirty-worktree confirmation behavior.

### Frontend shared workspace state
- `lib/workspace-store.ts` owns only shared navigation/workspace state: selected session, new-session cwd, active cwd, and active project root.
- Components should subscribe with focused selectors. Session selection and new-session transitions must use the atomic store actions so session/cwd/project state cannot temporarily disagree.
- Keep worktree response snapshots, unread session ids, form drafts, modal visibility, and message/stream state local to their current owners.
- `AppShell` still owns URL updates, mobile drawer behavior, chat remount/reset, and other orchestration side effects; do not move those effects into the store.

### AgentSession lifecycle (`lib/rpc-manager.ts`)
- One `AgentSessionWrapper` per session id, keyed in `globalThis.__piSessions`
- `globalThis` keeps one process-wide registry shared by all route modules; a plain module-level Map can split across separately loaded module instances
- Idle timeout: 10 minutes. Concurrent `startRpcSession()` calls share a single start Promise (`globalThis.__piStartLocks`)
- `lib/rpc/session-registry.ts` owns the global registry, start locks, and running-session broadcasts.
- `lib/rpc/standard-command-handlers.ts` owns ordinary query/config commands.
- Pi SDK startup / event / compatibility details remain routed through `lib/adapters/pi/*`; `rpc-manager` is the compatibility facade and complex runtime lifecycle coordinator.

### Fork must destroy the wrapper immediately
omp's `AgentSession.branch(entryId)` creates a new `.jsonl` file at the fork point and **switches the current session onto it in-place** — after `branch()`, `inner.sessionManager.getSessionId()`/`getSessionFile()` point at the *new* file. If the wrapper stays alive in the registry under the old id, the next request gets the already-branched state.

**Fix**: `send("fork")` awaits `inner.branch(entryId)`, reads the new session id from `inner.sessionManager.getSessionId()`, then calls `this.destroy()` before returning. The next request for the original session reloads a clean AgentSession from the original file. (omp's `fork()` method forks the *entire* current session; pi-web's Fork button wants to branch at a specific user message, so it uses `branch(entryId)` instead.)

### Two kinds of branching — don't confuse them
- **Fork** (Fork button on user message): creates a new independent `.jsonl` file. Shown as a child in the sidebar tree via `parentSession` header field.
- **In-session branch** (Continue button / BranchNavigator): calls `navigate_tree` within the same file. Multiple entries share the same `parentId`. Switching between them calls `/api/sessions/[id]/context?leafId=`.

### Session files can be fully rewritten
`parentSession` in the header is **display metadata only** — has zero effect on chat content. Safe to `writeFileSync` the entire file (omp does this itself during migrations and atomic rewrites). Used when cascade-reparenting children on delete.

### ToolCall field normalization
Pi stores toolCall blocks as `{type:"toolCall", id, name, arguments}` but `ToolCallContent` uses `{toolCallId, toolName, input}`. `PiMessageAdapter` handles this and `lib/normalize.ts` re-exports the same normalization for existing call sites.

### New session tool preset
Tool names are passed at session creation (`POST /api/agent/new` → `toolNames[]`). For existing sessions, the active preset is inferred on mount via `get_tools` → `getPresetFromTools()`. When tools are fully disabled (`toolNames = []`), `rpc-manager.ts` passes an empty tool allow-list and forces `agent.state.systemPrompt = ""` after startup and reload.

### Tool registration is config-gated, not checkbox-gated
The Tools-tab catalog (`lib/tool-presets.ts`) is a hardcoded superset of names omp *can* register. What a session actually registers is decided by omp's `createTools` gate on `~/.omp/agent/config.yml` settings (`github.enabled`, `checkpoint.enabled`, `memory.backend`, `autolearn.enabled`, …), and `setActiveToolsByName()` silently drops names absent from the registry — checking a box for an unregistered tool is a no-op. `ask` additionally requires `hasUI` (see next section). With the current user config all 29 catalog tools register; if a checkbox seems ignored, check the omp settings gate first.

### Interactive tools (`ask`) and the web UI bridge
pi-web creates sessions with `hasUI: true` (omp `rpc-ui` precedent) and installs `AskBridge` (`lib/rpc/ask-bridge.ts`) via `createAgentSession()`'s `setToolUIContext`. Interactive `ExtensionUIContext` calls (`askDialog`/`select`/`editor`/`confirm`/`input`) become pending requests surfaced on the same SSE stream as a `piWebChannel: "ask"` side-channel envelope — deliberately NOT KernelEvents and never journaled — and are answered via `POST /api/agent/[id]/ask`. The SSE route re-delivers still-pending requests after (re)connect so a refresh mid-ask restores the dialog; wrapper destroy cancels everything. `server/index.ts` sets `PI_NOTIFICATIONS=off` (ask's terminal notification would write BEL bytes to server stdout). Timeouts honor `ask.timeout` by auto-selecting the recommended option server-side; browser cancel resolves `undefined` → AskTool aborts the turn, matching CLI Esc semantics.

### Model defaults for new sessions
`GET /api/models` returns the models plus `defaultModel` resolved from omp config (`~/.omp/agent/models.yml` via `ModelRegistry`, default role via `Settings.loadReadOnly()`). `ChatWindow` pre-selects this on mount for new sessions. Thinking levels are per-session (`session.getAvailableThinkingLevels()`); the list endpoint returns an empty thinking-levels map.

### SSE reconnect on page refresh mid-stream
On `ChatWindow` mount, `GET /api/agent/[id]` is called. If `state.isStreaming === true`, SSE is reconnected automatically. `thinkingLevel` and `isCompacting` are also synced from this response.

- Durable runtime events carry the journal sequence as the SSE `id`.
- Automatic reconnect uses `Last-Event-ID`; manually recreated streams use `?since=<sequence>`.
- Replay is scoped to the active Task/Run and includes only durable journal events. Streaming token/message bodies still recover from the current session snapshot and are not persisted by default.

### Compaction SSE events
Newer pi emits `compaction_start` / `compaction_end`; older versions emitted `auto_compaction_start` / `auto_compaction_end`. `PiEventAdapter` normalizes both variants into `compaction_start` / `compaction_end` before they reach React hooks. Manual compact is a blocking POST — the button stays disabled until the response returns.

### Running state SSE + reconciliation
- The sidebar listens to `/api/agent/running/events`, backed by `subscribeRunningSessions()` in `lib/rpc-manager.ts`, so running badges update without polling.
- `useAgentSession` still treats per-session SSE as primary for chat events, but while a run is active it periodically calls `GET /api/agent/[id]` and also reconciles on `visibilitychange`/`online`. This fixes missed `agent_end` events from background tabs or half-open connections.
- Keep the 15-second reconciliation poll until browser disconnect/background-tab evidence proves durable replay is sufficient for operation completion and snapshot recovery.
- Prompt runs use a monotonic run id; late SSE or slow reconciliation responses from an old run must be ignored so they cannot resurrect stale streaming bubbles.

### Worktrees and project grouping
- `lib/worktree.ts` resolves linked worktree top-levels back to the main repo `projectRoot`; `listAllSessions()` attaches that to each `SessionInfo` so all worktrees for one repo are grouped together in the sidebar.
- Worktree operations are served by `/api/worktrees` and guarded by the same allowed-root rules as `/api/files`.
- New worktrees are created under `<repoRoot>-worktrees/<sanitized-branch>`. Existing branches are reused; otherwise `git worktree add -b` creates the branch.
- Removing a dirty worktree returns `409` with `{ dirty: true }` so the UI can ask before retrying with `force`.
- Sessions whose cwd points at a removed worktree are inferred back into the main project instead of becoming a phantom project row.

### File access allow-list
- `/api/files` is intentionally not a general filesystem browser. Allowed roots come from session cwds, their resolved project roots, `~/pi-cwd-*`, and roots explicitly added with `allowFileRoot()`.
- `/api/cwd/validate`, `/api/default-cwd`, and `/api/worktrees` call `allowFileRoot()` when they make a new location browsable.

### Extensions, skills, and prompts
- Web sessions pass `disableExtensionDiscovery: true` to the SDK resource loader. User-installed Pi extensions, their tools/slash commands/UI, and lifecycle hooks do not run in Pi Web.
- SDK skill and prompt-template loading remains enabled. `get_commands` reads those resources directly from the live session.
- Plugin and skill installation/toggling are no longer web features; manage those resources outside Pi Web during the migration.

### Model discovery and auth
- `GET /api/models` is read-only and returns the models plus `defaultModel` resolved from omp configuration. `ModelSelector` and `set_model` still switch the model inside a live session.
- **Storage layout (pi-Desktop-style single-owner documents)**:
  - `~/.omp/agent/models.yml` — user providers incl. added models and the inline-key mirror. `lib/models-config-store.ts` is the ONLY writer; every mutation goes through `mutateModelsDocument()` (in-process promise chain + omp's `withFileLock` from `@oh-my-pi/pi-coding-agent/config/file-lock`), validates against the SDK schema, then atomically replaces the file (chmod 0600).
  - `~/.omp/agent/agent.db` (`AuthStorage`) — API keys. Credential writes happen BEFORE the yml write so the yml mirror always reflects the newest key.
  - `~/.omp/agent/config.yml` (omp `Settings` API — NEVER raw writes, and NEVER `settings.yml`: omp only reads `config.yml`, so the old settings.yml writers silently no-opped) — `enabledModels` (selector scope), `disabledProviders`, `modelRoles.default`.
- **Wholesale document API**: `GET/PUT /api/models-config` returns/replaces the ENTIRE user-providers document in one locked write. Providers absent from the PUT body are deleted (credentials included); `apiKeys` map saves/rotates keys; `removeApiKeys` removes them. There are no per-provider incremental merges left — that was the source of the lost-models races. `server/api/models/index/**` retains only the per-provider action endpoints (`[name]/models`, `/refresh`, `/discovery`, `/disabled`); test lives at `/api/models-config/test`.
- **⚠️ SDK parse cache (found the "saved but nothing changes" bug)**: omp's `ModelsConfigFile` is a module-level singleton whose `tryLoad()` caches its parse FOREVER (`config-file.ts`: `if (this.#cache) return this.#cache`). Writing models.yml around it leaves every in-process `ModelRegistry` on the boot-time snapshot — saves look ignored until the process restarts. `writeRawConfig` therefore calls `ModelsConfigFile.invalidate()` after every write; ANY new direct yml write path must go through `mutateModelsDocument` to inherit this. Related trap: omp's schema requires a `cost` object to carry ALL FOUR number keys — partial costs are zero-filled by `normalizeAddedModelEntries`, and the enabled-models route surfaces registry load errors as panel warnings instead of silently hiding custom models.
- **Key mirror + model protection**: omp's validator refuses provider entries that define custom models without an inline `apiKey` (even when the key is in agent.db), so any entry with `models` mirrors the db key into yml. Removing a key while the provider still has added models returns 409 (`ProviderModelsNeedKeyError`) — the old code silently deleted the models. A key-only built-in add writes no yml entry (a bare shell would be invalid yml); a model-less builtin entry is kept only when it carries a validator-accepted field (baseUrl/headers/compat/discovery/...). Untouched providers keep whatever inline key omp/CLI wrote.
- **Selector scope = omp `enabledModels`** (config.yml, edited via `GET/PUT /api/models/enabled`): glob-aware via the SDK's own `filterAvailableModelsByEnabledPatterns`, shared with the CLI and live sessions so selector and sessions can't disagree. Empty/absent = show everything. A non-empty scope matching ZERO models falls back to showing everything plus `modelWarning` — never an empty selector. Unmatched patterns surface as warnings on save. The old pi-web `visibleModels` app setting is migrated one-shot into `enabledModels` (`migrateLegacyVisibleModelsIfNeeded`) and dropped from `/api/settings`.
- **Selector robustness**: `GET /api/models` self-heals a shadow-poisoned `models.db` on read (`healShadowedProviders` sweeps every provider with yml-added models; `repairModelCacheIfShadowed` counts the DISTINCT id union since same-id yml entries patch bundled rows instead of appending), and registry/config errors surface as `modelError` instead of a silent empty list. Client: `modelError`/`modelWarning` render as banners above the composer; Providers-tab mutations dispatch `pi-web:app-settings-updated`, which makes `useAgentSession` refetch models immediately (no 60s TTL wait).
- **Default model**: `PUT /api/models/default` sets/clears `modelRoles.default` via the Settings API (empty strings clear — the previous revision rejected the empty form, so "取消默认" always errored).
- **Local auto-detected providers**: omp implicitly probes ollama / llama.cpp / lm-studio on localhost (`LOCAL_AUTO_DETECT_PROVIDER_IDS` in lib/builtin-providers.ts). The Providers tab lists them separately with an enable/disable switch backed by `disabledProviders` in config.yml; the model-manager "rescan" action forces `registry.refreshProvider(name,"online")` to clear ghosts.
- **Live model fetch (pi-web snapshot + omp discovery)**: the manager's "auto-fetch latest models" toggle runs `lib/live-discovery.ts` — it fetches `${base}/models` (falling back to `${base}/v1/models`) because omp's own `openai-models-list` discovery force-normalizes any baseUrl to `/v1`, which 404s for `/v4`-shaped providers like zhipu. Fetched ids merge into the added-models list under the file lock (`mergeAddedModels` — deduped, never clobbers concurrent editor saves). For /v1-shaped bases omp discovery is additionally enabled for continuous background updates. Force-refreshing a custom-model provider without discovery drops its bundled models AND poisons the model cache — guarded by skipping that refresh path and healing on read.
- **Web-managed built-in providers**: the tab lists the bundled catalog (`CATALOG_PROVIDERS` from `@oh-my-pi/pi-catalog/provider-models`, wrapped by `lib/builtin-providers.ts` — never hardcode provider-name sets). Rows whose credentials are OAuth/cloud-based (`cliManaged`, no env vars) remain read-only. Auth state comes from `AuthStorage.getCredentialOrigin` — `kind: "env"` means the active credential is an env var, anything else counts as stored.
- **OAuth login and model discovery**: still go through the omp CLI (`omp login`, `omp models`). The picker marks those rows as CLI-managed instead of offering a web flow.
- **Models config UI (pi-Desktop layout)**: the sidebar settings menu has a dedicated 模型 entry opening `components/workspace/ModelsConfig.tsx` — a full-screen master/detail dialog (left tree: authenticated providers with status dots, custom providers with nested model rows and per-provider "+ Model"; right pane: credential card / provider fields / model detail editor; footer Cancel/Save). Support pieces live in `components/models-config/`: `Fields.tsx` (form primitives), `ProviderModelsPanel.tsx` (per-provider visibility checkboxes over `/api/models/enabled`, glob-collapsing scope editor via `buildScopePayload`, fetch-latest via `[name]/refresh`, per-row default-model star). The whole providers document is edited as a local draft and replaced by ONE `PUT /api/models-config` on Save; typed-but-unsaved keys ride along in the same request's `apiKeys`. Credential-card key writes for built-ins always send the CURRENTLY SAVED document fetched fresh — never a partial one. `pi-web:app-settings-updated` is dispatched after saves so the chat selector refetches immediately. NOTE: Save does NOT touch the selector scope — a former "auto-merge defined models into the whitelist" step kept re-enabling models the user had explicitly hidden, so it was removed; when an `enabledModels` whitelist exists, newly added models are hidden until checked in the visibility panel (same semantics as the CLI). The former ProvidersTab/BuiltinProviderPicker/ProviderModelManager/ProviderEditor components were removed; Advanced Settings keeps only Workspace + Tools tabs.
- **Regression tests**: `lib/models-config-store.test.mjs` spawns `lib/models-config-store.isolated.mjs` as a bun subprocess with `PI_CODING_AGENT_DIR` pointed at a temp dir (omp's `getAgentDir()` snapshots the env at import time, so in-process env mutation cannot isolate the files). It covers wholesale save/mirror, missing-key rejection, key-removal protection, delete-by-absence, validation leaving the file untouched, inline-key preservation, concurrent-save serialization, merge dedupe, and config.yml round-trips.

### Completion sound
- `hooks/useAudio.ts` stores the toggle in `localStorage` as `pi-sound-enabled` and reuses one `AudioContext`.
- Browser autoplay policy means sound must be unlocked from a user gesture; `ChatInput` calls the unlock hook from interactive controls, and `ChatWindow` plays the tone from `onAgentEnd`.

### Exported session HTML
- `/api/sessions/[id]/export` calls omp's `exportFromFile` (from `@oh-my-pi/pi-coding-agent/export/html`), which returns the self-contained HTML string directly. The old pi-era `patchExportHtml` (rewriting recursive `sortChildren`/`mapNodes`/`markActive` to iterative) was removed — omp's template is minified and the identifiers no longer exist; stack-safety is now omp's responsibility.

## Pi Session File Format

Location: `~/.omp/agent/sessions/<encoded-cwd>/<timestamp>_<uuid>.jsonl`

```jsonl
{"type":"session","version":3,"id":"<uuid>","timestamp":"...","cwd":"/path","parentSession":"/abs/path/to/parent.jsonl"}
{"type":"model_change","id":"<8hex>","parentId":null,"provider":"zenmux","modelId":"claude-sonnet-4-6","timestamp":"..."}
{"type":"message","id":"<8hex>","parentId":"<8hex>","message":{"role":"user","content":"..."}}
{"type":"message","id":"<8hex>","parentId":"<8hex>","message":{"role":"assistant","content":[...],...}}
{"type":"message","id":"<8hex>","parentId":"<8hex>","message":{"role":"toolResult","toolCallId":"...","content":[...]}}
{"type":"compaction","id":"<8hex>","parentId":"<8hex>","summary":"...","firstKeptEntryId":"<8hex>","tokensBefore":N}
{"type":"session_info","id":"...","parentId":"...","name":"user-defined name"}
```

`entryIds[]` in `SessionContext` is a parallel array to `messages[]` — maps each displayed message back to its `.jsonl` entry id, used for fork and navigate_tree calls.

---

## CSS Variables (`web/globals.css`)

Use the variables declared in the stylesheet as the source of truth rather than copying an incomplete list here. Keep the shared mobile breakpoint in `hooks/useIsMobile.ts` aligned with its `640px` media query.
