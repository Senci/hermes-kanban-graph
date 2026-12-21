import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { createRoute, focusedScope, isCurrentScope, requestInScope } from '../desktop/src/kit/route.js'

const route = createRoute('/graph', { select: 'task', params: ['board', 'connection', 'profile'] })
const alpha = { connection: 'source A', profile: 'default' }
const beta = { connection: 'source B', profile: 'default' }
function at(hash) {
  globalThis.window = { location: { hash }, history: { replaceState(_s, _t, hash) { window.location.hash = hash } } }
}

test('selection from one source is not opened on a source with the same profile name', () => {
  at('#' + route.href({ ...alpha, task: 'default/t1' }))
  assert.equal(route.read(alpha).task, 'default/t1')
  assert.equal(route.read(beta), null)
})

test('portable legacy links work in the current scope but partial scopes fail closed', () => {
  at('#/graph?task=default%2Ft1')
  assert.equal(route.read(beta).task, 'default/t1')
  at('#/graph?task=default%2Ft1&profile=default')
  assert.equal(route.read(beta), null)
})

test('a stale replace cannot overwrite an incoming link', () => {
  at('#/graph?task=new')
  route.write({ ...alpha, task: 'old' }, '#/graph?task=old')
  assert.equal(window.location.hash, '#/graph?task=new')
})

const scope = (connectionId = 'source A', profile = 'default', epoch = 1) =>
  focusedScope({ connectionId, profile }, epoch, 1)

test('unresolved focused owners cannot read or dispatch', async () => {
  const missing = focusedScope(null, 1, 1)
  at('#/graph?task=default%2Ft1')
  assert.equal(route.read(missing), null)
  let called = false
  await assert.rejects(requestInScope(missing, () => missing, () => { called = true }))
  assert.equal(called, false)
})

test('owner matching includes both the focused bot and activation epoch', () => {
  assert.equal(isCurrentScope(scope(), scope()), true)
  assert.equal(isCurrentScope(scope(), scope('source B')), false)
  assert.equal(isCurrentScope(scope(), scope('source A', 'worker')), false)
  assert.equal(isCurrentScope(scope(), scope('source A', 'default', 2)), false)
})

test('an in-flight result cannot publish after switching away and back', async () => {
  let current = scope(), finish
  const pending = requestInScope(current, () => current, () => new Promise(resolve => { finish = resolve }))
  current = scope('source B', 'default', 2)
  current = scope('source A', 'default', 3)
  finish({ tasks: ['stale'] })
  await assert.rejects(pending, /route changed/)
  assert.deepEqual(await requestInScope(current, () => current, async () => ({ tasks: ['fresh'] })), { tasks: ['fresh'] })
})

// Run the real focus adapter and query functions against the SDK boundary.
const sdkUrl = 'data:text/javascript,' + encodeURIComponent(`
  export function atom(value) {
    const listeners = new Set()
    return {
      get: () => value,
      set(next) { value = next; for (const listener of listeners) listener(next) },
      subscribe(listener) { listeners.add(listener); listener(value); return () => listeners.delete(listener) }
    }
  }
  export const host = { state: { focusedSessionOwner: atom(null) } }
  export const epoch = atom(1)
  export const gatewayActivationEpoch = () => epoch.get()
  export const useGatewayActivationEpoch = gatewayActivationEpoch
  export const useValue = store => store.get()
  export const useQuery = options => options
  export const queryClient = {}
`)
const hooks = registerHooks({ resolve(specifier, context, next) {
  return specifier === '@hermes/plugin-sdk' ? { url: sdkUrl, shortCircuit: true } : next(specifier, context)
} })
const { epoch, host } = await import(sdkUrl)
const live = await import('../desktop/src/kit/live.js')
const { useBoards, useGraph } = await import('../desktop/src/data.js')
const { $board, loadBoard, setApi, setPref } = await import('../desktop/src/state.js')
hooks.deregister()

const ownerA = { connectionId: 'source A', profile: 'default' }
const setOwner = owner => host.state.focusedSessionOwner.set(owner)
const roundTrip = () => { setOwner({ ...ownerA, profile: 'worker' }); setOwner(ownerA) }
const { readBackendScope, useBackend } = live

function beginFocusTest(t) {
  epoch.set(1)
  setOwner(ownerA)
  const stop = live.observeBackendFocus()
  t.after(() => { setApi(null); stop() })
}

test('focus round trips between reads invalidate pending work, not links or preferences', async t => {
  beginFocusTest(t)
  const first = readBackendScope()
  const saved = new Map()
  setApi({ storage: { get: (key, fallback) => saved.get(key) ?? fallback, set: (key, value) => saved.set(key, value) } })
  setPref('board', 'planning')
  const href = route.href({ ...first, task: 'planning/t1' })
  at('#' + href)

  let finish
  const pending = requestInScope(first, readBackendScope, () => new Promise(resolve => { finish = resolve }))
  roundTrip()
  const returned = readBackendScope()
  finish('stale')
  await assert.rejects(pending, /route changed/)
  assert.equal(first.epoch, returned.epoch)
  assert.deepEqual(useBackend(), returned)
  assert.equal(route.href({ ...returned, task: 'planning/t1' }), href)
  assert.equal(route.read(returned).task, 'planning/t1')
  loadBoard(returned)
  assert.equal($board.get(), 'planning')

  setOwner({ ...ownerA }) // same backend, freshly allocated owner descriptor
  assert.deepEqual(readBackendScope(), returned)
  setOwner(null)
  assert.equal(readBackendScope(), null)
  setOwner(ownerA)
  assert.equal(isCurrentScope(returned, readBackendScope()), false)
})

for (const [label, changeScope] of [['focus round trip', roundTrip], ['socket activation', () => epoch.set(2)]]) {
  test(`graph and board GETs do not coalesce across a ${label}`, async t => {
    beginFocusTest(t)
    const inFlight = new Map()
    setApi({ rest(path) {
      if (!inFlight.has(path)) {
        let finish
        const pending = new Promise(resolve => { finish = resolve })
        inFlight.set(path, { pending, finish })
      }
      return inFlight.get(path).pending
    } })
    const queries = scope => [useGraph(scope, 'open', 'a + b'), useBoards(scope)]
    const before = queries(readBackendScope())
    const stale = Promise.allSettled(before.map(q => q.queryFn()))
    changeScope()
    const after = queries(readBackendScope())
    const fresh = Promise.allSettled(after.map(q => q.queryFn()))
    const calls = [...inFlight.entries()]
    calls.forEach(([, call], i) => call.finish(i < before.length ? 'stale' : 'fresh'))

    assert.deepEqual(await fresh, [{ status: 'fulfilled', value: 'fresh' }, { status: 'fulfilled', value: 'fresh' }])
    for (const result of await stale) assert.match(result.reason.message, /route changed/)
    after.forEach((q, i) => assert.notDeepEqual(q.queryKey, before[i].queryKey))
    const urls = calls.map(([path]) => new URL(path, 'https://unused.invalid'))
    assert.deepEqual(urls.map(url => url.pathname), ['/graph', '/boards', '/graph', '/boards'])
    for (const graph of [urls[0], urls[2]]) {
      assert.equal(graph.searchParams.get('hide'), 'done')
      assert.equal(graph.searchParams.get('board'), 'a + b')
    }
  })
}
