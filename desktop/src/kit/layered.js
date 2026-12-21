// forked from packages/ui-kit at 51feea6, no sync (D41)
// Layered DAG layout (Sugiyama scheme, as dagre and ELK use): longest-path layers, barycenter
// ordering, then each task centred on its neighbours. One board is laid out per call to dagBoard,
// dagPlace packs boards into rows that match the viewport and routes every link.
// Pure functions, no imports: kanban-graph's snapshot generator pastes this code into a static
// page, so nothing here may touch React, the DOM or the SDK. The card size is passed in as
// `sz = { NW, NH }` instead of being a module constant.

const GAP_X = 80, GAP_Y = 18, GAP_DOWN = 64, COMP_GAP = 44
const BAND_GAP = 90, BAND_HEAD = 72, BAND_MIN_W = 600, GRID_COLS = 5
const LANE_LABEL_W = 176, LANE_PAD = 14, LANE_GAP = 12
// Band header: title plus a .62em subtitle, 12 px from the band's top edge, inside the BAND_HEAD + 8
// strip above the first card row. It grows as you zoom out, capped so both lines stay in the strip.
const HEAD_TOP = 12, HEAD_FS_MAX = Math.floor((BAND_HEAD + 8 - HEAD_TOP - 8) / (1.2 + 0.62 * 1.2))
export const dagHeadFont = scale => Math.min(HEAD_FS_MAX, Math.max(15, 13 / scale))
const ORDER_SWEEPS = 4, PLACE_SWEEPS = 4

const dagSize = (sz, cardSizes, k) => {
  const [w, h] = cardSizes?.get(k) || []
  return [Number.isFinite(w) && w > 0 ? w : sz.NW, Number.isFinite(h) && h > 0 ? h : sz.NH]
}

// Track origins from the largest extent in each column or row.
function dagOffsets(lengths, gap) {
  let end = 0
  const starts = lengths.map(length => { const start = end; end += length + gap; return start })
  return { starts, extent: lengths.length ? end - gap : 0 }
}

function dagTiles(ids, cell, gapX, size, xy, x, y) {
  const widths = [], heights = []
  const cells = ids.map((k, i) => {
    const [col, row] = cell(i), [w, h] = size(k)
    widths[col] = Math.max(widths[col] || 0, w)
    heights[row] = Math.max(heights[row] || 0, h)
    return [k, col, row]
  })
  const xs = dagOffsets(widths, gapX), ys = dagOffsets(heights, GAP_Y)
  for (const [k, col, row] of cells) xy.set(k, [x + xs.starts[col], y + ys.starts[row]])
  return { w: xs.extent, h: ys.extent }
}

// Longest path from the sources, then every task with children moves to sit just before its
// earliest child, so a prerequisite is drawn next to what needs it instead of back in column 0.
export function dagLayers(nodes, parents, children, ord, tighten = true) {
  const indeg = new Map(nodes.map(n => [n, parents.get(n).length]))
  const depth = new Map(nodes.map(n => [n, 0]))
  const topo = nodes.filter(n => !indeg.get(n)).sort((a, b) => ord.get(a) - ord.get(b))
  for (let i = 0; i < topo.length; i++) {
    for (const c of children.get(topo[i])) {
      depth.set(c, Math.max(depth.get(c), depth.get(topo[i]) + 1))
      indeg.set(c, indeg.get(c) - 1)
      if (!indeg.get(c)) topo.push(c)
    }
  }
  for (let i = topo.length - 1; tighten && i >= 0; i--) {
    const kids = children.get(topo[i])
    if (kids.length) depth.set(topo[i], Math.min(...kids.map(c => depth.get(c))) - 1)
  }
  return depth
}

export const dagMean = (xs, f, dflt) => (xs.length ? xs.reduce((s, x) => s + f(x), 0) / xs.length : dflt)

