// desktop/src/index.js
import { host as host3, ROUTES_AREA, SIDEBAR_NAV_AREA, PALETTE_AREA } from "@hermes/plugin-sdk";
import { createElement as h5 } from "react";

// desktop/src/kit/theme.js
var ui = (name) => `var(--ui-${name})`;
var TONE = {
  text: ui("text-primary"),
  muted: ui("text-tertiary"),
  secondary: ui("text-secondary"),
  faint: ui("text-quaternary"),
  accent: ui("accent"),
  green: ui("green"),
  red: ui("red"),
  yellow: ui("yellow"),
  blue: ui("blue"),
  purple: ui("purple")
};
var muted = { color: TONE.muted };
function mountStyle(id, css) {
  const style = document.createElement("style");
  style.dataset.plugin = id;
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

// desktop/src/sizes.js
var NW = 240;
var NH = 58;
var TITLE_FONT = "600 12.5px";
var SUBTITLE_FONT = "400 11px";
var INSET_X = 28;
var STATUS = 22;
var INDICATOR = 18;
var INDICATORS_GAP = 2;
var DENSITY = {
  comfortable: { min: 116, max: 336, chrome: 18, lines: 2, subtitle: true },
  compact: { min: 108, max: 308, chrome: 14, lines: 2 },
  condensed: { min: 104, max: 284, chrome: 8, lines: 1 }
};
var approximate = (text, kind) => [...text].length * (kind === "subtitle" ? 6 : 7);
var normalize = (text) => String(text ?? "").trim().replace(/\s+/gu, " ");
function cardSize({ title, subtitle, density, icons = 0 }, measure = approximate) {
  const { min, max, chrome, lines, subtitle: showSubtitle } = DENSITY[density] || DENSITY.comfortable;
  const sub = showSubtitle ? normalize(subtitle) : "";
  const fixed = INSET_X + STATUS + (icons ? icons * INDICATOR + INDICATORS_GAP : 0);
  const titleWidth = Math.ceil(measure(normalize(title), "title"));
  const w = Math.min(max, Math.max(min, fixed + titleWidth, INSET_X + Math.ceil(measure(sub, "subtitle"))));
  const titleLines = lines > 1 && titleWidth > w - fixed ? 2 : 1;
  return [w, chrome + titleLines * 17 + (sub ? 18 : 0)];
}
function cardCenter(at, size) {
  return [at[0] + size[0] / 2, at[1] + size[1] / 2];
}

// desktop/src/layout-start.js
// kg:layout-start @preserve

// desktop/src/kit/layered.js
var GAP_X = 80;
var GAP_Y = 18;
var GAP_DOWN = 64;
var COMP_GAP = 44;
var BAND_GAP = 90;
var BAND_HEAD = 72;
var BAND_MIN_W = 600;
var GRID_COLS = 5;
var LANE_LABEL_W = 176;
var LANE_PAD = 14;
var LANE_GAP = 12;
var HEAD_TOP = 12;
var HEAD_FS_MAX = Math.floor((BAND_HEAD + 8 - HEAD_TOP - 8) / (1.2 + 0.62 * 1.2));
var dagHeadFont = (scale) => Math.min(HEAD_FS_MAX, Math.max(15, 13 / scale));
var ORDER_SWEEPS = 4;
var PLACE_SWEEPS = 4;
var dagSize = (sz, cardSizes, k) => {
  const [w, h6] = cardSizes?.get(k) || [];
  return [Number.isFinite(w) && w > 0 ? w : sz.NW, Number.isFinite(h6) && h6 > 0 ? h6 : sz.NH];
};
function dagOffsets(lengths, gap) {
  let end2 = 0;
  const starts = lengths.map((length) => {
    const start = end2;
    end2 += length + gap;
    return start;
  });
  return { starts, extent: lengths.length ? end2 - gap : 0 };
}
function dagTiles(ids, cell, gapX, size, xy, x, y) {
  const widths = [], heights = [];
  const cells = ids.map((k, i) => {
    const [col, row] = cell(i), [w, h6] = size(k);
    widths[col] = Math.max(widths[col] || 0, w);
    heights[row] = Math.max(heights[row] || 0, h6);
    return [k, col, row];
  });
  const xs = dagOffsets(widths, gapX), ys = dagOffsets(heights, GAP_Y);
  for (const [k, col, row] of cells) xy.set(k, [x + xs.starts[col], y + ys.starts[row]]);
  return { w: xs.extent, h: ys.extent };
}
function dagLayers(nodes, parents, children, ord, tighten = true) {
  const indeg = new Map(nodes.map((n) => [n, parents.get(n).length]));
  const depth = new Map(nodes.map((n) => [n, 0]));
  const topo = nodes.filter((n) => !indeg.get(n)).sort((a, b) => ord.get(a) - ord.get(b));
  for (let i = 0; i < topo.length; i++) {
    for (const c of children.get(topo[i])) {
      depth.set(c, Math.max(depth.get(c), depth.get(topo[i]) + 1));
      indeg.set(c, indeg.get(c) - 1);
      if (!indeg.get(c)) topo.push(c);
    }
  }
  for (let i = topo.length - 1; tighten && i >= 0; i--) {
    const kids = children.get(topo[i]);
    if (kids.length) depth.set(topo[i], Math.min(...kids.map((c) => depth.get(c))) - 1);
  }
  return depth;
}
var dagMean = (xs, f, dflt) => xs.length ? xs.reduce((s, x) => s + f(x), 0) / xs.length : dflt;
function dagComponent(comp, links, ord) {
  const parents = new Map(comp.map((k) => [k, []])), children = new Map(comp.map((k) => [k, []]));
  for (const [p, c] of links) {
    parents.get(c).push(p);
    children.get(p).push(c);
  }
  const depth = dagLayers(comp, parents, children, ord);
  const lo = Math.min(...depth.values());
  const L = [];
  for (const n of [...comp].sort((a, b) => ord.get(a) - ord.get(b))) {
    const d = depth.get(n) - lo;
    while (L.length <= d) L.push([]);
    L[d].push(n);
  }
  const at = /* @__PURE__ */ new Map();
  L.forEach((l) => l.forEach((n, i) => at.set(n, i)));
  for (let s = 0; s < ORDER_SWEEPS; s++) {
    const nb = s % 2 ? children : parents;
    for (const l of s % 2 ? [...L].reverse() : L) {
      const key = new Map(l.map((n) => [n, dagMean(nb.get(n), (m) => at.get(m), at.get(n))]));
      l.sort((a, b) => key.get(a) - key.get(b) || at.get(a) - at.get(b));
      l.forEach((n, i) => at.set(n, i));
    }
  }
  const y = /* @__PURE__ */ new Map();
  L.forEach((l) => l.forEach((n, i) => y.set(n, i - (l.length - 1) / 2)));
  for (let s = 0; s < PLACE_SWEEPS; s++) {
    for (const l of s % 2 ? [...L].reverse() : L) {
      const wish = l.map((n) => dagMean([...parents.get(n), ...children.get(n)], (m) => y.get(m), y.get(n)));
      const out = [];
      wish.forEach((w, i) => out.push(i ? Math.max(w, out[i - 1] + 1) : w));
      const shift = dagMean(wish.map((w, i) => w - out[i]), (v) => v, 0);
      l.forEach((n, i) => y.set(n, out[i] + shift));
    }
  }
  const min = Math.min(...y.values()), max = Math.max(...y.values());
  return { layer: new Map(comp.map((n) => [n, depth.get(n) - lo])), slot: new Map([...y].map(([n, v]) => [n, v - min])), layers: L.length, span: max - min + 1 };
}
function dagGridShape(n, aspect, gapX, sz) {
  const { NW: NW2, NH: NH2 } = sz;
  const cw = NW2 + gapX, ch = NH2 + GAP_Y;
  return [Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect * ch / cw)))), cw, ch];
}
function dagLanes(tasks, links, rank, ord, mode, size) {
  const ids = tasks.map((t) => t.k), byStatus = mode === "lanes-status";
  const parents = new Map(ids.map((k) => [k, []])), children = new Map(ids.map((k) => [k, []]));
  for (const [p, c] of links) {
    parents.get(c).push(p);
    children.get(p).push(c);
  }
  const depth = dagLayers(ids, parents, children, ord, false);
  const groups = /* @__PURE__ */ new Map(), widths = [];
  for (const t of tasks) {
    const group = byStatus ? rank.has(t.s) ? t.s : null : t.a?.trim() || null;
    if (!groups.has(group)) groups.set(group, { cells: /* @__PURE__ */ new Map(), count: 0 });
    const lane = groups.get(group), col = depth.get(t.k), [w2, h6] = size(t.k);
    if (!lane.cells.has(col)) lane.cells.set(col, []);
    lane.cells.get(col).push([t.k, h6]);
    lane.count++;
    widths[col] = Math.max(widths[col] || 0, w2);
  }
  const columns = dagOffsets(widths, GAP_X), xy = /* @__PURE__ */ new Map(), lanes = [], laneByTask = /* @__PURE__ */ new Map(), exitByTask = /* @__PURE__ */ new Map();
  const w = Math.max(BAND_MIN_W, LANE_LABEL_W + columns.extent + LANE_PAD);
  const compare = (a, b) => a === null ? 1 : b === null ? -1 : byStatus ? rank.get(a) - rank.get(b) : a.localeCompare(b);
  let y = BAND_HEAD;
  for (const group of [...groups.keys()].sort(compare)) {
    const { cells, count } = groups.get(group);
    const key = JSON.stringify([tasks[0].b, mode, group]);
    let h6 = 2 * LANE_PAD;
    for (const [col, stack] of cells) {
      let cy = LANE_PAD;
      for (const [k, height] of stack) {
        xy.set(k, [LANE_LABEL_W + columns.starts[col], y + cy]);
        laneByTask.set(k, key);
        exitByTask.set(k, LANE_LABEL_W + columns.starts[col] + widths[col] + GAP_X / 2);
        cy += height + GAP_Y;
      }
      h6 = Math.max(h6, cy - GAP_Y + LANE_PAD);
    }
    const label = byStatus ? group ? group[0].toUpperCase() + group.slice(1) : "Unknown status" : group || "Unassigned";
    lanes.push({ key, label, x: 0, y, w, h: h6, count });
    y += h6 + LANE_GAP;
  }
  return { xy, w, h: y - LANE_GAP, lanes, laneByTask, exitByTask };
}
function dagBoard(tasks, links, rank, ord, mode, sz, cardSizes) {
  const { NW: NW2, NH: NH2 } = sz;
  const size = (k) => dagSize(sz, cardSizes, k);
  if (mode === "lanes-assignee" || mode === "lanes-status") return dagLanes(tasks, links, rank, ord, mode, size);
  const xy = /* @__PURE__ */ new Map();
  const status = new Map(tasks.map((t) => [t.k, t.s]));
  const byStatus = (a, b) => (rank.get(status.get(a)) ?? 99) - (rank.get(status.get(b)) ?? 99) || ord.get(a) - ord.get(b);
  const ids = tasks.map((t) => t.k);
  if (mode === "grid") {
    const [cols2] = dagGridShape(ids.length, 2.2, GAP_X * 0.3, sz);
    const { w: w2, h: h6 } = dagTiles(ids.sort(byStatus), (i) => [i % cols2, Math.floor(i / cols2)], GAP_X * 0.3, size, xy, 0, BAND_HEAD);
    return { xy, h: BAND_HEAD + h6, w: Math.max(BAND_MIN_W, w2) };
  }
  if (mode === "status") {
    const parents = new Map(ids.map((k) => [k, []])), children = new Map(ids.map((k) => [k, []]));
    for (const [p, c] of links) {
      parents.get(c).push(p);
      children.get(p).push(c);
    }
    const depth = dagLayers(ids, parents, children, ord);
    const cols2 = [...new Set(ids.map((k) => status.get(k)))].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99));
    const maxRows = Math.max(6, Math.ceil(Math.sqrt(ids.length * 2)));
    let x2 = 0, h6 = 0;
    for (const s of cols2) {
      const col = ids.filter((k) => status.get(k) === s).sort((a, b) => depth.get(a) - depth.get(b) || ord.get(a) - ord.get(b));
      const tiles = dagTiles(col, (i) => [Math.floor(i / maxRows), i % maxRows], GAP_Y, size, xy, x2, BAND_HEAD);
      x2 += tiles.w + GAP_X;
      h6 = Math.max(h6, BAND_HEAD + tiles.h);
    }
    return { xy, h: h6, w: Math.max(BAND_MIN_W, x2 - GAP_X) };
  }
  const root = new Map(ids.map((k) => [k, k]));
  const find = (v) => {
    while (root.get(v) !== v) {
      root.set(v, root.get(root.get(v)));
      v = root.get(v);
    }
    return v;
  };
  for (const [p, c] of links) root.set(find(p), find(c));
  const comps = /* @__PURE__ */ new Map(), compLinks = /* @__PURE__ */ new Map();
  for (const k of ids) {
    const r = find(k);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r).push(k);
  }
  for (const l of links) {
    const r = find(l[0]);
    if (!compLinks.has(r)) compLinks.set(r, []);
    compLinks.get(r).push(l);
  }
  const linked = [...comps.entries()].filter(([, c]) => c.length > 1).sort(([, a], [, b]) => b.length - a.length || ord.get(a[0]) - ord.get(b[0]));
  const single = [...comps.values()].filter((c) => c.length === 1).map((c) => c[0]).sort(byStatus);
  const down = mode === "down";
  let y = BAND_HEAD, x = 0, w = 0, rowH = 0;
  for (const [r, comp] of linked) {
    const d = dagComponent(comp, compLinks.get(r) || [], ord);
    if (cardSizes?.size) {
      const along = Array(d.layers).fill(0), axis = down ? 1 : 0;
      let cross = 0;
      for (const n of comp) {
        const dims = size(n), col = d.layer.get(n);
        along[col] = Math.max(along[col], dims[axis]);
        cross = Math.max(cross, dims[1 - axis]);
      }
      const track = dagOffsets(along, down ? GAP_DOWN : GAP_X), gap = down ? GAP_Y * 2 : GAP_Y;
      let crossEnd = 0;
      for (const n of comp) {
        const a = track.starts[d.layer.get(n)], c = d.slot.get(n) * (cross + gap);
        xy.set(n, down ? [x + c, y + a] : [x + a, y + c]);
        crossEnd = Math.max(crossEnd, c + size(n)[1 - axis]);
      }
      if (down) {
        w = x + crossEnd;
        x = w + COMP_GAP * 2;
        rowH = Math.max(rowH, track.extent);
      } else {
        y += crossEnd + COMP_GAP;
        w = Math.max(w, track.extent);
      }
    } else if (down) {
      const sx = NW2 + GAP_Y * 2, cw = d.span * sx - GAP_Y * 2;
      for (const n of comp) xy.set(n, [x + d.slot.get(n) * sx, y + d.layer.get(n) * (NH2 + GAP_DOWN)]);
      x += cw + COMP_GAP * 2;
      rowH = Math.max(rowH, d.layers * (NH2 + GAP_DOWN) - GAP_DOWN);
      w = Math.max(w, x - COMP_GAP * 2);
    } else {
      for (const n of comp) xy.set(n, [d.layer.get(n) * (NW2 + GAP_X), y + d.slot.get(n) * (NH2 + GAP_Y)]);
      y += d.span * (NH2 + GAP_Y) - GAP_Y + COMP_GAP;
      w = Math.max(w, d.layers * (NW2 + GAP_X) - GAP_X);
    }
  }
  if (down && linked.length) y += rowH + COMP_GAP;
  if (linked.length && !single.length) y -= COMP_GAP;
  const cellW = NW2 + GAP_X * 0.3;
  const cols = Math.max(GRID_COLS, Math.floor((w + GAP_X * 0.3) / cellW));
  if (single.length) {
    const tiles = dagTiles(single, (i) => [i % cols, Math.floor(i / cols)], GAP_X * 0.3, size, xy, 0, y);
    y += tiles.h;
    w = Math.max(w, tiles.w);
  }
  return { xy, h: y, w: Math.max(w, BAND_MIN_W) };
}
function dagReduce(links) {
  const kids = /* @__PURE__ */ new Map();
  for (const [p, c] of links) {
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(c);
  }
  const reachesAround = (p, c) => {
    const seen = /* @__PURE__ */ new Set([p]), stack = (kids.get(p) || []).filter((k) => k !== c);
    while (stack.length) {
      const n = stack.pop();
      if (n === c) return true;
      if (seen.has(n)) continue;
      seen.add(n);
      for (const k of kids.get(n) || []) if (!seen.has(k)) stack.push(k);
    }
    return false;
  };
  return links.filter(([p, c]) => !reachesAround(p, c));
}
var PORT_DOWN = 22;
var PORT_FLOW = 11;
var dagVertical = (a, b, down, ah) => down && b[1] >= a[1] + ah;
function dagPorts(links, pos, down, sz, cardSizes) {
  const out = /* @__PURE__ */ new Map(), inn = /* @__PURE__ */ new Map(), off = /* @__PURE__ */ new Map();
  const measured = !!cardSizes?.size;
  for (const l of links) {
    const axis = (measured ? dagVertical(pos.get(l[0]), pos.get(l[1]), down, dagSize(sz, cardSizes, l[0])[1]) : down) ? 0 : 1;
    for (const [k, map] of [[l[0], out], [l[1], inn]]) {
      if (!map.has(k)) map.set(k, [[], []]);
      map.get(k)[axis].push(l);
    }
  }
  const spread = (groups, end2, far) => {
    for (const [k, sets] of groups) sets.forEach((ls, axis) => {
      if (!ls.length) return;
      const step = axis ? PORT_FLOW : PORT_DOWN, span = dagSize(sz, cardSizes, k)[axis] * 0.6;
      ls.sort((a, b) => pos.get(a[far])[axis] - pos.get(b[far])[axis] || pos.get(a[far])[1 - axis] - pos.get(b[far])[1 - axis]);
      const s = ls.length > 1 ? Math.min(step, span / (ls.length - 1)) : 0;
      ls.forEach((l, i) => {
        const key = `${l[0]}>${l[1]}`;
        if (!off.has(key)) off.set(key, [0, 0]);
        off.get(key)[end2] = (i - (ls.length - 1) / 2) * s;
      });
    });
  };
  spread(out, 0, 1);
  spread(inn, 1, 0);
  return off;
}
function dagEdge(a, b, down, oa, ob, sz, from = [sz.NW, sz.NH], to = from, measured = false) {
  const [aw, ah] = from, [bw, bh] = to;
  if (dagVertical(a, b, down, ah)) {
    const x12 = a[0] + aw / 2 + oa, y12 = a[1] + ah, x22 = b[0] + bw / 2 + ob, y22 = b[1], dy = Math.max(24, (y22 - y12) / 2);
    return `M${x12},${y12} C${x12},${y12 + dy} ${x22},${y22 - dy} ${x22},${y22}`;
  }
  const y1 = a[1] + ah / 2 + (down && !measured ? 0 : oa), y2 = b[1] + bh / 2 + (down && !measured ? 0 : ob);
  if (b[0] >= a[0] + aw) {
    const x12 = a[0] + aw, x22 = b[0], dx = Math.max(30, (x22 - x12) / 2);
    return `M${x12},${y1} C${x12 + dx},${y1} ${x22 - dx},${y2} ${x22},${y2}`;
  }
  if (b[0] + bw <= a[0]) {
    const x12 = a[0], x22 = b[0] + bw, dx = Math.max(30, (x12 - x22) / 2);
    return `M${x12},${y1} C${x12 - dx},${y1} ${x22 + dx},${y2} ${x22},${y2}`;
  }
  const x1 = a[0] + aw, x2 = b[0] + bw;
  const xEnd = measured ? x2 : x1;
  const bulge = 28 + Math.min(60, Math.abs(y2 - y1) / 6), bend = Math.max(x1, xEnd) + bulge;
  return `M${x1},${y1} C${bend},${y1} ${bend},${y2} ${xEnd},${y2}`;
}
var ARRANGE_MODES = [
  ["flow", "Flow, left to right"],
  ["down", "Flow, top down"],
  ["status", "Columns by status"],
  ["grid", "Compact grid"],
  ["lanes-assignee", "Swimlanes by assignee"],
  ["lanes-status", "Swimlanes by status"]
];
function dagPlace(g, shown, links, aspect, mode, sz, sameBoardOnly, cardSizes) {
  const rank = new Map(g.statuses.map((s, i) => [s, i]));
  const ord = new Map(g.tasks.map((t, i) => [t.k, i]));
  const board = new Map(g.tasks.map((t) => [t.k, t.b]));
  const tasksBy = /* @__PURE__ */ new Map(), linksBy = /* @__PURE__ */ new Map();
  for (const t of g.tasks) {
    if (!shown.has(t.k)) continue;
    if (!tasksBy.has(t.b)) tasksBy.set(t.b, []);
    tasksBy.get(t.b).push(t);
  }
  for (const l of links) {
    const b = board.get(l[0]);
    if (sameBoardOnly && b !== board.get(l[1])) continue;
    if (!linksBy.has(b)) linksBy.set(b, []);
    linksBy.get(b).push(l);
  }
  const placed = g.boards.filter((b) => tasksBy.has(b.slug)).map((b) => ({ b, n: tasksBy.get(b.slug).length, ...dagBoard(tasksBy.get(b.slug), linksBy.get(b.slug) || [], rank, ord, mode, sz, cardSizes) }));
  const area = placed.reduce((s, p) => s + (p.w + BAND_GAP) * (p.h + BAND_GAP), 0);
  const shelfW = Math.max(Math.sqrt(area * aspect), ...placed.map((p) => p.w));
  const pos = /* @__PURE__ */ new Map(), bands = [], lanes = [], laneByTask = /* @__PURE__ */ new Map(), exitByTask = /* @__PURE__ */ new Map();
  let x = 0, y = 0, rowH = 0;
  for (const p of [...placed].sort((a, b) => b.h - a.h)) {
    if (x > 0 && x + p.w > shelfW) {
      x = 0;
      y += rowH + BAND_GAP;
      rowH = 0;
    }
    for (const [k, [tx, ty]] of p.xy) pos.set(k, [x + tx, y + ty]);
    bands.push({ ...p.b, x, y, w: p.w, h: p.h, shown: p.n });
    for (const lane of p.lanes || []) lanes.push({ ...lane, x: x + lane.x, y: y + lane.y });
    if (p.laneByTask) for (const [k, lane] of p.laneByTask) laneByTask.set(k, lane);
    if (p.exitByTask) for (const [k, exit] of p.exitByTask) exitByTask.set(k, x + exit);
    x += p.w + BAND_GAP;
    rowH = Math.max(rowH, p.h);
  }
  const down = mode === "down", ports = dagPorts(links, pos, down, sz, cardSizes);
  const accurateEdges = !!cardSizes?.size || lanes.length > 0;
  const laneRects = new Map(lanes.map((lane) => [lane.key, lane]));
  const routes = new Map(links.map(([p, c]) => {
    const key = `${p}>${c}`, [oa, ob] = ports.get(key);
    const a = pos.get(p), b = pos.get(c), from = dagSize(sz, cardSizes, p), to = dagSize(sz, cardSizes, c);
    if (board.get(p) === board.get(c) && laneByTask.get(p) !== laneByTask.get(c) && b[0] > a[0] + from[0]) {
      const source = laneRects.get(laneByTask.get(p)), target = laneRects.get(laneByTask.get(c));
      const y2 = source.y < target.y ? source.y + source.h + LANE_GAP / 2 : source.y - LANE_GAP / 2;
      const x1 = exitByTask.get(p), x2 = b[0] - GAP_X / 2;
      const y1 = a[1] + from[1] / 2 + oa, y22 = b[1] + to[1] / 2 + ob;
      const points = [[a[0] + from[0], y1], [x1, y1], ...x1 === x2 ? [] : [[x1, y2], [x2, y2]], [x2, y22], [b[0], y22]];
      return [key, points.map((point, i) => `${i ? "L" : "M"}${point}`).join(" ")];
    }
    return [key, dagEdge(a, b, down, oa, ob, sz, from, to, accurateEdges)];
  }));
  let box = null;
  for (const b of bands) {
    box = box || [Infinity, Infinity, -Infinity, -Infinity];
    box = [Math.min(box[0], b.x - 24), Math.min(box[1], b.y - 8), Math.max(box[2], b.x + b.w + 24), Math.max(box[3], b.y + b.h + 8)];
  }
  if (accurateEdges && box) for (const d of routes.values()) {
    for (const point of d.split(" ")) {
      const [px, py] = point.replace(/^[MCL]/, "").split(",").map(Number);
      box = [Math.min(box[0], px - 8), Math.min(box[1], py - 8), Math.max(box[2], px + 8), Math.max(box[3], py + 8)];
    }
  }
  return { pos, bands, lanes, laneByTask, routes, box, down };
}

