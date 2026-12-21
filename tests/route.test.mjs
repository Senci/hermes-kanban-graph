import assert from 'node:assert/strict'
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
  focusedScope({ connectionId, profile }, epoch)

test('unresolved focused owners cannot read or dispatch', async () => {
  const missing = focusedScope(null, 1)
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
