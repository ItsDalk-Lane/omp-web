# Pi Web

[中文文档](./README.zh-CN.md)

Local web and desktop workbench for the [oh-my-pi coding agent](https://github.com/can1357/oh-my-pi), with a durable task/run layer around omp sessions.
This repository is a maintained fork of [agegr/pi-web](https://github.com/agegr/pi-web), and keeps upstream attribution while focusing on project-specific runtime, adapter, and compatibility work. Pi is currently the only registered runtime, running on **@oh-my-pi/pi-coding-agent 18.1.17**.

## Quick Start

**Clone and run locally (recommended for this fork):**

Requires Node.js `>=22.19.0`.

```bash
git clone https://github.com/ItsDalk-Lane/pi-web.git
cd pi-web
npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173). Development runs the Vite page server on port `5173` and the API server on port `30141`; the development command does not open a browser automatically.

If you need the upstream published package, use `@agegr/pi-web` instead of this fork.

**Production CLI options (after `npm run build`):**

```bash
node bin/pi-web.js --port 8080              # custom port
node bin/pi-web.js --hostname 127.0.0.1     # local access only
node bin/pi-web.js -p 8080 -H 127.0.0.1     # combine options
node bin/pi-web.js --no-open                # do not open the browser automatically

PORT=8080 node bin/pi-web.js                # environment variable is also supported
PI_WEB_HOSTNAME=0.0.0.0 node bin/pi-web.js  # expose to LAN (use only on trusted networks)
PI_WEB_NO_OPEN=1 node bin/pi-web.js         # useful when running as a background service
```

By default the server binds to `127.0.0.1` and does not require a user login. If you bind to a non-loopback address, keep it on a trusted network. `PI_WEB_LAN_API_TOKEN` is for direct API clients or a production reverse proxy that injects the header; it is not a browser login or complete protection for the LAN development UI.

## HTTP Proxy

Pi Web reads the standard `HTTP_PROXY`, `HTTPS_PROXY`, and `NO_PROXY` environment variables for server-side model and API requests.

On macOS or Linux:

```bash
HTTP_PROXY=http://127.0.0.1:7890 \
HTTPS_PROXY=http://127.0.0.1:7890 \
NO_PROXY=localhost,127.0.0.1 \
npm run dev
```

On Windows PowerShell:

```powershell
$env:HTTP_PROXY = "http://127.0.0.1:7890"
$env:HTTPS_PROXY = "http://127.0.0.1:7890"
$env:NO_PROXY = "localhost,127.0.0.1"
npm run dev
```

## Features

- **Pick work back up**: browse previous pi conversations by project without digging through terminal history or session paths.
- **Try different directions safely**: continue from an earlier message or fork a session into a separate route.
- **Work across branches**: switch Git worktrees from the sidebar so new sessions and the Explorer follow the checkout you choose.
- **Chat beside the project**: browse files on the left and preview source, docs, images, audio, and PDFs on the right while the agent works.
- **Reference exact file lines**: select lines in File Viewer and use the toolbar button or `Ctrl/Cmd+I` to insert `@file:start-end` mentions into chat.
- **Better Markdown rendering**: Mermaid diagrams support source/preview switching and zoom viewer; local markdown image links render directly from the file API.
- **See session state clearly**: context usage, cost, compaction state, and system prompt details are visible from the top bar.
- **Switch models per session**: choose from Pi's read-only model list without leaving the conversation.
- **Track durable work**: sessions now reconcile into persistent Tasks/Runs with an event journal and artifact catalog that survive server restarts.

## First-time provider setup

For **OAuth-based** providers (Anthropic / OpenAI / Google), use the **omp CLI** (`omp` command, bundled in `@oh-my-pi/pi-coding-agent`), which writes to `~/.omp/agent/`:

```bash
# Log in to a provider (opens browser / prompts for key)
omp login

# Or edit model/provider config directly
# ~/.omp/agent/models.yml
```

For **custom API-key providers** (OpenAI-compatible endpoints, Anthropic proxy, Google Gemini API key, local Ollama / vLLM, etc.), open **Settings → Advanced → Providers** in the web UI to add the provider, base URL, and API key without leaving the browser. The key is stored in `~/.omp/agent/agent.db` (encrypted at rest by the OS) and is never echoed back — only a masked form is shown after saving.

Pi Web reads this directory at startup. After setup, new sessions can pick the configured provider/model from the chat input's model selector.

## Notes

- **Data directory**: Pi Web reads `~/.omp/agent/sessions` by default. Set `PI_CODING_AGENT_DIR` to point at another omp agent directory.
- **Task runtime database**: Pi Web stores durable task/run/artifact/event state in `PI_WEB_DATA_DIR`, or by default in `<PI_CODING_AGENT_DIR or ~/.omp/agent>/pi-web/kernel.sqlite`.
- **LAN API token (optional)**: in production, set `PI_WEB_LAN_API_TOKEN` to require `Authorization: Bearer <token>` or `x-pi-web-token` on non-loopback API requests. The browser UI does not add either header, while the Vite development proxy reaches the API through loopback and bypasses this check. Treat the token as a direct-API/reverse-proxy control, not full LAN UI authentication.
- **Session files**: files are stored as `~/.omp/agent/sessions/<encoded-cwd>/<timestamp>_<uuid>.jsonl`.
- **Model config and auth**: Pi Web reads model lists/defaults. The Advanced Settings → Providers tab manages custom providers, models, and API keys (OpenAI-compatible, Anthropic proxy, Google, local). OAuth login and built-in provider toggling still use the omp CLI (`omp` command).
- **oh-my-pi migration baseline**: phase 1 removed bundled MCP/subagents, plugin and skill management, the Pi extension runtime, and web model/auth management. Settings now contains only Advanced/Workspace.
- **File access**: file browsing and preview are scoped to the selected project directory and working directories that appear in sessions.
- **Git worktrees**: see [Worktrees in Pi Web](./docs/worktrees.md) for when the switcher appears, how new worktrees are created, and what removal does.
- **Forks vs in-session branches**: Fork creates a new `.jsonl` file. "Edit from here" creates another branch inside the same session file.
- **Durable runtime details**: see [Durable Task Runtime - Phase 3](./docs/durable-task-runtime-phase-3.md).
- **General runtime APIs**: runtime/capability/evaluation primitives are now exposed via `/api/runtimes`, `/api/capabilities`, `/api/tasks/:id/capabilities`, `/api/tasks/:id/compiled-context`, `/api/tasks/:id/evaluate`, `/api/tasks/:id/complete`, and `/api/doctor`.
- **Maintenance APIs**: kernel maintenance endpoints are available at `POST /api/kernel/backup` (SQLite snapshot backup) and `POST /api/kernel/retention` (event retention pruning with per-task keep floor).
- **Mutation guardrails**: task-runtime mutating APIs now enforce same-origin checks (baseline CSRF mitigation for browser calls).

## Development

```bash
npm install
npm run dev
npm run dev:lan   # optional LAN binding
```

Open the development UI at [http://localhost:5173](http://localhost:5173). Vite proxies `/api` requests to the separate API service on port `30141`.

Production run:

```bash
npm run build
npm run start
npm run start:lan # optional LAN binding
```

Common checks:

```bash
npm run typecheck
npm run lint
npm run test
npm run test:persistence
npm run test:task-runtime
npm run test:event-journal
npm run check
```

`npm run build` creates the production Vite bundle in `web/dist`. Run it before `npm run start`, packaging the desktop app, or cutting a release; it is not needed for ordinary hot-reload development.

## Upstream Sync Reference

- Latest selectively adapted upstream baseline: upstream `v0.8.2`, commit `b6116d10b45e6e0d83e451d1a72f7acd18fea038`
- This is a selective compatibility port, not a whole-tree merge. The fork's own `v0.8.2` tag has separate history.
- The earlier `v0.8.1` audit remains in [`docs/SYNC-v0.8.1.md`](./docs/SYNC-v0.8.1.md).
- **oh-my-pi migration**: since `v1.0.1`, Pi Web runs on [@oh-my-pi/pi-coding-agent](https://github.com/can1357/oh-my-pi) 18.1.17 instead of the upstream pi SDK. The upstream v0.8.2 baseline above is the pi-era historical record.

## Desktop App (Electron)

The repo can also run as a desktop app. Electron launches the same standalone Hono service used by production mode and loads the Vite bundle from `web/dist`.

```bash
npm install
npm run electron:dev    # build once, then launch the desktop app
npm run electron:start  # relaunch without rebuilding
```

Double-click launchers are provided per platform:

- **Windows**: `Pi-Web-Desktop.vbs` (or `electron\start-windows.bat` / `electron\start-desktop.vbs`)
- **macOS**: `Pi-Web-Desktop.command` (or `electron/start-macos.command`). The first time, right-click → **Open** and confirm to bypass Gatekeeper. If the file is not executable (e.g. copied without git), run `chmod +x Pi-Web-Desktop.command` once.

To build an installer for the current platform:

```bash
npm run electron:build  # Windows: NSIS installer, macOS: unsigned .dmg in dist-electron/
```

The macOS `.dmg` is unsigned (no Apple Developer account required). On first launch, allow it under **System Settings → Privacy & Security**.

## Project Structure

```text
web/
  main.tsx           # Vite/React browser entrypoint
  globals.css        # global design tokens and responsive styles
server/
  index.ts           # standalone service entrypoint
  app.ts             # API and production static-file composition
  api-router.ts      # discovers server/api/**/route.ts modules
  api/               # agent, task, settings, file, and maintenance routes
components/
  AppShell.tsx        # main layout, URL state, top panels, file tabs
  SessionSidebar.tsx  # project selector, session tree, Explorer
  ChatWindow.tsx      # messages, SSE, image drag/drop, minimap
  ChatInput.tsx       # input bar, model/tools/thinking/compact/slash controls
  MessageView.tsx     # message, thinking, tool call/result rendering
  FileExplorer.tsx    # file tree
  FileViewer.tsx      # source, diff, image, audio, PDF, DOCX preview
lib/
  kernel/           # runtime-neutral domain and protocol types
  adapters/pi/      # Pi session, event, message, and runtime adapters
  application/      # task/run/artifact/event services and ports
  persistence/      # SQLite database, repositories, migrations, data-dir logic
  http-dispatcher.ts  # HTTP(S) proxy setup for server-side fetch
  rpc-manager.ts      # AgentSessionWrapper lifecycle and global registry
  session-reader.ts   # parses .jsonl session files and branch contexts
  normalize.ts        # normalizes toolCall field names
  file-access.ts      # file read safety boundary
  file-paths.ts       # path encoding and relative path helpers
  markdown.ts         # Markdown/Mermaid/KaTeX plugin configuration
  pi-types.ts         # pi-related types
hooks/
  useAgentSession.ts  # session loading, command sending, SSE state machine
  useAudio.ts         # completion sound
  useDragDrop.ts      # image drag/drop
  useTheme.ts         # theme switching
bin/
  pi-web.js          # production CLI entrypoint
electron/            # desktop main process, preload, and launch helpers
scripts/
  dev.mjs            # starts Vite and the API service together
```