// desktop/src/layout.js
var SZ = { NW, NH };
var KG_MODES = ARRANGE_MODES;
var kgHeadFont = dagHeadFont;
function kgLayout(g, shown, aspect = 1.6, mode = "flow", cardSizes) {
  const visible = g.links.filter(([p, c]) => shown.has(p) && shown.has(c));
  const links = dagReduce(visible);
  const { pos, bands, lanes, laneByTask, routes, box } = dagPlace(g, shown, links, aspect, mode, SZ, true, cardSizes);
  return { pos, bands, lanes, laneByTask, links, implied: visible.length - links.length, routes, box, quiet: mode === "grid" };
}

// desktop/src/layout-end.js
// kg:layout-end @preserve

// desktop/src/kit/css.js
function graphCss(p, animMs, x = {}) {
  return `
@property --${p}-arc-angle{syntax:'<angle>';inherits:false;initial-value:0deg}
.${p}-page{--${p}-anim:${animMs}ms;position:relative;height:100%;width:100%;overflow:hidden;outline:none;color:var(--ui-text-primary)}
.${p}-bar{position:absolute;inset:0 0 auto 0;z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid var(--ui-stroke-secondary);background:color-mix(in srgb,var(--ui-bg-chrome) 85%,transparent);backdrop-filter:blur(10px)}
.${p}-bar .${p}-sp{flex:1}
${x.bar || ""}
.${p}-bar .${p}-grp{display:inline-flex;align-items:center;gap:6px}
.${p}-foot{position:absolute;inset:auto 0 0 0;z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:5px 10px;border-top:1px solid var(--ui-stroke-secondary);background:color-mix(in srgb,var(--ui-bg-chrome) 85%,transparent);backdrop-filter:blur(10px)}
.${p}-chip{--c:var(--ui-text-tertiary);display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px 0 6px;border:1px solid color-mix(in srgb,var(--c) 35%,var(--ui-stroke-secondary));border-radius:999px;font-size:12px;cursor:pointer;user-select:none;background:color-mix(in srgb,var(--c) 12%,transparent);color:inherit;transition:opacity .15s,border-color .15s,background .15s}
.${p}-chip:hover{border-color:color-mix(in srgb,var(--c) 70%,var(--ui-stroke-secondary))}
.${p}-chip .codicon{color:var(--c)}
.${p}-chip.off{opacity:.35;background:transparent;border-color:var(--ui-stroke-secondary);filter:grayscale(1)}
.${p}-chip b{font-weight:600;font-variant-numeric:tabular-nums}
.${p}-stage{position:absolute;inset:0;cursor:grab;touch-action:none}
.${p}-stage.drag{cursor:grabbing}
.${p}-world{position:absolute;left:0;top:0;transform-origin:0 0}
.${p}-world svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.${p}-band{position:absolute;left:0;top:0;border:1px dashed var(--ui-stroke-secondary);border-radius:12px;pointer-events:none}
.${p}-band-t{position:absolute;left:24px;right:24px;top:12px;line-height:1.2;font-weight:600;color:var(--ui-text-secondary)}
.${p}-band-t>*{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${p}-band-t small{font-size:.62em;font-weight:400;color:var(--ui-text-tertiary)}
.${p}-edge{fill:none;stroke:var(--ui-stroke-primary);stroke-width:1.6}
${x.edge || ""}
.${p}-edge.hl{stroke:var(--ui-accent);stroke-width:2.4}
.${p}-node{position:absolute;left:0;top:0;display:flex;animation:${p}-in .25s ease-out;flex-direction:column;justify-content:center;gap:3px;padding:0 10px 0 14px;border:1px solid var(--ui-stroke-secondary);border-radius:8px;background:var(--ui-bg-elevated);cursor:pointer;overflow:hidden}
${x.node || ""}
.${p}-node:hover{border-color:var(--ui-accent)}
.${p}-node.sel{border:2px solid var(--ui-accent)}
.${p}-node.rel{border-color:var(--ui-accent)}
.${p}-node .${p}-stripe{position:absolute;left:0;top:6px;bottom:6px;width:4px;border-radius:0 2px 2px 0}
.${p}-arc{position:absolute;inset:-1px;border-radius:inherit;padding:1.5px;pointer-events:none;background:conic-gradient(from var(--${p}-arc-angle),transparent 0deg,var(--${p}-tone,var(--ui-green)) 55deg,transparent 110deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:${p}-arc-spin 2.2s linear infinite}
.${p}-arc.stale{--${p}-tone:var(--ui-yellow);animation-duration:6s}
@keyframes ${p}-arc-spin{to{--${p}-arc-angle:360deg}}
:root[data-renderer-animations-paused] .${p}-arc{animation-play-state:paused}
@media (prefers-reduced-motion:reduce){.${p}-arc{animation:none;--${p}-arc-angle:300deg}}
@keyframes ${p}-in{from{opacity:0}}
.${p}-world.${p}-anim,.${p}-world.${p}-anim .${p}-node,.${p}-world.${p}-anim .${p}-band{transition:transform var(--${p}-anim) ease,width var(--${p}-anim) ease,height var(--${p}-anim) ease}
.${p}-world.${p}-anim .${p}-edge{transition:d var(--${p}-anim) ease}
@media (prefers-reduced-motion:reduce){.${p}-world.${p}-anim,.${p}-world.${p}-anim *{transition:none!important;animation:none!important}}
${x.nodeText || ""}
.${p}-dim{opacity:.16}
.${p}-hint{margin-left:auto;min-width:0;font-size:11.5px;color:var(--ui-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.${p}-panel{position:absolute;top:0;right:0;bottom:0;z-index:4;box-sizing:border-box;width:min(460px,60%);display:flex;flex-direction:column;border-left:1px solid var(--ui-stroke-secondary);background:var(--ui-bg-chrome)}
.${p}-panel header{display:flex;align-items:flex-start;gap:6px;padding:12px;border-bottom:1px solid var(--ui-stroke-secondary)}
.${p}-panel header h2{flex:1;margin:0;font-size:14px;word-break:break-word}
.${p}-pbody{overflow:auto;padding:10px 12px 20px;font-size:12.5px}
.${p}-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin-bottom:10px}
.${p}-kv>span:nth-child(odd){color:var(--ui-text-tertiary)}
.${p}-pill{display:inline-flex;align-items:center;gap:4px;padding:0 7px;border:1px solid currentColor;border-radius:999px;font-size:11.5px;font-weight:600}
.${p}-pbody h3{margin:12px 0 4px;font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--ui-text-tertiary)}
${x.panel || ""}
.${p}-rl{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:6px;cursor:pointer}
.${p}-rl:hover{background:var(--ui-row-hover-background)}
.${p}-rl small{margin-left:auto;white-space:nowrap;color:var(--ui-text-tertiary)}
${x.end || ""}
`;
}

