# Pi Web - Development Notes

## Quick Start

```bash
npm run dev   # UI port 5173; API port 30141
```

Requires Node.js `>=22.19.0`.

Typecheck: `npm run typecheck`
Lint: `npm run lint`
Full gate: `npm run check`

Next.js is no longer part of the repository; do not run `next build`. `npm run build` writes the Vite production bundle to `web/dist` and should only be used when the task needs production, desktop, or release proof.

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
  ├─ GET /api/sessions ────▶ reads ~/.pi/agent/sessions/   │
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

Development uses Vite on `5173` and proxies `/api` to Hono on `30141`. Production, the CLI, and Electron use one Hono service for both `server/api/**` and `web/dist`. Pi is currently the only registered runtime; the generic kernel is an extension boundary, not proof that other runtimes are supported.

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
  - `<PI_CODING_AGENT_DIR or ~/.pi/agent>/pi-web/kernel.sqlite`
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
hooks/                session, configuration, extension UI, and browser-state hooks
lib/kernel/           runtime-neutral domain and protocol
lib/adapters/pi/      Pi session/event/message/runtime boundary
lib/application/      task/run/artifact/event/capability services and ports
lib/persistence/      SQLite database, migrations, and repositories
lib/rpc/              live session registry, commands, operations, and extension UI
lib/bundled/          bundled MCP and subagent extension specifications
electron/             desktop main process, preload, and launch helpers
scripts/              development, audit, smoke, and release helpers
extensions/           vendored pi extensions (pi-mcp-adapter, pi-subagents), see PROVENANCE.md
```

`scripts/route-inventory.txt` is the exact current list of `server/api/**/route.ts` modules. Use source search for individual component or hook ownership instead of growing another exhaustive map here.

---

## Key Design Decisions & Traps

### Browser JSON requests
- Ordinary JSON endpoints should go through `requestJson()` in `lib/api-client.ts` so serialization, HTTP errors, `{ error }` responses, and empty bodies have one behavior.
- `ApiRequestError` preserves the HTTP status and parsed response body for flows such as dirty-worktree confirmation.
- Keep streaming and non-JSON transports specialized: OAuth `EventSource`, SSE, uploads, and downloads should not be forced through this helper.

### Frontend session hook boundaries
- `useAgentSession` owns session/message state, SSE connection, reconciliation polling, monotonic prompt run ids, and late-event guards.
- Model/tool/thinking state, extension UI state, and timed notices live in their dedicated hooks; keep them independent from the SSE state machine.
- Refactors must preserve the existing reconnect protections unless the event transport itself gains durable replay.

### Frontend panel boundaries
- `ModelsConfig`, `ChatInput`, and `SessionSidebar` keep cross-panel orchestration; self-contained form, popover, auth, attachment, and worktree interaction state lives in their named subdirectories.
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
- `lib/rpc/extension-ui-bridge.ts` owns extension UI requests and decorations; `lib/rpc/standard-command-handlers.ts` owns ordinary query/config commands.
- Pi SDK startup / event / compatibility details remain routed through `lib/adapters/pi/*`; `rpc-manager` is the compatibility facade and complex runtime lifecycle coordinator.

### Fork must destroy the wrapper immediately
`AgentSession.fork()` **mutates the wrapper's inner state in-place** — after fork, `inner.sessionId` is the *new* session's id. If the wrapper stays alive in the registry under the old id, the next request gets the already-forked state and subsequent forks produce a corrupt `parentSession` chain.

**Fix**: `send("fork")` captures `newSessionId`, then calls `this.destroy()` before returning. The next request for the original session reloads a clean AgentSession from the original file.

### Two kinds of branching — don't confuse them
- **Fork** (Fork button on user message): creates a new independent `.jsonl` file. Shown as a child in the sidebar tree via `parentSession` header field.
- **In-session branch** (Continue button / BranchNavigator): calls `navigate_tree` within the same file. Multiple entries share the same `parentId`. Switching between them calls `/api/sessions/[id]/context?leafId=`.

### Session files can be fully rewritten
`parentSession` in the header is **display metadata only** — has zero effect on chat content. Safe to `writeFileSync` the entire file (pi does this itself during migrations). Used when cascade-reparenting children on delete.

### ToolCall field normalization
Pi stores toolCall blocks as `{type:"toolCall", id, name, arguments}` but `ToolCallContent` uses `{toolCallId, toolName, input}`. `PiMessageAdapter` handles this and `lib/normalize.ts` re-exports the same normalization for existing call sites.

### New session tool preset
Tool names are passed at session creation (`POST /api/agent/new` → `toolNames[]`). For existing sessions, the active preset is inferred on mount via `get_tools` → `getPresetFromTools()`. When tools are fully disabled (`toolNames = []`), `rpc-manager.ts` passes an empty tool allow-list and forces `agent.state.systemPrompt = ""` after startup/reload/resource discovery.

### Model defaults for new sessions
`GET /api/models` returns `defaultModel` read from `~/.pi/agent/settings.json`. `ChatWindow` pre-selects this on mount for new sessions.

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

### Plugins and skills
- `/api/plugins` uses pi's `SettingsManager` + `DefaultPackageManager` for global/project package install, remove, update, enable, and disable. Disabling writes empty `extensions/skills/prompts/themes` arrays for that package entry.
- `/api/skills` uses `DefaultResourceLoader` so settings paths, package skills, and project `.agents/skills` are listed the same way the runtime sees them.
- Skill toggling edits only the `disable-model-invocation` frontmatter key on the target `SKILL.md`; keep that surgical so user formatting survives.
- `/api/skills/install` shells through `npx skills add ... --agent pi`; project installs run with the selected cwd.

### Built-in MCP (bundled pi-mcp-adapter)
- `pi-mcp-adapter` is vendored in this repository at `extensions/pi-mcp-adapter` (upstream npm 2.13.0 + pi-web changes, see its `PROVENANCE.md`; same for `extensions/pi-subagents`, upstream 0.37.2). It is not imported as application code. Instead `lib/mcp-extension.ts` resolves the vendored *directory* relative to its own module location (cwd walk as fallback) and `startRpcSession()` passes it via `resourceLoaderOptions.additionalExtensionPaths` — the exact same SDK loading path as `pi install npm:pi-mcp-adapter`. Every session automatically gets the ~200-token `mcp` proxy tool. The vendored code is excluded from typecheck and lint like a `node_modules` copy; edit it only deliberately and keep `scripts/verify-bundled-extensions.mjs` green.
- Dedup: if the user already has the adapter installed as a pi package (SettingsManager global/project packages), injection is skipped so the extension never loads twice.
- Status: the adapter publishes `MCP_STATUS_EVENT` (`pi-mcp-adapter/status/v1`) snapshots on the resource-loader event bus. `rpc-manager` subscribes, caches the latest snapshot on the wrapper (also emitted as an `mcp_status` SSE event and included in `get_state`), and `/api/mcp/status?sessionId=` serves it to the UI. The first snapshot right after init can be empty; server entries appear once metadata bootstrap finishes.
- Config: `lib/mcp-config.ts` mirrors the adapter's 6-layer file precedence (`~/.config/mcp/mcp.json` → `~/.agents/mcp.json` → `~/.agents/mcp/mcp.json` → `<agentDir>/mcp.json` → `<cwd>/.mcp.json` → `<cwd>/.pi/mcp.json`). Enable/disable only writes the `disabled` key in `.pi/mcp.json` (same as `/mcp disable|enable`). Add/edit/remove only touch the two pi-web-managed targets: project `.mcp.json` and global `~/.config/mcp/mcp.json`; servers defined elsewhere are toggle-only in the UI. Files that would end up as `{"mcpServers": {}}` are deleted instead.
- Secrets (env/header values, bearerToken, oauth.clientSecret) are masked as `***` in GET responses; on save, unchanged `***` values are restored from the previous entry server-side.
- The vendored adapter build removes `/mcp` and `/mcp-auth`. A live web session now performs reconnect, OAuth start, and logout through the adapter control channel exposed by `/api/mcp/action`.

### Auth and model config
- `ModelsConfig` combines models from `~/.pi/agent/models.json` with provider auth status from pi's `AuthStorage`/`ModelRegistry`.
- OAuth/device-code/manual-code flows are streamed by `GET /api/auth/login/[provider]`; manual code responses POST back with a short-lived token stored in `globalThis.__piLoginCallbacks`.
- API-key routes store and remove keys through `AuthStorage`. Status endpoints must never return the raw key.
- The model test route is `server/api/models-config/test/route.ts`; `server/api/models/test/` is not a real route.

### Completion sound
- `hooks/useAudio.ts` stores the toggle in `localStorage` as `pi-sound-enabled` and reuses one `AudioContext`.
- Browser autoplay policy means sound must be unlocked from a user gesture; `ChatInput` calls the unlock hook from interactive controls, and `ChatWindow` plays the tone from `onAgentEnd`.

### Exported session HTML
- `/api/sessions/[id]/export` delegates to pi's export helper, then patches recursive tree helpers in the generated HTML to iterative versions so very deep linear sessions do not overflow the browser call stack.

## Pi Session File Format

Location: `~/.pi/agent/sessions/<encoded-cwd>/<timestamp>_<uuid>.jsonl`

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