// One linked component in abstract units: layer index along the flow, slot across it.
export function dagComponent(comp, links, ord) {
  const parents = new Map(comp.map(k => [k, []])), children = new Map(comp.map(k => [k, []]))
  for (const [p, c] of links) { parents.get(c).push(p); children.get(p).push(c) }
  const depth = dagLayers(comp, parents, children, ord)
  const lo = Math.min(...depth.values())
  const L = []
  for (const n of [...comp].sort((a, b) => ord.get(a) - ord.get(b))) {
    const d = depth.get(n) - lo
    while (L.length <= d) L.push([])
    L[d].push(n)
  }
  const at = new Map()
  L.forEach(l => l.forEach((n, i) => at.set(n, i)))
  for (let s = 0; s < ORDER_SWEEPS; s++) {
    const nb = s % 2 ? children : parents
    for (const l of s % 2 ? [...L].reverse() : L) {
      const key = new Map(l.map(n => [n, dagMean(nb.get(n), m => at.get(m), at.get(n))]))
      l.sort((a, b) => key.get(a) - key.get(b) || at.get(a) - at.get(b))
      l.forEach((n, i) => at.set(n, i))
    }
  }
  // Slide each task toward the mean of its neighbours, keeping order and one slot of spacing.
  const y = new Map()
  L.forEach(l => l.forEach((n, i) => y.set(n, i - (l.length - 1) / 2)))
  for (let s = 0; s < PLACE_SWEEPS; s++) {
    for (const l of s % 2 ? [...L].reverse() : L) {
      const wish = l.map(n => dagMean([...parents.get(n), ...children.get(n)], m => y.get(m), y.get(n)))
      const out = []
      wish.forEach((w, i) => out.push(i ? Math.max(w, out[i - 1] + 1) : w))
      const shift = dagMean(wish.map((w, i) => w - out[i]), v => v, 0)
      l.forEach((n, i) => y.set(n, out[i] + shift))
    }
  }
  const min = Math.min(...y.values()), max = Math.max(...y.values())
  return { layer: new Map(comp.map(n => [n, depth.get(n) - lo])), slot: new Map([...y].map(([n, v]) => [n, v - min])), layers: L.length, span: max - min + 1 }
}

// Columns as wide as fit a plane of the given shape; returns [cols, cellW, cellH].
export function dagGridShape(n, aspect, gapX, sz) {
  const { NW, NH } = sz
  const cw = NW + gapX, ch = NH + GAP_Y
  return [Math.max(1, Math.min(n, Math.round(Math.sqrt((n * aspect * ch) / cw)))), cw, ch]
}

// Shared depth tracks make handoffs read left-to-right even when the target is in a different
// lane. Store only occupied cells, not a lane-by-depth matrix. The fixed label gutter keeps
// card origins stable when a filter hides the widest label; the UI can truncate long names.
function dagLanes(tasks, links, rank, ord, mode, size) {
  const ids = tasks.map(t => t.k), byStatus = mode === 'lanes-status'
  const parents = new Map(ids.map(k => [k, []])), children = new Map(ids.map(k => [k, []]))
  for (const [p, c] of links) { parents.get(c).push(p); children.get(p).push(c) }
  const depth = dagLayers(ids, parents, children, ord, false)
  const groups = new Map(), widths = []
  for (const t of tasks) {
    const group = byStatus ? (rank.has(t.s) ? t.s : null) : (t.a?.trim() || null)
    if (!groups.has(group)) groups.set(group, { cells: new Map(), count: 0 })
    const lane = groups.get(group), col = depth.get(t.k), [w, h] = size(t.k)
    if (!lane.cells.has(col)) lane.cells.set(col, [])
    lane.cells.get(col).push([t.k, h])
    lane.count++
    widths[col] = Math.max(widths[col] || 0, w)
  }
  const columns = dagOffsets(widths, GAP_X), xy = new Map(), lanes = [], laneByTask = new Map(), exitByTask = new Map()
  const w = Math.max(BAND_MIN_W, LANE_LABEL_W + columns.extent + LANE_PAD)
  const compare = (a, b) => a === null ? 1 : b === null ? -1 : byStatus ? rank.get(a) - rank.get(b) : a.localeCompare(b)
  let y = BAND_HEAD
  for (const group of [...groups.keys()].sort(compare)) {
    const { cells, count } = groups.get(group)
    const key = JSON.stringify([tasks[0].b, mode, group])
    let h = 2 * LANE_PAD
    for (const [col, stack] of cells) {
      let cy = LANE_PAD
      for (const [k, height] of stack) {
        xy.set(k, [LANE_LABEL_W + columns.starts[col], y + cy])
        laneByTask.set(k, key)
        exitByTask.set(k, LANE_LABEL_W + columns.starts[col] + widths[col] + GAP_X / 2)
        cy += height + GAP_Y
      }
      h = Math.max(h, cy - GAP_Y + LANE_PAD)
    }
    const label = byStatus ? (group ? group[0].toUpperCase() + group.slice(1) : 'Unknown status') : (group || 'Unassigned')
    lanes.push({ key, label, x: 0, y, w, h, count })
    y += h + LANE_GAP
  }
  return { xy, w, h: y - LANE_GAP, lanes, laneByTask, exitByTask }
}