// desktop/src/model.js
var ID = "kanban-graph";
var PATH = "/kanban-graph";
var ALL = "__all__";
var ANIM_MS = 350;
var SEARCH_DEBOUNCE_MS = 150;
var STATUS2 = {
  triage: { icon: "inbox", tone: ui("text-tertiary") },
  todo: { icon: "circle-outline", tone: ui("text-secondary") },
  scheduled: { icon: "watch", tone: ui("purple") },
  ready: { icon: "play-circle", tone: ui("blue") },
  running: { icon: "sync", tone: ui("green") },
  blocked: { icon: "error", tone: ui("red") },
  review: { icon: "eye", tone: ui("yellow") },
  done: { icon: "pass", tone: ui("text-tertiary") },
  archived: { icon: "archive", tone: ui("text-quaternary") }
};
var meta = (s) => STATUS2[s] || STATUS2.todo;
var MODES = [
  { id: "running", label: "Running + lineage" },
  { id: "open", label: "Open" },
  { id: "all", label: "All" }
];
var INDICATORS = [
  { id: "priority", label: "Priority", icon: "arrow-up", tone: ui("yellow"), signal: (t) => t.p > 0 && `Priority ${t.p}` },
  { id: "blocked", label: "Blocked", icon: "error", tone: ui("red"), signal: (t) => t.bk ? `Blocked: ${t.bk}` : t.s === "blocked" && "Blocked" },
  { id: "failed", label: "Failed runs", icon: "warning", tone: ui("red"), signal: (t) => t.f > 0 && `${t.f} failed run${t.f === 1 ? "" : "s"}` },
  { id: "stale", label: "Stale heartbeat", icon: "watch", tone: ui("yellow"), signal: (_, silent) => silent > 0 && `No heartbeat for ${silent} min` }
];
var indicatorIds = INDICATORS.map((b) => b.id);
var normalizeIndicators = (value) => Array.isArray(value) ? indicatorIds.filter((id) => value.includes(id)) : indicatorIds;
var cardIndicators = (t, silent) => INDICATORS.flatMap(({ id, icon, tone, signal }) => {
  const label = signal(t, silent);
  return label ? [{ id, icon, tone, label }] : [];
});
var DEFAULTS = { mode: "running", board: ALL, arrange: "flow", density: "comfortable", color: "status", fields: ["id", "assignee", "model"], indicators: indicatorIds };
var DENSITIES = [
  { id: "comfortable", label: "Comfortable" },
  { id: "compact", label: "Compact" },
  { id: "condensed", label: "Condensed" }
];
var COLOR_BYS = [
  { id: "status", label: "Status" },
  { id: "priority", label: "Priority" },
  { id: "assignee", label: "Assignee" }
];
var PEOPLE = [ui("blue"), ui("purple"), ui("green"), ui("yellow"), ui("red")];
function stripeTone(t, color, maxP) {
  if (color === "priority") {
    if (!(t.p > 0)) return ui("text-quaternary");
    const r = t.p / maxP;
    return r >= 0.75 ? ui("red") : r >= 0.4 ? ui("yellow") : ui("blue");
  }
  if (color === "assignee") {
    if (!t.a) return ui("text-quaternary");
    let n = 0;
    for (const ch of t.a) n = n * 31 + ch.charCodeAt(0) >>> 0;
    return PEOPLE[n % PEOPLE.length];
  }
  return meta(t.s).tone;
}
var SUBTITLE_FIELDS = [
  { id: "id", label: "Id" },
  { id: "assignee", label: "Assignee" },
  { id: "model", label: "Model" }
];
var SEP = " · ";
function cardSubtitle(t, fields) {
  const show = (id) => fields.includes(id);
  return [show("id") && t.id, show("assignee") && t.a, show("model") && t.m && t.m.replace("claude-", "")].filter(Boolean).join(SEP);
}
var MODE_PARAMS = { running: { focus: "running" }, open: { hide: "done" }, all: {} };

