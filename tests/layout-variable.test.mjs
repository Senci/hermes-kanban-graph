import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KG_MODES, kgLayout } from '../desktop/src/layout.js'
import { NW, NH } from '../desktop/src/sizes.js'

const task = (k, s, a, b = 'main') => ({ k, b, s, a })
const graph = (tasks, links) => ({ boards: [{ slug: 'main' }, { slug: 'other' }], statuses: ['ready', 'running', 'done'], tasks, links })
const show = g => new Set(g.tasks.map(t => t.k))
const fixture = graph([
  task('source', 'running', 'Zoe'), task('child', 'ready', 'Ada'), task('sibling', 'ready', 'Ada'),
  task('peer', 'ready', 'Zoe'), task('end', 'done', 'Zoe'), task('other', 'custom', '', 'other'),
], [['source', 'child'], ['source', 'sibling'], ['source', 'peer'], ['child', 'end']])
const sizes = new Map([['source', [400, 130]], ['child', [360, 185]], ['sibling', [290, 90]], ['peer', [180, 34]]])
const sizeOf = k => sizes.get(k) || [NW, NH]
const rect = (lay, k) => {
  const [x, y] = lay.pos.get(k), [w, h] = sizeOf(k)
  return [x, y, x + w, y + h]
}
const contains = (outer, inner) => outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3]
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const bounds = ({ x, y, w, h }) => [x, y, x + w, y + h]
const endpoints = d => [d.split(' ')[0], d.split(' ').at(-1)].map(p => p.replace(/^[ML]/, '').split(',').map(Number))
const touches = ([x0, y0, x1, y1], [x, y]) => {
  const near = (a, b) => Math.abs(a - b) < 1e-8
  return ((near(x, x0) || near(x, x1)) && y >= y0 && y <= y1) ||
    ((near(y, y0) || near(y, y1)) && x >= x0 && x <= x1)
}

for (const mode of ['flow', 'down', 'status', 'grid']) {
  test(`${mode} packs measured cards without overlapping`, () => {
    const lay = kgLayout(fixture, show(fixture), 1.6, mode, sizes)
    fixture.tasks.forEach(({ k, b }, i) => {
      const r = rect(lay, k)
      for (const t of fixture.tasks.slice(i + 1)) assert.ok(!overlap(r, rect(lay, t.k)), `${k} overlaps ${t.k}`)
      assert.ok(contains(bounds(lay.bands.find(band => band.slug === b)), r), `${k} outside board`)
      assert.ok(contains(lay.box, r), `${k} outside fit box`)
    })
  })

  test(`${mode} attaches arrows to the measured edges`, () => {
    const lay = kgLayout(fixture, show(fixture), 1.6, mode, sizes)
    for (const [p, c] of lay.links) {
      const [from, to] = endpoints(lay.routes.get(`${p}>${c}`))
      assert.ok(touches(rect(lay, p), from), `${p}>${c} doesn't leave the source edge`)
      assert.ok(touches(rect(lay, c), to), `${p}>${c} doesn't enter the target edge`)
    }
  })
}
for (const [mode, labels] of [
  ['lanes-assignee', ['Ada', 'Zoe', 'Unassigned']],
  ['lanes-status', ['Ready', 'Running', 'Done', 'Unknown status']],
]) {
  test(`${mode} orders visible lane rows independently within each board`, () => {
    assert.ok(KG_MODES.some(([name]) => name === mode))
    const shown = new Set(['source', 'child', 'end', 'other'])
    const lay = kgLayout(fixture, shown, 1.6, mode)
    assert.deepEqual(lay.lanes.map(lane => lane.label), labels)
    assert.equal(new Set(lay.lanes.map(lane => lane.key)).size, labels.length)
    assert.equal(lay.lanes.reduce((sum, lane) => sum + lane.count, 0), shown.size)
    assert.equal(lay.pos.size, shown.size)
    const boards = lay.bands.map(bounds)
    lay.lanes.forEach((lane, i) => {
      const r = bounds(lane)
      assert.ok(boards.some(b => contains(b, r)))
      assert.ok(contains(lay.box, r))
      for (const other of lay.lanes.slice(i + 1)) assert.ok(!overlap(r, bounds(other)))
    })
  })

  test(`${mode} aligns dependency columns and stacks siblings below the lane header area`, () => {
    const lay = kgLayout(fixture, show(fixture), 1.6, mode, sizes)
    const [source, child, sibling, peer, end] = ['source', 'child', 'sibling', 'peer', 'end'].map(k => rect(lay, k))
    assert.equal(child[0], sibling[0])
    assert.equal(child[0], peer[0])
    assert.ok(source[2] < child[0] && child[2] < end[0])
    assert.ok(child[3] < sibling[1])
    const lane = lay.lanes.find(l => l.label === labels[0])
    assert.ok(contains(bounds(lane), child) && contains(bounds(lane), sibling))
    assert.ok(source[0] - lane.x >= 100 && source[0] - lane.x <= 220, 'bounded space for lane labels')
    const [from, to] = endpoints(lay.routes.get('source>child'))
    assert.equal(from[0], source[2])
    assert.equal(to[0], child[0])
  })

  test(`${mode} exposes exact lane membership for drawing handoffs`, () => {
    const lay = kgLayout(fixture, show(fixture), 1.6, mode, sizes)
    const index = lay.laneByTask
    assert.equal(index.size, lay.pos.size)
    assert.equal(index.get('child'), index.get('sibling'))
    assert.notEqual(index.get('source'), index.get('child'))
    assert.equal(index.get('peer') === index.get('child'), mode === 'lanes-status')
    for (const [k, key] of index) assert.ok(contains(bounds(lay.lanes.find(l => l.key === key)), rect(lay, k)))
  })
}