export function dagBoard(tasks, links, rank, ord, mode, sz, cardSizes) {
  const { NW, NH } = sz
  const size = k => dagSize(sz, cardSizes, k)
  if (mode === 'lanes-assignee' || mode === 'lanes-status') return dagLanes(tasks, links, rank, ord, mode, size)
  const xy = new Map()
  const status = new Map(tasks.map(t => [t.k, t.s]))
  const byStatus = (a, b) => (rank.get(status.get(a)) ?? 99) - (rank.get(status.get(b)) ?? 99) || ord.get(a) - ord.get(b)
  const ids = tasks.map(t => t.k)

  if (mode === 'grid') {
    const [cols] = dagGridShape(ids.length, 2.2, GAP_X * 0.3, sz)
    const { w, h } = dagTiles(ids.sort(byStatus), i => [i % cols, Math.floor(i / cols)], GAP_X * 0.3, size, xy, 0, BAND_HEAD)
    return { xy, h: BAND_HEAD + h, w: Math.max(BAND_MIN_W, w) }
  }

  if (mode === 'status') {
    // One column per status in workflow order; within a column, dependency depth then age.
    const parents = new Map(ids.map(k => [k, []])), children = new Map(ids.map(k => [k, []]))
    for (const [p, c] of links) { parents.get(c).push(p); children.get(p).push(c) }
    const depth = dagLayers(ids, parents, children, ord)
    const cols = [...new Set(ids.map(k => status.get(k)))].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99))
    const maxRows = Math.max(6, Math.ceil(Math.sqrt(ids.length * 2)))
    let x = 0, h = 0
    for (const s of cols) {
      const col = ids.filter(k => status.get(k) === s).sort((a, b) => depth.get(a) - depth.get(b) || ord.get(a) - ord.get(b))
      const tiles = dagTiles(col, i => [Math.floor(i / maxRows), i % maxRows], GAP_Y, size, xy, x, BAND_HEAD)
      x += tiles.w + GAP_X
      h = Math.max(h, BAND_HEAD + tiles.h)
    }
    return { xy, h, w: Math.max(BAND_MIN_W, x - GAP_X) }
  }

  // flow / down: linked components first (largest first), unlinked tasks gridded after them.
  const root = new Map(ids.map(k => [k, k]))
  const find = v => {
    while (root.get(v) !== v) { root.set(v, root.get(root.get(v))); v = root.get(v) }
    return v
  }
  for (const [p, c] of links) root.set(find(p), find(c))
  const comps = new Map(), compLinks = new Map()
  for (const k of ids) {
    const r = find(k)
    if (!comps.has(r)) comps.set(r, [])
    comps.get(r).push(k)
  }
  for (const l of links) {
    const r = find(l[0])
    if (!compLinks.has(r)) compLinks.set(r, [])
    compLinks.get(r).push(l)
  }
  const linked = [...comps.entries()].filter(([, c]) => c.length > 1)
    .sort(([, a], [, b]) => b.length - a.length || ord.get(a[0]) - ord.get(b[0]))
  const single = [...comps.values()].filter(c => c.length === 1).map(c => c[0]).sort(byStatus)

  const down = mode === 'down'
  let y = BAND_HEAD, x = 0, w = 0, rowH = 0
  for (const [r, comp] of linked) {
    const d = dagComponent(comp, compLinks.get(r) || [], ord)
    if (cardSizes?.size) {
      const along = Array(d.layers).fill(0), axis = down ? 1 : 0
      let cross = 0
      for (const n of comp) {
        const dims = size(n), col = d.layer.get(n)
        along[col] = Math.max(along[col], dims[axis])
        cross = Math.max(cross, dims[1 - axis])
      }
      const track = dagOffsets(along, down ? GAP_DOWN : GAP_X), gap = down ? GAP_Y * 2 : GAP_Y
      let crossEnd = 0
      for (const n of comp) {
        const a = track.starts[d.layer.get(n)], c = d.slot.get(n) * (cross + gap)
        xy.set(n, down ? [x + c, y + a] : [x + a, y + c])
        crossEnd = Math.max(crossEnd, c + size(n)[1 - axis])
      }
      if (down) {
        w = x + crossEnd
        x = w + COMP_GAP * 2
        rowH = Math.max(rowH, track.extent)
      } else {
        y += crossEnd + COMP_GAP
        w = Math.max(w, track.extent)
      }
    } else if (down) {
      // Components side by side, each flowing downward.
      const sx = NW + GAP_Y * 2, cw = d.span * sx - GAP_Y * 2
      for (const n of comp) xy.set(n, [x + d.slot.get(n) * sx, y + d.layer.get(n) * (NH + GAP_DOWN)])
      x += cw + COMP_GAP * 2
      rowH = Math.max(rowH, d.layers * (NH + GAP_DOWN) - GAP_DOWN)
      w = Math.max(w, x - COMP_GAP * 2)
    } else {
      for (const n of comp) xy.set(n, [d.layer.get(n) * (NW + GAP_X), y + d.slot.get(n) * (NH + GAP_Y)])
      y += d.span * (NH + GAP_Y) - GAP_Y + COMP_GAP
      w = Math.max(w, d.layers * (NW + GAP_X) - GAP_X)
    }
  }
  if (down && linked.length) y += rowH + COMP_GAP
  if (linked.length && !single.length) y -= COMP_GAP
  const cellW = NW + GAP_X * 0.3
  const cols = Math.max(GRID_COLS, Math.floor((w + GAP_X * 0.3) / cellW))
  if (single.length) {
    const tiles = dagTiles(single, i => [i % cols, Math.floor(i / cols)], GAP_X * 0.3, size, xy, 0, y)
    y += tiles.h
    w = Math.max(w, tiles.w)
  }
  return { xy, h: y, w: Math.max(w, BAND_MIN_W) }
}

