# REST API

The backend half mounts on the local Hermes backend under `/api/plugins/kanban-graph/`. It uses the
backend's normal session auth; the desktop page calls it through the SDK's `ctx.rest`. All routes are read-only and return buffered JSON.

## `GET /boards`

| Query | Type | Default | Meaning |
|---|---|---|---|
| `include_archived_boards` | bool | `false` | Include boards marked archived |

```json
{"boards": [{"slug": "website-relaunch", "name": "Website relaunch", "cursor": 42}]}
```

`cursor` is the board's latest `task_events.id`, or `0` if no event is available or the cursor can't be read.
When no board database can be read, the response is `{"boards": [], "notice": "<reason>"}` (for example a
missing pinned `HERMES_KANBAN_DB` or no boards under the kanban home). `notice` is omitted when boards exist.

Board resolution follows `hermes kanban`: the kanban home is `HERMES_KANBAN_HOME`, else the Hermes root
(shared across profiles, never a profile's `HERMES_HOME`); the active board is `HERMES_KANBAN_BOARD`, else
`<kanban home>/kanban/current`, else `default`; a set `HERMES_KANBAN_DB` pins the active board's database;
all other boards keep `<kanban home>/kanban/boards/<slug>/kanban.db`. Boards whose database file is missing
are skipped, never mapped to another board's database.

## `GET /graph`

| Query | Type | Default | Meaning |
|---|---|---|---|
| `board` | string, repeatable | all boards | Board slugs to include; an unknown slug returns 404, an empty slug 400 |
| `hide` | string, repeatable or comma list | none | Drop tasks in these statuses |
| `focus` | string, repeatable or comma list | none | Keep tasks in these statuses plus their full lineage |
| `include_archived` | bool | `false` | Include archived tasks |
| `include_archived_boards` | bool | `false` | Include archived boards |

Response, abbreviated:

```json
{
  "generated": 1791000000,
  "statuses": ["triage", "todo", "scheduled", "ready", "running", "blocked", "review", "done", "archived"],
  "hidden": ["archived", "done"],
  "focus": [],
  "boards": [{"slug": "website-relaunch", "name": "Website relaunch", "counts": {"todo": 2}, "n": 6}],
  "tasks": [{"k": "website-relaunch/t_pages", "id": "t_pages", "b": "website-relaunch",
             "t": "Build landing pages", "s": "running", "runs": [], "live": null}],
  "links": [["website-relaunch/t_design", "website-relaunch/t_pages"]],
  "cursors": {"website-relaunch": 42}
}
```

If a board's graph data cannot be read after one retry, `/graph` omits its graph data and still
returns the other boards. The `cursors` map uses the same fallback as `/boards`.
When no board database can be read, the graph is empty (`boards: []`, `tasks: []`, `links: []`) and
carries a `notice` string with the checked kanban home or pinned path; it never raises a traceback.

Task fields:

| Field | Meaning |
|---|---|
| `k` | Node key `<board>/<id>`, unique across boards |
| `id`, `b`, `t`, `s` | Task id, board slug, title, status |
| `a`, `p`, `m`, `e` | Assignee, priority, model override, reasoning effort |
| `bk`, `f` | Block kind, consecutive failures |
| `c`, `st`, `d`, `hb` | Created, started, completed, last heartbeat (Unix seconds) |
| `mx` | Maximum runtime in seconds |
| `hx` | `{"p": n, "c": n}`: direct parents and children the filter left out, or `null` |
| `body`, `res`, `err` | Body, result and last failure, clipped |
| `runs` | Runs: `id`, `pr` profile, `s` status, `o` outcome, `a`/`z` start/end, `hb`, `e` error or summary |
| `live` | For a running task: the worker session's counters and its latest 25 tool calls, else `null` |

`links` are `[parent, child]` node keys: the parent must finish before the child. Links touching a
task outside the response are dropped.
