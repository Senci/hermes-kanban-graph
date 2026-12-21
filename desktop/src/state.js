// Module state, bound in register() and reset on dispose.
import { atom, queryClient } from '@hermes/plugin-sdk'

import { DEFAULTS, ID } from './model.js'
import { readBackendScope } from './kit/live.js'
import { scopeKey } from './kit/route.js'

export let api = null
export const setApi = ctx => { api = ctx }
export const $now = atom(Math.floor(Date.now() / 1000))
// Whole minutes since the epoch: a card re-renders once a minute for its stale flag, not every second.
export const $minute = atom(Math.floor(Date.now() / 60000))
export const $mode = atom(DEFAULTS.mode)
export const $board = atom(DEFAULTS.board)
export const $arrange = atom(DEFAULTS.arrange)
export const $density = atom(DEFAULTS.density)
export const $fields = atom(DEFAULTS.fields)
export const $color = atom(DEFAULTS.color)
export const $indicators = atom(DEFAULTS.indicators)
// Not remembered: a freeze that outlives the page would look like a broken graph.
export const $paused = atom(false)

// Every remembered choice, by storage key.
const PREFS = { mode: $mode, board: $board, arrange: $arrange, density: $density, fields: $fields, color: $color, indicators: $indicators }

const prefKey = (key, scope = readBackendScope()) => key === 'board' && scope
  ? `board:${JSON.stringify([scope.connection, scope.profile])}` : key

export function loadBoard(scope) {
  $board.set(api?.storage.get(prefKey('board', scope), DEFAULTS.board) ?? DEFAULTS.board)
}

export function setPref(key, value) {
  PREFS[key].set(value)
  api?.storage.set(prefKey(key), value)
}

// Resuming fetches once, so the page catches up with what it skipped.
export function setPaused(on) {
  if ($paused.get() === on) return
  $paused.set(on)
  const scope = !on && readBackendScope()
  if (scope) void queryClient.invalidateQueries({ queryKey: [ID, 'graph', ...scopeKey(scope)] })
}

// Forget every remembered choice and show the defaults again.
export function resetToolbar() {
  for (const [key, a] of Object.entries(PREFS)) {
    api?.storage.remove(prefKey(key))
    a.set(DEFAULTS[key])
  }
  setPaused(false)
}