// Transitive reduction: A>C is redundant when A still reaches C through other visible tasks, so
// only the links that carry new reachability are drawn and laid out. Lineage walks use all links.
export function dagReduce(links) {
  const kids = new Map()
  for (const [p, c] of links) {
    if (!kids.has(p)) kids.set(p, [])
    kids.get(p).push(c)
  }
  const reachesAround = (p, c) => {
    const seen = new Set([p]), stack = (kids.get(p) || []).filter(k => k !== c)
    while (stack.length) {
      const n = stack.pop()
      if (n === c) return true
      if (seen.has(n)) continue
      seen.add(n)
      for (const k of kids.get(n) || []) if (!seen.has(k)) stack.push(k)
    }
    return false
  }
  return links.filter(([p, c]) => !reachesAround(p, c))
}

// Where each link attaches: a card's outgoing links fan out along its exit side and its incoming
// links along its entry side, ordered by the far end, so converging arrows do not share one tip.
const PORT_DOWN = 22, PORT_FLOW = 11
const dagVertical = (a, b, down, ah) => down && b[1] >= a[1] + ah

export function dagPorts(links, pos, down, sz, cardSizes) {
  const out = new Map(), inn = new Map(), off = new Map()
  const measured = !!cardSizes?.size
  for (const l of links) {
    // Fan out top-down fallback edges separately: they attach along the height, not width.
    const axis = (measured ? dagVertical(pos.get(l[0]), pos.get(l[1]), down, dagSize(sz, cardSizes, l[0])[1]) : down) ? 0 : 1
    for (const [k, map] of [[l[0], out], [l[1], inn]]) {
      if (!map.has(k)) map.set(k, [[], []])
      map.get(k)[axis].push(l)
    }
  }
  const spread = (groups, end, far) => {
    for (const [k, sets] of groups) sets.forEach((ls, axis) => {
      if (!ls.length) return
      const step = axis ? PORT_FLOW : PORT_DOWN, span = dagSize(sz, cardSizes, k)[axis] * 0.6
      ls.sort((a, b) => pos.get(a[far])[axis] - pos.get(b[far])[axis] || pos.get(a[far])[1 - axis] - pos.get(b[far])[1 - axis])
      const s = ls.length > 1 ? Math.min(step, span / (ls.length - 1)) : 0
      ls.forEach((l, i) => {
        const key = `${l[0]}>${l[1]}`
        if (!off.has(key)) off.set(key, [0, 0])
        off.get(key)[end] = (i - (ls.length - 1) / 2) * s
      })
    })
  }
  spread(out, 0, 1)
  spread(inn, 1, 0)
  return off
}