// desktop/src/css.js
var bar = `
.kg-bar .kg-seg{grid-auto-columns:auto}
.kg-bar .kg-arrange{width:min(178px,100%);min-width:0}
.kg-lane-note{flex:1 0 100%;min-width:0;color:var(--ui-text-secondary);font-size:11.5px}
`;
var nodeText = `
.kg-node{box-sizing:border-box;font-family:inherit}
.kg-node:focus-visible,.kg-rl:focus-visible{outline:2px solid var(--ui-accent);outline-offset:2px;opacity:1}
.kg-node .kg-t{display:flex;align-items:flex-start;gap:6px;font-size:12.5px;font-weight:600;line-height:17px}
.kg-node .kg-tt{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.kg-node[data-density="condensed"] .kg-tt{display:block;white-space:nowrap;text-overflow:ellipsis}
.kg-node .kg-status-icon,.kg-node .kg-flags>span{display:inline-flex;flex:none;justify-content:center;align-items:center;width:14px;height:17px}
.kg-node .kg-flags .codicon,.kg-node .kg-status-icon .codicon{font-size:13px}
.kg-node .kg-flags{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:4px}
.kg-node .kg-s{font-size:11px;font-weight:400;line-height:15px;color:var(--ui-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kg-lane{box-sizing:border-box;border-style:solid;border-radius:8px;background:color-mix(in srgb,var(--ui-bg-elevated) 45%,transparent)}
.kg-lane-title{box-sizing:border-box;position:absolute;inset:14px auto auto 12px;width:144px;display:flex;align-items:baseline;gap:.45em;font-size:17px;font-weight:600;line-height:1.12;color:var(--ui-text-primary);pointer-events:auto}
.kg-lane-title>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kg-lane-title>small{flex:none;font-size:.66em;font-weight:500;color:var(--ui-text-secondary)}
`;
var edge = `.kg-edge.kg-cross-lane{stroke:var(--ui-text-tertiary);stroke-dasharray:6 4}.kg-edge.kg-cross-lane.hl{stroke:var(--ui-accent)}`;
var panel = `
.kg-pbody pre{margin:4px 0 10px;padding:8px;white-space:pre-wrap;word-break:break-word;border:1px solid var(--ui-stroke-secondary);border-radius:6px;background:var(--ui-bg-editor);font:11.5px/1.45 var(--font-mono,ui-monospace,monospace)}
`;
var end = `
.kg-runs{width:100%;border-collapse:collapse;font-size:11.5px;margin:4px 0 10px}
.kg-runs td{padding:2px 6px 2px 0;vertical-align:top;border-top:1px solid var(--ui-stroke-secondary)}
.kg-acts{margin:4px 0 10px;font:11px/1.4 var(--font-mono,ui-monospace,monospace)}
.kg-acts>div{display:grid;grid-template-columns:44px 96px 1fr;gap:6px;padding:2px 0;border-top:1px solid var(--ui-stroke-secondary)}
.kg-acts b{font-weight:600;color:var(--ui-green)}
.kg-acts span:last-child{display:-webkit-box;overflow:hidden;word-break:break-word;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.kg-view{display:grid;gap:10px;font-size:12px;width:min(290px,calc(100vw - 24px));max-height:var(--radix-popover-content-available-height,85vh);overflow-y:auto}
.kg-view-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.kg-view-row>span:first-child,.kg-view-sub>span{color:var(--ui-text-secondary)}
.kg-view-sub{display:grid;gap:6px}
.kg-view-sub small{color:var(--ui-text-tertiary)}
.kg-view-label{display:inline-flex;align-items:center;gap:6px}
.kg-live-dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:4px}
`;
var CSS = graphCss("kg", ANIM_MS, { bar, edge, nodeText, panel, end });

// desktop/src/kit/live.js
import { atom, gatewayActivationEpoch, host, useGatewayActivationEpoch, useQuery, useValue } from "@hermes/plugin-sdk";