test('lane keys remain stable after filtering and empty views produce no lane bounds', () => {
  const g = graph([task('a', 'ready', 'Ada'), task('b', 'ready', 'Zoe'), task('c', 'ready', 'Ada', 'other')], [])
  const layout = shown => kgLayout(g, shown, 1.6, 'lanes-assignee')
  const complete = layout(show(g)), focused = layout(new Set(['a']))
  assert.equal(complete.lanes.filter(lane => lane.label === 'Ada').length, 2)
  assert.equal(new Set(complete.lanes.map(lane => lane.key)).size, 3)
  assert.deepEqual(focused.lanes.map(lane => lane.key), [complete.lanes.find(lane => lane.label === 'Ada').key])
  const empty = layout(new Set())
  assert.deepEqual(empty.lanes, [])
  assert.equal(empty.box, null)
})

test('swimlane handoffs clear wider cards and intermediate dependency columns', () => {
  const g = graph([
    task('a', 'ready', 'Ada'), task('wide', 'ready', 'Bea'),
    task('middle', 'ready', 'Bea'), task('later', 'ready', 'Bea'), task('b', 'done', 'Zoe'),
  ], [['a', 'b'], ['wide', 'middle'], ['middle', 'later'], ['later', 'b']])
  const measured = new Map([['a', [90, 25]], ['wide', [340, 90]], ['middle', [220, 95]], ['later', [280, 100]]])
  const lay = kgLayout(g, show(g), 1.6, 'lanes-assignee', measured)
  for (const key of ['a>b', 'later>b']) {
    const path = lay.routes.get(key)
    assert.match(path, /^M[\d.,-]+(?: L[\d.,-]+)+$/)
    const points = path.split(' ').map(p => p.slice(1).split(',').map(Number))
    for (const [k, [x, y]] of lay.pos) {
      const [w, h] = measured.get(k) || [NW, NH]
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i]
        assert.ok(ax === bx || ay === by, 'route follows shared gutters')
        assert.ok(!(ax === bx ? ax > x && ax < x + w && Math.max(ay, by) > y && Math.min(ay, by) < y + h
          : ay > y && ay < y + h && Math.max(ax, bx) > x && Math.min(ax, bx) < x + w), `${key} crosses ${k}`)
      }
    }
  }
})