// Parent to child. Forward edges leave the right side and enter the left; in a top-down layout
// they run bottom to top; anything else (backward or overlapping columns) attaches at the sides.
// oa and ob shift the exit and entry points along their side (see dagPorts).
export function dagEdge(a, b, down, oa, ob, sz, from = [sz.NW, sz.NH], to = from, measured = false) {
  const [aw, ah] = from, [bw, bh] = to
  if (dagVertical(a, b, down, ah)) {
    const x1 = a[0] + aw / 2 + oa, y1 = a[1] + ah, x2 = b[0] + bw / 2 + ob, y2 = b[1], dy = Math.max(24, (y2 - y1) / 2)
    return `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`
  }
  const y1 = a[1] + ah / 2 + (down && !measured ? 0 : oa), y2 = b[1] + bh / 2 + (down && !measured ? 0 : ob)
  if (b[0] >= a[0] + aw) {
    const x1 = a[0] + aw, x2 = b[0], dx = Math.max(30, (x2 - x1) / 2)
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`
  }
  if (b[0] + bw <= a[0]) {
    const x1 = a[0], x2 = b[0] + bw, dx = Math.max(30, (x1 - x2) / 2)
    return `M${x1},${y1} C${x1 - dx},${y1} ${x2 + dx},${y2} ${x2},${y2}`
  }
  const x1 = a[0] + aw, x2 = b[0] + bw
  // Keep the legacy fixed layout's paths when it uses one size per card.
  const xEnd = measured ? x2 : x1
  const bulge = 28 + Math.min(60, Math.abs(y2 - y1) / 6), bend = Math.max(x1, xEnd) + bulge
  return `M${x1},${y1} C${bend},${y1} ${bend},${y2} ${xEnd},${y2}`
}

// Arrange modes. flow and down are the layered drawing; status and grid pack for density.
export const ARRANGE_MODES = [
  ['flow', 'Flow, left to right'],
  ['down', 'Flow, top down'],
  ['status', 'Columns by status'],
  ['grid', 'Compact grid'],
  ['lanes-assignee', 'Swimlanes by assignee'],
  ['lanes-status', 'Swimlanes by status']
]

// Lay out each board on its visible tasks, then pack the boards into rows that match the viewport's
// shape, tallest first, so the plane fills the screen instead of one long strip. `links` are the
// links to draw (already reduced); with sameBoardOnly a link between two boards shapes neither
// board's layout but is still routed.
export function dagPlace(g, shown, links, aspect, mode, sz, sameBoardOnly, cardSizes) {
  const rank = new Map(g.statuses.map((s, i) => [s, i]))
  const ord = new Map(g.tasks.map((t, i) => [t.k, i]))
  const board = new Map(g.tasks.map(t => [t.k, t.b]))
  const tasksBy = new Map(), linksBy = new Map()
  for (const t of g.tasks) {
    if (!shown.has(t.k)) continue
    if (!tasksBy.has(t.b)) tasksBy.set(t.b, [])
    tasksBy.get(t.b).push(t)
  }
  for (const l of links) {
    const b = board.get(l[0])
    if (sameBoardOnly && b !== board.get(l[1])) continue
    if (!linksBy.has(b)) linksBy.set(b, [])
    linksBy.get(b).push(l)
  }
  const placed = g.boards.filter(b => tasksBy.has(b.slug))
    .map(b => ({ b, n: tasksBy.get(b.slug).length, ...dagBoard(tasksBy.get(b.slug), linksBy.get(b.slug) || [], rank, ord, mode, sz, cardSizes) }))
  const area = placed.reduce((s, p) => s + (p.w + BAND_GAP) * (p.h + BAND_GAP), 0)
  const shelfW = Math.max(Math.sqrt(area * aspect), ...placed.map(p => p.w))
  const pos = new Map(), bands = [], lanes = [], laneByTask = new Map(), exitByTask = new Map()
  let x = 0, y = 0, rowH = 0
  for (const p of [...placed].sort((a, b) => b.h - a.h)) {
    if (x > 0 && x + p.w > shelfW) { x = 0; y += rowH + BAND_GAP; rowH = 0 }
    for (const [k, [tx, ty]] of p.xy) pos.set(k, [x + tx, y + ty])
    bands.push({ ...p.b, x, y, w: p.w, h: p.h, shown: p.n })
    for (const lane of p.lanes || []) lanes.push({ ...lane, x: x + lane.x, y: y + lane.y })
    if (p.laneByTask) for (const [k, lane] of p.laneByTask) laneByTask.set(k, lane)
    if (p.exitByTask) for (const [k, exit] of p.exitByTask) exitByTask.set(k, x + exit)
    x += p.w + BAND_GAP
    rowH = Math.max(rowH, p.h)
  }
  const down = mode === 'down', ports = dagPorts(links, pos, down, sz, cardSizes)
  const accurateEdges = !!cardSizes?.size || lanes.length > 0
  const laneRects = new Map(lanes.map(lane => [lane.key, lane]))
  const routes = new Map(links.map(([p, c]) => {
    const key = `${p}>${c}`, [oa, ob] = ports.get(key)
    const a = pos.get(p), b = pos.get(c), from = dagSize(sz, cardSizes, p), to = dagSize(sz, cardSizes, c)
    if (board.get(p) === board.get(c) && laneByTask.get(p) !== laneByTask.get(c) && b[0] > a[0] + from[0]) {
      // Hand off in the column gutters and the gap beside the source lane, not through cards.
      const source = laneRects.get(laneByTask.get(p)), target = laneRects.get(laneByTask.get(c))
      const y = source.y < target.y ? source.y + source.h + LANE_GAP / 2 : source.y - LANE_GAP / 2
      const x1 = exitByTask.get(p), x2 = b[0] - GAP_X / 2
      const y1 = a[1] + from[1] / 2 + oa, y2 = b[1] + to[1] / 2 + ob
      const points = [[a[0] + from[0], y1], [x1, y1], ...(x1 === x2 ? [] : [[x1, y], [x2, y]]), [x2, y2], [b[0], y2]]
      return [key, points.map((point, i) => `${i ? 'L' : 'M'}${point}`).join(' ')]
    }
    return [key, dagEdge(a, b, down, oa, ob, sz, from, to, accurateEdges)]
  }))
  let box = null
  for (const b of bands) {
    box = box || [Infinity, Infinity, -Infinity, -Infinity]
    box = [Math.min(box[0], b.x - 24), Math.min(box[1], b.y - 8), Math.max(box[2], b.x + b.w + 24), Math.max(box[3], b.y + b.h + 8)]
  }
  // The cubic is inside its control polygon, including side loops beyond the band.
  if (accurateEdges && box) for (const d of routes.values()) {
    for (const point of d.split(' ')) {
      const [px, py] = point.replace(/^[MCL]/, '').split(',').map(Number)
      box = [Math.min(box[0], px - 8), Math.min(box[1], py - 8), Math.max(box[2], px + 8), Math.max(box[3], py + 8)]
    }
  }
  return { pos, bands, lanes, laneByTask, routes, box, down }
}
