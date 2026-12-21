# How it works

## Three halves, one package

Hermes plugin packages can carry up to three halves, and this one uses all of them:

```mermaid
flowchart LR
  subgraph repo["hermes-kanban-graph"]
    A["plugin.yaml + __init__.py<br/>agent half"]
    B["dashboard/<br/>backend half"]
    C["desktop/plugin.js<br/>desktop half"]
    S["snapshot/<br/>standalone CLI"]
  end
  DB[("kanban boards<br/>SQLite, read-only")]
  A -- "registers" --> SK["skill kanban-graph:board-graph"]
  B -- "GET /graph, GET /boards" --> C
  DB --> B
  DB --> S
  S --> H["graph.html"]
```

- The **agent half** is only there to register the bundled skill, so an agent knows the page, the
  deep link and the snapshot exist. It adds no tools: an agent that needs board data already has
  `hermes kanban`.
- The **backend half** mounts read-only routes on the local Hermes backend. It reads the board
  databases directly with `mode=ro` SQLite connections instead of going through the kanban engine,
  so it cannot take a write lock or change a board, and it keeps working across engine refactors
  as long as the schema holds.
- The **desktop half** is plain ESM using only `@hermes/plugin-sdk` and React, with no build step.
  Hermes Desktop loads it as a page plus a sidebar row and a palette entry.
- The **snapshot** reuses the backend's graph model and the desktop half's layout code, so the
  file and the page draw the same graph.

## Data flow

```mermaid
sequenceDiagram
  participant P as Desktop page
  participant B as Backend routes
  participant D as Board DBs
  loop every 15 s while active
    P->>B: GET /graph?focus=running
    B->>D: read tasks, links, runs (mode=ro)
    B-->>P: tasks, links, cursors
  end
```

The page polls the graph every 15 s and the board picker every minute. Both use buffered JSON
so the v1 plugin host can serve the requests. Pause stops automatic refreshes and resume fetches
the graph immediately. The toolbar indicates `polling`, `paused`, or `offline`.

Reads follow the focused agent. The connection, profile and activation epoch scope each query,
and an in-flight response from a previous scope is discarded. Board discovery still depends on
Hermes's internal Kanban module; buffered transport does not make that a supported public API.

## Layout

The layout is a layered left-to-right (or top-down) flow per board, computed in the browser:

1. Filter to the visible tasks.
2. **Transitive reduction.** For every link A to C, look for another path from A to C through
   visible tasks. If one exists, the link carries no information the drawing does not already
   show, so it is not drawn and not used for layering. The footer counts these links as
   "implied hidden".
3. Assign layers by longest path from the roots, order each layer by the average position of its
   neighbours (barycenter) to reduce crossings, place the cards, then size each board's band to
   fit. Boards without links between them pack into a grid.
4. Route each drawn link as a curve. Where several links meet one card, their ends spread along
   the card's edge in the order of the other ends, so they stay apart.

Selection does not use the reduced set: clicking a task walks every link, hidden or not, so the
lineage is complete. Reduction only changes what is drawn.

The same layout code is pasted into the snapshot template at render time (between the
`// kg:layout-start` and `// kg:layout-end` markers in `desktop/plugin.js`), and the Node tests run it on recorded graphs to check
that no card leaves its band, nothing overlaps, and every hidden link is still implied by drawn
ones.

## Why read-only

The graph is an observer. Edits to tasks go through `hermes kanban` or the built-in kanban page,
which own validation, events and dispatcher wake-ups. A second writer would have to duplicate
all of that and could race the dispatcher. Keeping the plugin read-only also means a bug in it can
never damage a board.

## Why the desktop half is opt-in

Hermes Desktop starts every plugin package's desktop half switched off, separate from the agent
and backend switches, because a desktop plugin runs with the renderer's full authority. The page
appears only after Capabilities > Plugins > Kanban Graph is switched on.