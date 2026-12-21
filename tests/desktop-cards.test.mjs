import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as sizes from '../desktop/src/sizes.js'
import * as model from '../desktop/src/model.js'

const measure = (text, kind) => [...text].length * (kind === 'subtitle' ? 6 : 8)
const size = (title, subtitle = '', density = 'comfortable', icons = 0) =>
  sizes.cardSize({ title, subtitle, density, icons }, measure)

test('short cards fit within the floor; long cards grow only up to the cap', () => {
  const short = size('Ship it')
  const medium = size('Read the deployment notes')
  const long = size('Long unbroken title '.repeat(50))
  assert.ok(short[0] < medium[0] && medium[0] < long[0])
  assert.ok(long[0] <= 340)
  assert.ok(long[1] > medium[1])
})

test('subtitle width and height are only reserved when the density renders one', () => {
  const plain = size('Ship it')
  const subtitle = size('Ship it', 'task-id · someone · a-very-long-model-name')
  assert.ok(subtitle[0] > plain[0] && subtitle[1] > plain[1])
  assert.deepEqual(size('Ship it', 'a really long subtitle '.repeat(30), 'compact'), size('Ship it', '', 'compact'))
})

test('compact can wrap twice; condensed stays one line and is shorter even for a short title', () => {
  const title = 'Read the deployment notes '.repeat(50)
  assert.ok(size(title, '', 'compact')[1] > size('Ship it', '', 'compact')[1])
  assert.equal(size(title, '', 'condensed')[1], size('Ship it', '', 'condensed')[1])
  assert.ok(size('Ship it', '', 'condensed')[1] < size('Ship it', '', 'compact')[1])
})

test('only present icons widen cards and their reserve does not uncap the width', () => {
  assert.ok(size('Read the deployment notes', '', 'comfortable', 4)[0] > size('Read the deployment notes')[0])
  assert.equal(size('Long title '.repeat(100), '', 'comfortable', 4)[0], size('Long title '.repeat(100))[0])
})

const indicatorIds = ['priority', 'blocked', 'failed', 'stale']

test('indicator preferences default to all, preserve an explicit empty pick, and normalize stored IDs', () => {
  assert.deepEqual(model.DEFAULTS.indicators, indicatorIds)
  assert.deepEqual(model.normalizeIndicators(null), indicatorIds)
  assert.deepEqual(model.normalizeIndicators([]), [])
  assert.deepEqual(model.normalizeIndicators(['stale', 'obsolete', 'priority', 'stale']), ['priority', 'stale'])
})

test('indicators reflect individual signals, not every selected setting on every task', () => {
  assert.deepEqual(model.cardIndicators({ s: 'ready', p: 0, f: 0 }, 0), [])
  const active = model.cardIndicators({ s: 'blocked', p: 4, f: 2, bk: 'Waiting on approval' }, 6)
  assert.deepEqual(active.map(b => b.id), indicatorIds)
  assert.deepEqual(active.map(b => b.label), ['Priority 4', 'Blocked: Waiting on approval', '2 failed runs', 'No heartbeat for 6 min'])
  assert.deepEqual(model.cardIndicators({ s: 'blocked' }, 0).map(b => b.label), ['Blocked'])
  assert.deepEqual(model.cardIndicators({ s: 'done', f: 1 }, 0).map(b => b.label), ['1 failed run'])
})

test('centering uses each card’s own measured width and height', () => {
  assert.deepEqual(sizes.cardCenter([10, 40], [150, 30]), [85, 55])
  assert.deepEqual(sizes.cardCenter([10, 40], [300, 70]), [160, 75])
})