// desktop/src/kit/route.js
function focusedScope(owner, epoch, focusRevision) {
  return owner?.connectionId && owner.profile ? { connection: owner.connectionId, profile: owner.profile, epoch, focusRevision } : null;
}
var scopeKey = (scope) => [scope.connection, scope.profile, scope.epoch, scope.focusRevision];
function isCurrentScope(captured, current) {
  return !!captured && !!current && captured.connection === current.connection && captured.profile === current.profile && captured.epoch === current.epoch && captured.focusRevision === current.focusRevision;
}
var RouteChanged = class extends Error {
  constructor() {
    super("Kanban graph route changed");
  }
};
async function requestInScope(scope, getCurrent, request) {
  const check = () => {
    if (!isCurrentScope(scope, getCurrent())) throw new RouteChanged();
  };
  check();
  try {
    return await request();
  } finally {
    check();
  }
}
function createRoute(path, { select, params }) {
  const split = () => window.location.hash.replace(/^#/, "").split("?");
  const on = () => (window.location.hash || "").replace(/^#/, "").split("?")[0] === path;
  const read = (scope) => {
    const [here, qs = ""] = split();
    if (here !== path || scope === null) return null;
    const q = new URLSearchParams(qs);
    if (scope && (q.has("connection") || q.has("profile")) && (q.getAll("connection").length !== 1 || q.getAll("profile").length !== 1 || q.get("connection") !== scope.connection || q.get("profile") !== scope.profile)) return null;
    const view = { [select]: q.get(select) || null };
    for (const k of params) view[k] = q.get(k);
    return view;
  };
  const href = (view) => {
    const q = new URLSearchParams();
    for (const k of [select, ...params]) if (view[k]) q.set(k, view[k]);
    const qs = q.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const write = (view, expectedHash) => {
    if (!on() || expectedHash !== void 0 && window.location.hash !== expectedHash) return;
    const next = href(view);
    if (window.location.hash.replace(/^#/, "") === next) return;
    window.history.replaceState(null, "", `#${next}`);
    return `#${next}`;
  };
  return { path, on, read, href, write };
}

// desktop/src/kit/live.js
var POLL_MS = 15e3;
var $owner = host.state.focusedSessionOwner;
var $focus = atom({ owner: null, revision: 0 });
var sameOwner = (a, b) => a?.connectionId === b?.connectionId && a?.profile === b?.profile;
function observeBackendFocus() {
  const update = (next) => {
    const owner = next?.connectionId && next.profile ? next : null;
    const previous = $focus.get();
    if (!sameOwner(owner, previous.owner)) $focus.set({ owner, revision: previous.revision + 1 });
  };
  const stop = $owner.subscribe(update);
  return () => {
    stop();
    update(null);
  };
}
function readBackendScope() {
  const { owner, revision } = $focus.get();
  return sameOwner(owner, $owner.get()) ? focusedScope(owner, gatewayActivationEpoch(), revision) : null;
}
function useBackend() {
  const { owner, revision } = useValue($focus);
  return focusedScope(owner, useGatewayActivationEpoch(), revision);
}
function usePollingQuery({ paused = false, pollMs = POLL_MS, ...query }) {
  return useQuery({ ...query, refetchInterval: paused ? false : pollMs, ...paused ? { refetchOnWindowFocus: false, refetchOnReconnect: false } : {} });
}

// desktop/src/page.js
import { Button as Button3, EmptyState, ErrorState, host as host2, Loader, useValue as useValue5 } from "@hermes/plugin-sdk";
import { createElement as h4, Fragment as Fragment2, useCallback as useCallback2, useEffect as useEffect2, useLayoutEffect, useMemo, useRef as useRef2, useState as useState2 } from "react";

// desktop/src/kit/shell.js
import { createElement as h } from "react";

// desktop/src/kit/util.js
import { useEffect, useState } from "react";
var stopEvent = (e) => e.stopPropagation();
function walk(k, map, acc) {
  for (const n of map.get(k) || []) {
    if (!acc.has(n)) {
      acc.add(n);
      walk(n, map, acc);
    }
  }
  return acc;
}
function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

// desktop/src/kit/shell.js
function Shell({ prefix, pageRef, onKeyDown, children }) {
  return h("div", { ref: pageRef, className: `${prefix}-page`, tabIndex: 0, onKeyDown }, ...[].concat(children));
}
function Stage({ prefix, stageRef, handlers, children }) {
  return h("div", { ref: stageRef, className: `${prefix}-stage`, ...handlers }, children);
}
function Bar({ prefix, children }) {
  return h("div", { className: `${prefix}-bar`, onPointerDown: stopEvent, onClick: stopEvent }, ...[].concat(children));
}
function FootBar({ prefix, footRef, children }) {
  return h("div", { ref: footRef, className: `${prefix}-foot`, onPointerDown: stopEvent, onClick: stopEvent }, ...[].concat(children));
}

// desktop/src/kit/viewport.js
import { useCallback, useRef } from "react";
function useViewport(stageRef, worldRef, onScale, { prefix, animMs = 350, minScale = 0.05 }) {
  const v = useRef({ x: 0, y: 0, s: 1 });
  const animT = useRef(null);
  const animate = useCallback((on) => {
    const w = worldRef.current;
    if (!w) return;
    clearTimeout(animT.current);
    w.classList.toggle(`${prefix}-anim`, on);
    if (on) animT.current = setTimeout(() => w.classList.remove(`${prefix}-anim`), animMs + 50);
  }, [worldRef, prefix, animMs]);
  const apply = useCallback(() => {
    const w = worldRef.current;
    if (w) w.style.transform = `translate(${v.current.x}px,${v.current.y}px) scale(${v.current.s})`;
    onScale(v.current.s);
  }, [worldRef, onScale]);
  const zoomAt = useCallback((f, cx, cy) => {
    const c = v.current, ns = Math.min(3, Math.max(minScale, c.s * f));
    c.x = cx - (cx - c.x) * ns / c.s;
    c.y = cy - (cy - c.y) * ns / c.s;
    c.s = ns;
    animate(false);
    apply();
  }, [apply, animate, minScale]);
  const fitBox = useCallback((box, topPad, rightPad, anim = false, bottomPad = 30) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r || !box) return;
    const [x0, y0, x1, y1] = box;
    const W = r.width - rightPad - 40, H = r.height - topPad - bottomPad;
    const s = Math.min(1.4, W / (x1 - x0), H / (y1 - y0));
    v.current = { s, x: 20 - x0 * s + (W - (x1 - x0) * s) / 2, y: topPad - y0 * s + (H - (y1 - y0) * s) / 2 };
    animate(anim);
    apply();
  }, [stageRef, apply, animate]);
  const shift = useCallback((dx, dy) => {
    v.current.x += dx * v.current.s;
    v.current.y += dy * v.current.s;
    animate(true);
    apply();
  }, [apply, animate]);
  const centerOn = useCallback((x, y, rightPad, cardWidth) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    const c = v.current;
    c.s = Math.min(Math.max(c.s, 0.9), Math.max(0.1, (r.width - rightPad - 16) / cardWidth));
    c.x = (r.width - rightPad) / 2 - x * c.s;
    c.y = r.height / 2 - y * c.s;
    animate(true);
    apply();
  }, [stageRef, apply, animate]);
  return { v, apply, animate, zoomAt, fitBox, shift, centerOn };
}

// desktop/src/components.js
import {
  Button as Button2,
  Codicon as Codicon2,
  CopyButton,
  SearchField,
  SegmentedControl as SegmentedControl2,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tip as Tip2,
  useValue as useValue3
} from "@hermes/plugin-sdk";
import { createElement as h3, Fragment } from "react";

// desktop/src/format.js
var fmt = (t) => t ? new Date(t * 1e3).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "";
var hm = (t) => new Date(t * 1e3).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function dur(s) {
  s = Math.max(0, Math.round(s));
  const d = Math.floor(s / 86400), hr = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}
var STALE_RUN_S = 300;
var staleAge = (t, run, now) => {
  const since = run.hb || t.hb || run.a;
  return since && now - since > STALE_RUN_S ? now - since : 0;
};
var curRun = (t) => (t.runs || []).find((u) => u.s === "running");

// desktop/src/view.js
import { Button, Codicon, Popover, PopoverContent, PopoverTrigger, SegmentedControl, Switch, Tip, useValue as useValue2 } from "@hermes/plugin-sdk";
import { createElement as h2 } from "react";

// desktop/src/state.js
import { atom as atom2, queryClient } from "@hermes/plugin-sdk";
var api = null;
var setApi = (ctx) => {
  api = ctx;
};
var $now = atom2(Math.floor(Date.now() / 1e3));
var $minute = atom2(Math.floor(Date.now() / 6e4));
var $mode = atom2(DEFAULTS.mode);
var $board = atom2(DEFAULTS.board);
var $arrange = atom2(DEFAULTS.arrange);
var $density = atom2(DEFAULTS.density);
var $fields = atom2(DEFAULTS.fields);
var $color = atom2(DEFAULTS.color);
var $indicators = atom2(DEFAULTS.indicators);
var $paused = atom2(false);
var PREFS = { mode: $mode, board: $board, arrange: $arrange, density: $density, fields: $fields, color: $color, indicators: $indicators };
var prefKey = (key, scope = readBackendScope()) => key === "board" && scope ? `board:${JSON.stringify([scope.connection, scope.profile])}` : key;
function loadBoard(scope) {
  $board.set(api?.storage.get(prefKey("board", scope), DEFAULTS.board) ?? DEFAULTS.board);
}
function setPref(key, value) {
  PREFS[key].set(value);
  api?.storage.set(prefKey(key), value);
}
function setPaused(on) {
  if ($paused.get() === on) return;
  $paused.set(on);
  const scope = !on && readBackendScope();
  if (scope) void queryClient.invalidateQueries({ queryKey: [ID, "graph", ...scopeKey(scope)] });
}
function resetToolbar() {
  for (const [key, a] of Object.entries(PREFS)) {
    api?.storage.remove(prefKey(key));
    a.set(DEFAULTS[key]);
  }
  setPaused(false);
}

// desktop/src/view.js
function CardView() {
  const density = useValue2($density), fields = useValue2($fields), color = useValue2($color);
  const indicators = useValue2($indicators);
  const toggle = (key, options2, enabled, id) => setPref(key, options2.map((f) => f.id).filter((x) => x === id !== enabled.includes(x)));
  return h2(
    Popover,
    null,
    h2(Tip, { label: "Card view" }, h2(PopoverTrigger, { asChild: true }, h2(Button, { size: "icon-xs", variant: "ghost", "aria-label": "Card view" }, h2(Codicon, { name: "settings-gear" })))),
    h2(
      PopoverContent,
      { align: "end", className: "kg-view" },
      h2(
        "div",
        { className: "kg-view-row", role: "group", "aria-label": "Density", "data-density": density },
        h2("span", null, "Density"),
        h2(SegmentedControl, { options: DENSITIES, value: density, onChange: (id) => setPref("density", id) })
      ),
      h2(
        "div",
        { className: "kg-view-row", role: "group", "aria-label": "Stripe color" },
        h2("span", null, "Stripe color"),
        h2(SegmentedControl, { options: COLOR_BYS, value: color, onChange: (id) => setPref("color", id) })
      ),
      h2(
        "div",
        { className: "kg-view-sub", role: "group", "aria-label": "Subtitle fields" },
        h2("span", null, density === "comfortable" ? "Subtitle shows" : "Subtitle shows in Comfortable"),
        ...SUBTITLE_FIELDS.map((f) => h2(
          "label",
          { key: f.id, className: "kg-view-row" },
          h2("span", null, f.label),
          h2(Switch, { size: "xs", checked: fields.includes(f.id), disabled: density !== "comfortable", onCheckedChange: () => toggle("fields", SUBTITLE_FIELDS, fields, f.id), "aria-label": `Show ${f.label.toLowerCase()} in the subtitle` })
        ))
      ),
      h2(
        "div",
        { className: "kg-view-sub", role: "group", "aria-label": "Card indicators" },
        h2("span", null, "Card indicators"),
        ...INDICATORS.map((f) => h2(
          "label",
          { key: f.id, className: "kg-view-row" },
          h2("span", { className: "kg-view-label" }, h2(Codicon, { name: f.icon, "aria-hidden": true, style: { color: f.tone } }), f.label),
          h2(Switch, { size: "xs", checked: indicators.includes(f.id), onCheckedChange: () => toggle("indicators", INDICATORS, indicators, f.id), "aria-label": `Show ${f.label.toLowerCase()} indicator` })
        )),
        h2("small", null, "Task status is always shown.")
      )
    )
  );
}

// desktop/src/components.js
var STALE_HEARTBEAT_S = 120;
function Arc({ hb }) {
  const now = useValue3($now);
  return h3("span", { "aria-hidden": true, className: `kg-arc${hb && now - hb > STALE_HEARTBEAT_S ? " stale" : ""}` });
}
function LiveDuration({ since, suffix = "" }) {
  const now = useValue3($now);
  return h3(Fragment, null, dur(now - since) + suffix);
}
var plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
var onActivate = (fn) => (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    e.stopPropagation();
    fn();
  }
};
var Node = ({ t, at, size, cls, view, onPick }) => {
  const m = meta(t.s), run = curRun(t);
  const minute = useValue3($minute);
  const silent = run ? Math.floor(staleAge(t, run, minute * 60) / 60) : 0;
  const available = cardIndicators(t, silent);
  const badges = available.filter((b) => view.indicators.includes(b.id));
  const sub = cardSubtitle(t, view.fields);
  return h3(
    "div",
    {
      className: `kg-node${run ? " live" : ""}${cls}`,
      style: { transform: `translate(${at[0]}px,${at[1]}px)`, width: size[0], height: size[1] },
      title: t.t,
      role: "button",
      tabIndex: 0,
      "aria-label": [t.t, t.s, ...available.map((b) => b.label), sub].filter(Boolean).join(", "),
      "data-k": t.k,
      "data-id": t.id,
      "data-density": view.density,
      onClick: (e) => {
        e.stopPropagation();
        onPick(t.k);
      },
      onKeyDown: onActivate(() => onPick(t.k))
    },
    h3("div", { className: "kg-stripe", style: { background: stripeTone(t, view.color, view.maxP) } }),
    run ? h3(Arc, { hb: run.hb || t.hb }) : null,
    h3(
      "div",
      { className: "kg-t" },
      h3(
        "span",
        { className: "kg-status-icon", title: `Status: ${t.s}`, "aria-hidden": true },
        h3(Codicon2, { name: m.icon, style: { color: m.tone }, spinning: !!run })
      ),
      h3("span", { className: "kg-tt" }, t.t),
      badges.length ? h3("span", { className: "kg-flags", "aria-hidden": true }, ...badges.map((b) => h3("span", { key: b.id, "data-indicator": b.id, title: b.label }, h3(Codicon2, { name: b.icon, style: { color: b.tone } })))) : null
    ),
    view.density === "comfortable" && (run || sub) ? h3(
      "div",
      { className: "kg-s", title: sub || void 0 },
      run ? h3("span", { style: { color: TONE.green } }, "running ", h3(LiveDuration, { since: run.a })) : null,
      run && sub ? SEP : "",
      sub
    ) : null
  );
};
function Row({ t, onPick }) {
  const m = meta(t.s);
  return h3(
    "div",
    { className: "kg-rl", role: "button", tabIndex: 0, "aria-label": `${t.t}, ${t.s}`, onClick: () => onPick(t.k, true), onKeyDown: onActivate(() => onPick(t.k, true)) },
    h3(Codicon2, { name: m.icon, style: { color: m.tone } }),
    h3("span", null, t.t),
    h3("small", null, t.id)
  );
}
function KV({ rows }) {
  const kept = rows.filter(([, v]) => v !== "" && v !== null && v !== void 0 && v !== 0 && v !== false);
  return h3("div", { className: "kg-kv" }, ...kept.flatMap(([k, v], i) => [h3("span", { key: `k${i}` }, k), h3("span", { key: `v${i}` }, v)]));
}
function LiveRun({ t, run, generated }) {
  const L = t.live;
  const rows = [
    ["Run", `#${run.id} on ${run.pr}`],
    ["Running for", h3(Fragment, null, h3(LiveDuration, { since: run.a }), ` (since ${fmt(run.a)})`)],
    ["Heartbeat", run.hb ? h3(LiveDuration, { since: run.hb, suffix: " ago" }) : "none yet"],
    ["Runtime cap", t.mx ? dur(t.mx) : ""],
    ["First claimed", t.st ? fmt(t.st) : ""]
  ];
  if (L && !L.err) {
    rows.push(
      ["Session", L.sid],
      ["Activity", `${L.calls} tool calls, ${L.api} API calls, ${L.msgs} msgs`],
      ["Tokens", `${(L.out / 1e3).toFixed(1)}k out, ${(L.cr / 1e6).toFixed(2)}M cache read`],
      ["Est. cost", L.cost != null ? `$${Number(L.cost).toFixed(2)}` : ""],
      ["Last activity", L.last ? `${L.desc} (${hm(L.last)})` : ""]
    );
  }
  return h3(
    Fragment,
    null,
    h3("h3", null, `Live run (data ${hm(generated)})`),
    h3(KV, { rows }),
    L && L.err ? h3("pre", null, L.err) : null,
    L && L.say ? h3(Fragment, null, h3("h3", null, "Last worker note"), h3("pre", null, L.say)) : null,
    L && L.acts && L.acts.length ? h3(
      Fragment,
      null,
      h3("h3", null, `Recent actions (newest first, ${L.acts.length})`),
      h3("div", { className: "kg-acts" }, ...L.acts.map(([ts, n, a], i) => h3("div", { key: i }, h3("span", null, hm(ts)), h3("b", null, n), h3("span", null, a))))
    ) : null
  );
}
function Panel({ t, A, B, byK, hidden, generated, onPick, onClose }) {
  const m = meta(t.s), run = curRun(t);
  const sortK = (s) => [...s].sort((a, b) => (byK.get(a).c || 0) - (byK.get(b).c || 0));
  const cli = `hermes kanban --board ${t.b} show ${t.id}`;
  return h3(
    "aside",
    { className: "kg-panel", onClick: (e) => e.stopPropagation(), onPointerDown: (e) => e.stopPropagation() },
    h3(
      "header",
      null,
      h3("h2", { tabIndex: -1 }, t.t),
      h3(Tip2, { label: "Close (Esc)" }, h3(Button2, { size: "icon-xs", variant: "ghost", onClick: onClose, "aria-label": "Close" }, h3(Codicon2, { name: "close" })))
    ),
    h3(
      "div",
      { key: t.k, className: "kg-pbody" },
      h3(KV, { rows: [
        ["Status", h3(Fragment, null, h3("span", { className: "kg-pill", style: { color: m.tone } }, h3(Codicon2, { name: m.icon }), t.s), t.bk ? ` (${t.bk})` : "")],
        ["Id", t.id],
        ["Board", t.b],
        ["Assignee", t.a],
        ["Model", [t.m, t.e].filter(Boolean).join(" / ")],
        ["Priority", t.p || ""],
        ["Created", fmt(t.c)],
        ["Started", fmt(t.st)],
        ["Completed", fmt(t.d)],
        ["Failures", t.f || ""]
      ] }),
      A.size ? h3(Fragment, null, h3("h3", null, `Upstream (${A.size})`), ...sortK(A).map((k) => h3(Row, { key: k, t: byK.get(k), onPick }))) : null,
      B.size ? h3(Fragment, null, h3("h3", null, `Downstream (${B.size})`), ...sortK(B).map((k) => h3(Row, { key: k, t: byK.get(k), onPick }))) : null,
      !A.size && !B.size ? h3(Fragment, null, h3("h3", null, "Linked tasks"), h3("div", { style: { color: TONE.muted } }, t.hx ? "None shown." : "None: this task has no parent or child links.")) : null,
      t.hx ? h3("div", { style: { color: TONE.muted, margin: "4px 0" } }, `${t.hx.p} parent and ${t.hx.c} child links go to tasks outside this view${hidden.length ? ` (hidden: ${hidden.join(", ")})` : ""}.`) : null,
      run ? h3(LiveRun, { t, run, generated }) : null,
      t.runs && t.runs.length ? h3(
        Fragment,
        null,
        h3("h3", null, `Runs (${t.runs.length})`),
        h3("table", { className: "kg-runs" }, h3("tbody", null, ...t.runs.slice().reverse().map((u) => h3(
          "tr",
          { key: u.id },
          h3("td", null, `#${u.id}`),
          h3("td", null, u.o || u.s),
          h3("td", null, fmt(u.a)),
          h3("td", null, u.z ? dur(u.z - u.a) : h3(LiveDuration, { since: u.a })),
          h3("td", null, u.e)
        ))))
      ) : null,
      t.err ? h3(Fragment, null, h3("h3", null, "Last failure"), h3("pre", null, t.err)) : null,
      t.res ? h3(Fragment, null, h3("h3", null, "Result"), h3("pre", null, t.res)) : null,
      t.body ? h3(Fragment, null, h3("h3", null, "Body"), h3("pre", null, t.body)) : null,
      h3("h3", null, "CLI"),
      h3(
        "div",
        { style: { display: "flex", alignItems: "flex-start", gap: 6 } },
        h3("pre", { style: { flex: 1, margin: 0 } }, cli),
        h3(CopyButton, { text: cli, label: "Copy command" })
      )
    )
  );
}
function Toolbar({ boards, search, setSearch, onFit, onZoom, failed }) {
  const mode = useValue3($mode), board = useValue3($board), arrange = useValue3($arrange), paused = useValue3($paused);
  const link = failed ? "offline" : paused ? "paused" : "polling";
  const linkTip = failed ? `Backend unreachable: ${failed}` : paused ? "Paused: automatic graph refresh is stopped until you resume" : `Polling every ${POLL_MS / 1e3} s`;
  return h3(
    Bar,
    { prefix: "kg" },
    h3(Codicon2, { name: "type-hierarchy", style: { color: TONE.accent } }),
    h3("strong", { style: { fontSize: 13, marginRight: 4 } }, "Kanban graph"),
    h3(SegmentedControl2, { className: "kg-seg", options: MODES, value: mode, onChange: (id) => {
      $mode.set(id);
      api?.storage.set("mode", id);
    } }),
    h3("div", { style: { flex: "1 1 140px", maxWidth: 260 } }, h3(SearchField, { value: search, onChange: setSearch, placeholder: "Search id, title, assignee" })),
    h3(
      Select,
      { value: board, onValueChange: (v) => setPref("board", v) },
      h3(SelectTrigger, { style: { width: 180 }, "aria-label": "Board" }, h3(SelectValue, null)),
      h3(
        SelectContent,
        null,
        h3(SelectItem, { value: ALL }, "All boards"),
        ...(boards || []).map((b) => h3(SelectItem, { key: b.slug, value: b.slug }, b.name))
      )
    ),
    h3(
      Select,
      { value: arrange, onValueChange: (v) => setPref("arrange", v) },
      h3(SelectTrigger, { className: "kg-arrange", "aria-label": "Arrange", "data-arrange": arrange }, h3(SelectValue, null)),
      h3(SelectContent, null, ...KG_MODES.map(([id, label]) => h3(SelectItem, { key: id, value: id }, label)))
    ),
    h3("span", { className: "kg-sp" }),
    // Status and zoom wrap as one group, so a narrow window never strands a lone button on row two.
    h3(
      "span",
      { className: "kg-grp" },
      h3(
        Tip2,
        { label: linkTip },
        h3(
          "span",
          { style: { fontSize: 11.5, color: TONE.muted, display: "inline-flex", alignItems: "center" } },
          h3("span", { className: "kg-live-dot", style: { background: failed ? TONE.red : TONE.faint } }),
          link
        )
      ),
      h3(
        Tip2,
        { label: paused ? "Resume live updates" : "Pause live updates" },
        h3(
          Button2,
          { size: "icon-xs", variant: paused ? "secondary" : "ghost", onClick: () => setPaused(!paused), "aria-label": "Pause live updates", "aria-pressed": paused },
          h3(Codicon2, { name: paused ? "debug-start" : "debug-pause" })
        )
      ),
      h3(CardView, null),
      h3(Tip2, { label: "Zoom out (-)" }, h3(Button2, { size: "icon-xs", variant: "ghost", onClick: () => onZoom(0.8), "aria-label": "Zoom out" }, h3(Codicon2, { name: "zoom-out" }))),
      h3(Tip2, { label: "Fit (0)" }, h3(Button2, { size: "icon-xs", variant: "ghost", onClick: onFit, "aria-label": "Fit" }, h3(Codicon2, { name: "screen-full" }))),
      h3(Tip2, { label: "Zoom in (+)" }, h3(Button2, { size: "icon-xs", variant: "ghost", onClick: () => onZoom(1.25), "aria-label": "Zoom in" }, h3(Codicon2, { name: "zoom-in" }))),
      h3(Tip2, { label: "Reset graph and card preferences to defaults" }, h3(Button2, { size: "icon-xs", variant: "ghost", onClick: resetToolbar, "aria-label": "Reset toolbar to defaults" }, h3(Codicon2, { name: "discard" })))
    ),
    arrange.startsWith("lanes-") ? h3("div", { className: "kg-lane-note" }, "Dependency depth increases left to right. Dashed arrows cross lanes.") : null
  );
}
function Footer({ g, off, toggle, hint, footRef }) {
  const present = g ? g.statuses.filter((s) => g.tasks.some((t) => t.s === s)) : [];
  const counts = (s) => g.tasks.filter((t) => t.s === s).length;
  return h3(
    FootBar,
    { prefix: "kg", footRef },
    ...present.map((s) => h3(
      Tip2,
      { key: s, label: `${s} (${counts(s)}). Click: toggle. Shift+click: only ${s}.` },
      h3("button", {
        type: "button",
        className: `kg-chip${off.has(s) ? " off" : ""}`,
        style: { "--c": meta(s).tone },
        "aria-label": s,
        "aria-pressed": !off.has(s),
        onMouseDown: (e) => e.shiftKey && e.preventDefault(),
        onClick: (e) => toggle(s, e.shiftKey, present)
      }, h3(Codicon2, { name: meta(s).icon }), h3("b", null, counts(s)))
    )),
    h3("span", { className: "kg-hint", title: "Drag to pan, wheel to zoom, click a task for its lineage, Esc clears." }, hint)
  );
}

// desktop/src/data.js
import { useValue as useValue4 } from "@hermes/plugin-sdk";
function graphPath(mode, board) {
  const q = new URLSearchParams(MODE_PARAMS[mode] || {});
  if (board !== ALL) q.set("board", board);
  const s = q.toString();
  return s ? `/graph?${s}` : "/graph";
}
function options(scope, kind, path, tail = []) {
  return {
    queryKey: [ID, kind, ...scopeKey(scope), ...tail],
    queryFn: () => requestInScope(scope, readBackendScope, () => {
      if (!api) throw new Error("kanban-graph not loaded");
      return api.rest(`${path}${path.includes("?") ? "&" : "?"}__kg_scope=${scope.epoch}.${scope.focusRevision}`);
    }),
    retry: (count, error) => !(error instanceof RouteChanged) && count < 3
  };
}
function useGraph(scope, mode, board) {
  return usePollingQuery({
    ...options(scope, "graph", graphPath(mode, board), [mode, board]),
    placeholderData: (prev, prevQuery) => scopeKey(scope).every((part, i) => part === prevQuery?.queryKey[i + 2]) ? prev : void 0,
    paused: useValue4($paused)
  });
}
function useBoards(scope) {
  return usePollingQuery({
    ...options(scope, "boards", "/boards"),
    paused: useValue4($paused),
    pollMs: 6e4,
    staleTime: 6e4
  });
}
function derive(g) {
  const byK = new Map(g.tasks.map((t) => [t.k, t]));
  const up = new Map(g.tasks.map((t) => [t.k, []]));
  const down = new Map(g.tasks.map((t) => [t.k, []]));
  for (const [p, c] of g.links) {
    down.get(p)?.push(c);
    up.get(c)?.push(p);
  }
  return { byK, up, down };
}

// desktop/src/route.js
var route = createRoute(PATH, { select: "task", params: ["mode", "board", "arrange", "connection", "profile"] });
function payloadIsFor(g, mode, board) {
  const want = MODE_PARAMS[mode] || {};
  const focus = (want.focus || "").split(",").filter(Boolean).sort();
  const hidden = [...(want.hide || "").split(",").filter(Boolean), "archived"].sort();
  const got = (g.focus || []).slice().sort();
  const gotHidden = (g.hidden || []).slice().sort();
  if (got.length !== focus.length || gotHidden.length !== hidden.length) return false;
  if (!focus.every((v, i) => v === got[i]) || !hidden.every((v, i) => v === gotHidden[i])) return false;
  return board === ALL || g.boards.length === 1;
}
function applyRoute(r) {
  if (r.mode && MODES.some((m) => m.id === r.mode) && r.mode !== $mode.get()) {
    $mode.set(r.mode);
    api?.storage.set("mode", r.mode);
  }
  if (r.board && r.board !== $board.get()) {
    setPref("board", r.board);
  }
  if (r.arrange && KG_MODES.some(([m]) => m === r.arrange) && r.arrange !== $arrange.get()) {
    $arrange.set(r.arrange);
    api?.storage.set("arrange", r.arrange);
  }
}

// desktop/src/page.js
function GraphPage() {
  const scope = useBackend();
  const [revision, revise] = useState2(0);
  const hash = window.location.hash;
  useLayoutEffect(() => {
    const onHash = () => revise((n) => n + 1);
    window.addEventListener("hashchange", onHash);
    if (window.location.hash !== hash) onHash();
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (!scope) return h4(EmptyState, { title: "No focused graph backend", description: "Focus a resolved agent to see its boards." });
  const entry = route.read(scope);
  if (!entry) return h4(
    "div",
    null,
    h4(EmptyState, { title: "This graph link belongs to a different backend", description: "Focus the original connection and profile, or open the focused agent’s graph instead." }),
    h4(Button3, { onClick: () => {
      if (window.location.hash === hash && isCurrentScope(scope, readBackendScope())) host2.navigate(PATH);
    } }, "Open focused graph")
  );
  return h4(GraphEntry, { key: JSON.stringify([...scopeKey(scope), revision]), scope, entry, hash });
}
function GraphEntry({ scope, entry, hash }) {
  const [ready, setReady] = useState2(false);
  useLayoutEffect(() => {
    if (window.location.hash !== hash || !isCurrentScope(scope, readBackendScope())) return;
    loadBoard(scope);
    applyRoute(entry);
    setReady(true);
  }, []);
  return ready ? h4(GraphView, { scope, entry, hash }) : null;
}
function GraphView({ scope, entry, hash }) {
  const expectedHash = useRef2(hash);
  const isCurrent = () => isCurrentScope(scope, readBackendScope());
  const canWrite = () => isCurrent() && window.location.hash === expectedHash.current;
  const mode = useValue5($mode), board = useValue5($board);
  const { data: g, error, isLoading, isFetching, isPlaceholderData } = useGraph(scope, mode, board);
  const { data: boardList } = useBoards(scope);
  useEffect2(() => () => setPaused(false), []);
  const [sel, setSel] = useState2(() => entry?.task || null);
  const [search, setSearch] = useState2("");
  const [off, setOff] = useState2(() => /* @__PURE__ */ new Set());
  const stageRef = useRef2(null), worldRef = useRef2(null), pageRef = useRef2(null), barRef = useRef2(null), footRef = useRef2(null);
  const arrange = useValue5($arrange);
  const density = useValue5($density);
  const fields = useValue5($fields);
  const color = useValue5($color);
  const indicators = useValue5($indicators), minute = useValue5($minute);
  const [fontFamily, setFontFamily] = useState2("");
  useLayoutEffect(() => {
    if (stageRef.current) setFontFamily(getComputedStyle(stageRef.current).fontFamily);
  }, []);
  const staleSig = useMemo(() => indicators.includes("stale") && g ? g.tasks.filter((t2) => {
    const run = curRun(t2);
    return run && staleAge(t2, run, minute * 60) > 0;
  }).map((t2) => t2.k).join("\n") : "", [g, indicators, minute]);
  const maxP = useMemo(() => Math.max(1, ...g ? g.tasks.map((t2) => t2.p || 0) : []), [g]);
  const view = useMemo(() => ({ density, fields, indicators, color, maxP }), [density, fields, indicators, color, maxP]);
  const bandRefs = useRef2([]);
  const deepTask = useRef2(entry?.task || null);
  const onScale = useCallback2((s) => {
    const fs = kgHeadFont(s);
    for (const el of bandRefs.current) if (el) el.style.fontSize = `${fs}px`;
  }, []);
  const vp = useViewport(stageRef, worldRef, onScale, { prefix: "kg", animMs: ANIM_MS, minScale: 0.05 });
  const userMoved = useRef2(false);
  const fittedFor = useRef2("");
  const d = useMemo(() => g ? derive(g) : null, [g]);
  const lineage = useMemo(() => {
    if (!d || !sel || !d.byK.has(sel)) return null;
    return { A: walk(sel, d.up, /* @__PURE__ */ new Set()), B: walk(sel, d.down, /* @__PURE__ */ new Set()) };
  }, [d, sel]);
  const rel = useMemo(() => lineage ? /* @__PURE__ */ new Set([...lineage.A, ...lineage.B]) : /* @__PURE__ */ new Set(), [lineage]);
  useEffect2(() => {
    if (!canWrite() || isPlaceholderData || !g || !deepTask.current || !payloadIsFor(g, mode, board) || d.byK.has(deepTask.current)) return;
    if (mode !== "all") {
      $mode.set("all");
      api?.storage.set("mode", "all");
      return;
    }
    deepTask.current = null;
  }, [g, d, mode, board, isPlaceholderData]);
  useEffect2(() => {
    if (!canWrite() || isPlaceholderData || !g || !deepTask.current || !d.byK.has(deepTask.current)) return;
    setSel(deepTask.current);
  }, [g, d, isPlaceholderData]);
  useEffect2(() => {
    if (canWrite() && !isPlaceholderData && sel && g && !d.byK.has(sel) && !deepTask.current) setSel(null);
  }, [g, d, sel, isPlaceholderData]);
  const q = useDebounced(search.trim().toLowerCase(), SEARCH_DEBOUNCE_MS);
  const shownSig = useMemo(() => {
    if (!g) return "";
    const match = (t2) => !off.has(t2.s) && (!q || [t2.id, t2.t, t2.a, t2.b, t2.m].some((v) => String(v || "").toLowerCase().includes(q)));
    return g.tasks.filter((t2) => t2.k === sel || rel.has(t2.k) || match(t2)).map((t2) => t2.k).join("\n");
  }, [g, off, q, sel, rel]);
  const cardSizes = useMemo(() => {
    if (!g) return /* @__PURE__ */ new Map();
    const stale = new Set(staleSig ? staleSig.split("\n") : []);
    const canvas = fontFamily && document.createElement("canvas").getContext("2d");
    const measure = canvas ? (text, kind) => {
      canvas.font = `${kind === "subtitle" ? SUBTITLE_FONT : TITLE_FONT} ${fontFamily}`;
      return canvas.measureText(text).width;
    } : void 0;
    return new Map(g.tasks.map((t2) => {
      const run = curRun(t2), sub = cardSubtitle(t2, fields);
      const subtitle = run ? ["running 59m 59s", sub].filter(Boolean).join(SEP) : sub;
      const icons = cardIndicators(t2, stale.has(t2.k) ? 1 : 0).filter((b) => indicators.includes(b.id)).length;
      return [t2.k, cardSize({ title: t2.t, subtitle, density, icons }, measure)];
    }));
  }, [g, density, fields, indicators, staleSig, fontFamily]);
  const lay = useMemo(() => {
    if (!g) return null;
    const r = stageRef.current?.getBoundingClientRect();
    return kgLayout(g, new Set(shownSig ? shownSig.split("\n") : []), r && r.height > 0 ? r.width / r.height : 1.6, arrange, cardSizes);
  }, [g, shownSig, arrange, cardSizes]);
  const filterSig = `${[...off].sort().join(",")}|${q}|${arrange}`;
  const detailPad = () => {
    const width = stageRef.current?.clientWidth || 900;
    return Math.min(460, width * 0.6) + 10;
  };
  const centerCard = (k) => {
    const size = cardSizes.get(k);
    vp.centerOn(...cardCenter(lay.pos.get(k), size), detailPad(), size[0]);
  };
  const reveal = (k) => {
    const at = lay?.pos.get(k), st = stageRef.current;
    if (!at || !st) return;
    const { x, s } = vp.v.current, left = x + at[0] * s;
    if (left < 0 || left + cardSizes.get(k)[0] * s > st.clientWidth - detailPad()) centerCard(k);
  };
  const barH = () => barRef.current?.firstElementChild?.offsetHeight || 44;
  const fit = useCallback2((anim = false) => {
    const st = stageRef.current;
    const panelW = sel && lineage ? detailPad() : 0;
    const bottom = (footRef.current?.offsetHeight || 34) + 10;
    if (lay && st && st.clientWidth > panelW + 40 && st.clientHeight > barH() + bottom + 10) vp.fitBox(lay.box, barH() + 10, panelW, anim, bottom);
  }, [lay, vp, sel, lineage]);
  const prev = useRef2({ lay: null, cardSizes: null, filterSig: "" });
  useLayoutEffect(() => {
    const key = `${mode}|${board}`;
    const p = prev.current;
    if (!lay || isPlaceholderData) {
      vp.apply();
      return;
    }
    if (fittedFor.current !== key) {
      fittedFor.current = key;
      userMoved.current = false;
      fit(false);
    } else if (p.lay && p.lay !== lay) {
      vp.animate(true);
      const both = (k) => p.lay.pos.has(k) && lay.pos.has(k);
      let anchor = sel && both(sel) ? sel : null;
      if (!anchor && p.filterSig !== filterSig) {
        userMoved.current = false;
        fit(true);
      } else {
        if (!anchor) {
          const r = stageRef.current?.getBoundingClientRect(), c = vp.v.current;
          if (r) {
            const cx = (r.width / 2 - c.x) / c.s, cy = (r.height / 2 - c.y) / c.s;
            let best = Infinity;
            for (const [k, at] of p.lay.pos) {
              if (!lay.pos.has(k)) continue;
              const [x, y] = cardCenter(at, p.cardSizes.get(k));
              const dd = (x - cx) ** 2 + (y - cy) ** 2;
              if (dd < best) {
                best = dd;
                anchor = k;
              }
            }
          }
        }
        if (anchor) {
          const [ox, oy] = cardCenter(p.lay.pos.get(anchor), p.cardSizes.get(anchor));
          const [nx, ny] = cardCenter(lay.pos.get(anchor), cardSizes.get(anchor));
          if (ox !== nx || oy !== ny) vp.shift(ox - nx, oy - ny);
          else vp.apply();
        } else fit(true);
      }
    } else vp.apply();
    prev.current = { lay, cardSizes, filterSig };
  });
  const resizeRef = useRef2(null);
  resizeRef.current = () => sel ? reveal(sel) : fit(false);
  useEffect2(() => {
    if (!canWrite()) return;
    const written = route.write({ task: sel, mode, board, arrange, connection: scope.connection, profile: scope.profile }, expectedHash.current);
    if (written) expectedHash.current = written;
  }, [sel, mode, board, arrange]);
  useEffect2(() => {
    const k = deepTask.current;
    if (!canWrite() || isPlaceholderData || !k || !lay || !lay.pos.has(k)) return;
    deepTask.current = null;
    userMoved.current = false;
    vp.animate(true);
    centerCard(k);
  }, [lay, cardSizes, vp, isPlaceholderData]);
  useEffect2(() => {
    const st = stageRef.current;
    if (!st) return void 0;
    const onWheel = (e) => {
      e.preventDefault();
      userMoved.current = true;
      const r = st.getBoundingClientRect();
      vp.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 15e-4)), e.clientX - r.left, e.clientY - r.top);
    };
    st.addEventListener("wheel", onWheel, { passive: false });
    let size = "";
    const ro = new ResizeObserver(() => {
      const s = `${st.clientWidth}x${st.clientHeight}x${barH()}`;
      if (s === size) return;
      const first = !size;
      size = s;
      if (!first && !userMoved.current) resizeRef.current();
    });
    ro.observe(st);
    if (barRef.current?.firstElementChild) ro.observe(barRef.current.firstElementChild);
    return () => {
      st.removeEventListener("wheel", onWheel);
      ro.disconnect();
    };
  }, [vp.zoomAt]);
  const drag = useRef2(null);
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, vx: vp.v.current.x, vy: vp.v.current.y, moved: false, id: e.pointerId };
  };
  const onPointerMove = (e) => {
    const dr = drag.current;
    if (!dr || dr.id !== e.pointerId) return;
    const dx = e.clientX - dr.x, dy = e.clientY - dr.y;
    if (!dr.moved && Math.hypot(dx, dy) < 4) return;
    if (!dr.moved) {
      dr.moved = true;
      userMoved.current = true;
      vp.animate(false);
      stageRef.current.setPointerCapture(e.pointerId);
      stageRef.current.classList.add("drag");
    }
    vp.v.current.x = dr.vx + dx;
    vp.v.current.y = dr.vy + dy;
    vp.apply();
  };
  const onPointerUp = () => {
    stageRef.current?.classList.remove("drag");
  };
  const onStageClick = (e) => {
    if (drag.current?.moved) {
      drag.current = null;
      return;
    }
    drag.current = null;
    if (!e.target.closest(".kg-node")) setSel(null);
  };
  const pick = useCallback2((k, center) => {
    setSel((prevSel) => prevSel === k && !center ? null : k);
    if (center) {
      pageRef.current?.querySelector(".kg-panel h2")?.focus({ preventScroll: true });
    }
    if (!lay?.pos.has(k) || !center && k === sel) return;
    userMoved.current = false;
    if (center) centerCard(k);
    else reveal(k);
  }, [lay, cardSizes, vp, sel]);
  const closePanel = () => {
    pageRef.current?.querySelector(".kg-node.sel")?.focus({ preventScroll: true });
    setSel(null);
  };
  const toggle = (s, solo, present) => setOff((prevOff) => {
    const n = new Set(prevOff);
    if (solo) {
      const isSolo = !prevOff.has(s) && present.every((x) => x === s || prevOff.has(x));
      n.clear();
      if (!isSolo) present.forEach((x) => x !== s && n.add(x));
    } else if (n.has(s)) n.delete(s);
    else n.add(s);
    return n;
  });
  const zoomCenter = (f) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (r) vp.zoomAt(f, r.width / 2, r.height / 2);
  };
  const onKeyDown = (e) => {
    if (e.target.tagName === "INPUT") {
      if (e.key === "Escape") {
        e.stopPropagation();
        setSearch("");
        pageRef.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (e.key === "Escape") closePanel();
    else if (e.key === "0") fit(true);
    else if (e.key === "+" || e.key === "=") zoomCenter(1.25);
    else if (e.key === "-") zoomCenter(0.8);
    else if (e.key === "/") {
      e.preventDefault();
      pageRef.current?.querySelector(".kg-bar input")?.focus();
    } else return;
    e.stopPropagation();
  };
  let body;
  if (error && !g) {
    const where = `backend "${scope.connection}", profile "${scope.profile}"`;
    body = h4("div", { style: { paddingTop: 80 } }, h4(ErrorState, { title: "Kanban graph backend unreachable", description: `${error.message || error} (${where}). The Python half answers only on a backend where kanban-graph is installed, in plugins.enabled and restarted since; a remote gateway needs its own install. To see this machine's boards, switch the window to This device.` }));
  } else if (isLoading || !g) {
    body = h4("div", { style: { paddingTop: 120, display: "grid", placeItems: "center" } }, h4(Loader, null));
  } else if (!g.tasks.length) {
    body = h4("div", { style: { paddingTop: 80 } }, h4(EmptyState, { title: mode === "running" ? "Nothing is running" : "No tasks", description: g.notice || (mode === "running" ? "No task is in the running state on these boards. Switch to Open to see queued work." : "These boards have no tasks in this view.") }));
  } else {
    const any = !!lineage;
    const on = (k) => k === sel || rel.has(k);
    bandRefs.current = [];
    body = h4(
      "div",
      { ref: worldRef, className: "kg-world" },
      ...lay.bands.map((b, i) => h4(
        "div",
        { key: `b-${b.slug}`, className: "kg-band", style: { transform: `translate(${b.x - 24}px,${b.y - 8}px)`, width: b.w + 48, height: b.h + 16 } },
        h4(
          "div",
          { className: "kg-band-t", ref: (el) => {
            bandRefs.current[i] = el;
          } },
          h4("span", null, b.name),
          h4("small", null, [b.slug, b.shown === b.n ? `${b.n} tasks` : `${b.shown}/${b.n} tasks`, ...g.statuses.filter((s) => b.counts[s]).map((s) => `${b.counts[s]} ${s}`)].join(SEP))
        )
      )),
      ...lay.lanes.map((lane) => h4(
        "div",
        {
          key: lane.key,
          className: "kg-band kg-lane",
          "data-lane": lane.key,
          style: { transform: `translate(${lane.x}px,${lane.y}px)`, width: lane.w, height: lane.h }
        },
        h4(
          "div",
          { className: "kg-lane-title", title: `${lane.label} · ${plural(lane.count, "task")}` },
          h4("span", null, lane.label),
          h4("small", null, lane.count)
        )
      )),
      h4(
        "svg",
        { width: 1, height: 1, key: "edges" },
        h4("defs", null, h4(
          "marker",
          { id: "kg-ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" },
          h4("path", { d: "M0,0 L10,5 L0,10 z", fill: "var(--ui-text-tertiary)" })
        )),
        ...lay.links.map(([p, c]) => {
          const hl = any && on(p) && on(c);
          if (lay.quiet && !hl) return null;
          const path = lay.routes.get(`${p}>${c}`);
          const cross = lay.laneByTask.get(p) !== lay.laneByTask.get(c);
          return h4("path", { key: `${p}>${c}`, className: `kg-edge${cross ? " kg-cross-lane" : ""}${hl ? " hl" : ""}${any && !hl ? " kg-dim" : ""}`, d: path, style: { d: `path("${path}")` }, markerEnd: "url(#kg-ah)" });
        })
      ),
      ...g.tasks.filter((t2) => lay.pos.has(t2.k)).map((t2) => h4(Node, {
        key: t2.k,
        t: t2,
        at: lay.pos.get(t2.k),
        size: cardSizes.get(t2.k),
        view,
        onPick: pick,
        cls: `${t2.k === sel ? " sel" : ""}${rel.has(t2.k) ? " rel" : ""}${any && !on(t2.k) ? " kg-dim" : ""}`
      }))
    );
  }
  const shown = lay ? lay.pos.size : 0;
  const t = sel && d ? d.byK.get(sel) : null;
  return h4(
    Shell,
    { prefix: "kg", pageRef, onKeyDown },
    h4(Stage, { prefix: "kg", stageRef, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture: onStageClick } }, body),
    h4("div", { ref: barRef }, h4(Toolbar, { boards: boardList?.boards, search, setSearch, onFit: () => fit(true), onZoom: zoomCenter, failed: error ? String(error.message || error) : "" })),
    g ? h4(Footer, { g, off, toggle, footRef, hint: `${g.notice ? `${g.notice} ` : ""}${shown}/${g.tasks.length} tasks, ${lay ? lay.links.length : 0}/${g.links.length} links, ${plural(lay ? lay.bands.length : 0, "board")}${lay && lay.implied ? `, ${lay.implied} implied hidden` : ""}${g.hidden.length ? ` (hidden: ${g.hidden.join(", ")})` : ""}${lay && lay.quiet && !sel ? ", arrows on select" : ""}${isFetching ? ", refreshing" : ""}. Data ${hm(g.generated)}` }) : null,
    t && lineage ? h4(Panel, { t, A: lineage.A, B: lineage.B, byK: d.byK, hidden: g.hidden, generated: g.generated, onPick: pick, onClose: closePanel }) : null
  );
}

