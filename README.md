# Kanban Graph for Hermes

![Kanban Graph: Ariadne holds a glowing thread that runs through a graph of tasks](docs/assets/cover.png)

[![Release](https://img.shields.io/github/v/release/Senci/hermes-kanban-graph?labelColor=1e1033&color=8b5cf6&style=flat-square)](https://github.com/Senci/hermes-kanban-graph/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/Senci/hermes-kanban-graph/check.yml?branch=main&label=CI&labelColor=1e1033&style=flat-square)](https://github.com/Senci/hermes-kanban-graph/actions/workflows/check.yml)
[![Hermes 1.0.8 or newer](https://img.shields.io/badge/Hermes-%3E=_1.0.8-8b5cf6?labelColor=1e1033&style=flat-square)](https://github.com/NousResearch/hermes-agent)
[![Hermes Marketplace](https://img.shields.io/badge/Marketplace-listed-8b5cf6?labelColor=1e1033&style=flat-square)](https://hermes-agent.nousresearch.com/marketplace/kanban-graph)
[![MIT license](https://img.shields.io/badge/license-MIT-8b5cf6?labelColor=1e1033&style=flat-square)](LICENSE)
[![Stars](https://img.shields.io/github/stars/Senci/hermes-kanban-graph?labelColor=1e1033&color=8b5cf6&style=flat-square)](#star-history)

**A live, read-only dependency graph of your Hermes kanban boards, inside Hermes Desktop.**

> Ariadne gave Theseus a thread to find his way out of the labyrinth. This one is for your task board.

[Install](#install) | [Use](#use) | [Settings](#settings) | [How it works](#how-it-works) | [Safety](#safety-and-privacy) | [Troubleshooting](#limits-and-troubleshooting) | [Docs](#documentation) | [Development](#development)

## What it does

- **Draws everything.** Every board is a band, every task a card, every dependency an arrow.
- **Follows the thread.** Click a task to light up what it waits on and what waits on it. The rest fades.
- **Shows the work.** A side panel lists the task's runs, its last failure and the running worker's latest tool calls.
- **Arranges itself.** Left to right, top down, by status, as a compact grid, or in lanes by assignee or status that
  keep the order of dependencies.
- **Exports.** A command-line tool writes the same graph to one HTML file, for CI or for sharing.
- **Never writes to a board.** The databases are opened read-only.

![One dependency graph, with light and dark themes split diagonally](docs/assets/overview.png)

## Install

Needs Hermes Agent and Hermes Desktop 1.0.8 or newer. No API keys, no extra dependencies.

```sh
hermes plugins install kanban-graph --enable
```

The desktop half of a plugin starts switched off. In Hermes Desktop open **Capabilities > Plugins** and switch on
**Kanban Graph**. If Hermes was already running, restart the backend or the app once so the plugin's routes load.

Later: `hermes plugins update kanban-graph` updates it, `hermes plugins remove kanban-graph` removes it. More in
[Update or remove](docs/how-to/update-remove.md).

## Use

1. Click **Kanban graph** in the sidebar, or run **Open kanban graph** from the command palette (`Ctrl+K`, on macOS
   `Cmd+K`).
2. If nothing is running, the graph is empty. Switch the mode to **Open** for queued work or **All** for everything.
3. Click a task to see its lineage and details.

| Key | Action |
|---|---|
| `Esc` | clear the selection |
| `0` | fit the graph to the window |
| `+` / `-` | zoom |
| `/` | search |
| Click a status chip | hide or show that status; `Shift`+click shows only that one |

Link straight to a task, for example from a note or a chat:

```text
hermes://open/kanban-graph?task=<board>/<id>&mode=all
```

Without Hermes Desktop, render a [snapshot](docs/how-to/snapshot.md):

```sh
cd ~/.hermes/plugins/kanban-graph
python3 snapshot/kanban_graph.py --board <slug> --hide-status done
```

![Atlas demo release in assignee lanes, with dependency stage running left to right](docs/assets/lanes.png)

The images are rendered from the plugin's own bundle with made-up tasks. In the app, the page follows your theme.

## Settings

There is nothing to configure in a file. The toolbar remembers your choices on this machine.

| Setting | Default | What it changes |
|---|---|---|
| Mode | Running + lineage | which tasks show: running ones with their lineage, open ones, or all |
| Board | All boards | one board or all of them |
| Arrange | Flow, left to right | flow direction, status columns, compact grid, or lanes by assignee or status |
| Card view: Density | Comfortable | title and subtitle, wrapped title only (Compact), or a single line (Condensed) |
| Card view: Subtitle fields | Id, assignee, model | which of the three the subtitle shows |
| Card view: Stripe color | Status | the stripe shows status, priority or assignee |
| Card view: Indicators | All on | icons for priority, blockers, failed runs and stale heartbeats |

**Pause** stops automatic refreshes and is not remembered. **Reset toolbar to defaults** clears the choices above.

![Condensed cards with the Card view settings open: density, stripe and indicator controls](docs/assets/card-view.png)

## How it works

```mermaid
flowchart LR
  DB[("kanban boards<br/>SQLite")] -- "mode=ro" --> B["Backend routes<br/>GET /graph, GET /boards"]
  B -- "every 15 s" --> P["Page in Hermes Desktop"]
  DB -- "mode=ro" --> S["Snapshot CLI"]
  S --> H["graph.html"]
```

The page and the snapshot share the graph model and the layout code, so both draw the same picture. The plugin also
gives agents a small skill, `kanban-graph:board-graph`, that explains the page, the links and the snapshot.
[Architecture](docs/explanation/architecture.md) has the details.

## Safety and privacy

- Board and session databases are only read.
- The plugin makes no network requests of its own. The page talks to your Hermes backend.
- A snapshot contains task titles, bodies and results. Treat the file like the boards themselves.

Report security problems as described in [SECURITY.md](SECURITY.md).

## Limits and troubleshooting

| What you see | Why | What to do |
|---|---|---|
| "Kanban graph backend unreachable" | the plugin is not enabled on that backend, or the backend was not restarted. A remote gateway needs its own install | install it there and restart. For this machine's boards, switch the window to **This device** |
| An empty graph | nothing is running | switch the mode to **Open** or **All** |
| No **Kanban graph** row in the sidebar | the desktop half is off or not loaded yet | switch it on, then run **Reload desktop plugins** from the command palette |
| A `hermes://` link shows only a loader | the desktop half is off | switch it on |
| A clock icon on a running card | its worker sent no heartbeat for more than 5 minutes | hover over it for the time, then check the worker |
| The toolbar says "polling" | that is normal | nothing, the graph refreshes every 15 seconds |

## Documentation

The illustrated [user guide](https://senci.github.io/hermes-kanban-graph/) is the friendliest start.

| Kind | Read this when you want to |
|---|---|
| [Tutorial](docs/tutorial/getting-started.md) | read your first graph |
| [How-to guides](docs/how-to/README.md) | link to a task, render a snapshot, update or remove the plugin |
| [Reference](docs/reference/README.md) | look up link parameters, REST routes and snapshot options |
| [Explanation](docs/explanation/architecture.md) | understand how it is built |
| [Changelog](CHANGELOG.md) | see what changed |

## Development

Tests need Python 3.11+ and Node.js 22+, and nothing installed. The rebuild also needs npm.

```sh
python3 -m unittest discover -s tests -v
node tests/layout.test.mjs
node --test tests/card.test.mjs tests/desktop-cards.test.mjs tests/route.test.mjs
sh scripts/rebuild.sh        # desktop/src -> desktop/plugin.js
```

Commit the source and the rebuilt bundle together: CI fails if they differ. [CONTRIBUTING.md](CONTRIBUTING.md) covers
the layout, the rules and releases.

## The family

Seven projects for [Hermes Agent](https://github.com/NousResearch/hermes-agent), one purple aesthetic.

| Project | What it does |
|---|---|
| **Kanban Graph** (you are here) | Live dependency graph of your kanban boards |
| [Logbuch](https://github.com/Senci/hermes-logbuch) | Your sessions, ranked by value, with a weekly digest |
| [Mergeable](https://github.com/Senci/hermes-mergeable) | GitLab merge requests and Renovate audits |
| [Lavish Status](https://github.com/Senci/hermes-lavish-status) | Status bar badge for reviews that wait on you |
| [Epeios](https://github.com/Senci/hermes-epeios) | Turns ideas into tested Svelte apps |
| [Pyrakmon](https://github.com/Senci/pyrakmon) | SVG drawing and laser preparation |
| [Hygieia](https://github.com/Senci/hygieia) | Audits and trims a Hermes setup |

## Star history

One chart for the whole family. A star moves the line.

<a href="https://star-history.com/#Senci/hermes-kanban-graph&Senci/hermes-logbuch&Senci/hermes-mergeable&Senci/hermes-lavish-status&Senci/hermes-epeios&Senci/pyrakmon&Senci/hygieia&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Senci/hermes-kanban-graph,Senci/hermes-logbuch,Senci/hermes-mergeable,Senci/hermes-lavish-status,Senci/hermes-epeios,Senci/pyrakmon,Senci/hygieia&type=Date&theme=dark">
    <img alt="Star history of the seven projects" src="https://api.star-history.com/svg?repos=Senci/hermes-kanban-graph,Senci/hermes-logbuch,Senci/hermes-mergeable,Senci/hermes-lavish-status,Senci/hermes-epeios,Senci/pyrakmon,Senci/hygieia&type=Date">
  </picture>
</a>

## License

[MIT](LICENSE).
