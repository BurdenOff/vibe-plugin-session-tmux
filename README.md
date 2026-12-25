# @vibecontrols/vibe-plugin-session-tmux

Tmux + ttyd session provider plugin for [VibeControls Agent](https://www.npmjs.com/package/@vibecontrols/agent).

## Installation

```bash
vibe plugin install @vibecontrols/vibe-plugin-session-tmux
```

Or install globally alongside the agent:

```bash
npm install -g @vibecontrols/vibe-plugin-session-tmux
```

## Supported platforms

Linux and macOS. tmux has no Windows build, so the package declares
`"os": ["linux", "darwin"]` and the agent refuses to load it on Windows with a
message that names the WezTerm provider instead. On Windows, sessions run on
`@vibecontrols/vibe-plugin-session-wezterm`, which the agent installs by default.

## Features

- **Tmux Sessions** -- Create, manage, and destroy tmux terminal sessions
- **ttyd Integration** -- Web terminal access via ttyd (auto-started per session)
- **Session Lifecycle** -- Full lifecycle management with health checks
- **Command Execution** -- Run commands in existing tmux sessions
- **Terminal Capture** -- Capture terminal output from running sessions
- **Session Recording** -- Stream a pane's raw output for VibeControls session recordings (`tmux pipe-pane -O`: output only, never keystrokes; no extra client is attached, so the window size does not change). The active pane of the session is recorded.
- **Port Management** -- Automatic free port allocation for ttyd instances

## Provider Interface

This plugin registers a `session` provider with the following capabilities:

| Method                            | Description                                           |
| --------------------------------- | ----------------------------------------------------- |
| `create(config)`                  | Create a new tmux session with optional ttyd terminal |
| `get(id)`                         | Get session info by ID                                |
| `list()`                          | List all managed sessions                             |
| `terminate(id)`                   | Kill a tmux session and its ttyd process              |
| `execute(id, command)`            | Send a command to a tmux session                      |
| `capture(id)`                     | Capture current terminal output                       |
| `streamOutput(id, onData, onEnd)` | Stream the pane's raw output (session recording)      |
| `startTerminal(id)`               | Start a ttyd web terminal for a session               |
| `stopTerminal(id)`                | Stop the ttyd process for a session                   |
| `healthCheck()`                   | Check tmux and ttyd health                            |
| `getSystemSessions()`             | List all system tmux sessions                         |
| `getSystemTerminals()`            | List all running ttyd processes                       |

## Requirements

- VibeControls Agent >= 2.0.0
- tmux installed on the host system
- ttyd installed on the host system (optional, for web terminals)
- Bun runtime >= 1.3.0

<!-- VIBECONTROLS_OSS_FOOTER_START -->

---

## About VibeControls

**VibeControls** is the agentic engineering mission control for AI-native teams. Vibe-plugins extend the VibeControls agent with new providers, tools, sessions, tunnels, storage backends, and security stages.

- Website: <https://vibecontrols.com>
- Documentation: <https://docs.vibecontrols.com>
- Plugin SDK: <https://github.com/BurdenOff/vibecontrols-plugin-sdk>
- All plugins: <https://github.com/BurdenOff?q=vibe-plugin-&type=all>

## Credits

This plugin builds on the following upstream open-source projects. All trademarks and copyrights remain with their respective owners.

- **tmux** — <https://github.com/tmux/tmux>

## License

Released under the [MIT License](./LICENSE).

Copyright (c) 2026 Burdenoff Consultancy Services Private Limited, Algoshred Technologies Private Limited, and all its sister companies.

Maintainer: **Vignesh T.V** — <https://github.com/tvvignesh>

**Note**: this plugin is open source under MIT. The `@vibecontrols/agent` runtime that loads and orchestrates plugins is **closed source** and proprietary to Burdenoff Consultancy Services Pvt. Ltd. If you want a fully self-hostable agent, please open an issue or contact the maintainer.

<!-- VIBECONTROLS_OSS_FOOTER_END -->