// desktop/src/index.js
var index_default = {
  id: ID,
  name: "Kanban Graph",
  register(ctx) {
    setApi(ctx);
    $mode.set(ctx.storage.get("mode", DEFAULTS.mode));
    $arrange.set(KG_MODES.some(([m]) => m === ctx.storage.get("arrange")) ? ctx.storage.get("arrange") : DEFAULTS.arrange);
    $density.set(DENSITIES.some((d) => d.id === ctx.storage.get("density")) ? ctx.storage.get("density") : DEFAULTS.density);
    $color.set(COLOR_BYS.some((c) => c.id === ctx.storage.get("color")) ? ctx.storage.get("color") : DEFAULTS.color);
    const fields = ctx.storage.get("fields", null);
    $fields.set(Array.isArray(fields) ? SUBTITLE_FIELDS.map((f) => f.id).filter((id) => fields.includes(id)) : DEFAULTS.fields);
    $indicators.set(normalizeIndicators(ctx.storage.get("indicators", null)));
    const unmountStyle = mountStyle(ID, CSS);
    const stopBackendFocus = observeBackendFocus();
    ctx.setInterval(() => {
      if ($paused.get()) return;
      const now = Math.floor(Date.now() / 1e3);
      $now.set(now);
      $minute.set(Math.floor(now / 60));
    }, 1e3);
    ctx.onDispose(() => {
      stopBackendFocus();
      unmountStyle();
      setApi(null);
    });
    const openGraph = () => {
      host3.navigate(route.on() ? window.location.hash.replace(/^#/, "") : PATH);
    };
    ctx.registerMany([
      { id: "page", area: ROUTES_AREA, data: { path: PATH }, render: () => h5(GraphPage) },
      { id: "nav", area: SIDEBAR_NAV_AREA, order: 51, data: { path: PATH, label: "Kanban graph", codicon: "type-hierarchy" } },
      {
        id: "open",
        area: PALETTE_AREA,
        data: {
          id: "kanban-graph.open",
          action: "kanban-graph.open",
          label: "Open kanban graph",
          keywords: ["kanban", "graph", "dependencies", "lineage", "running"],
          run: openGraph
        }
      }
    ]);
  }
};
export {
  index_default as default
};
