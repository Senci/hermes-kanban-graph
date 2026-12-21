import { useValue } from '@hermes/plugin-sdk'

import { readBackendScope, usePollingQuery } from './kit/live.js'
import { requestInScope, RouteChanged, scopeKey } from './kit/route.js'

import { ALL, ID, MODE_PARAMS } from './model.js'
import { $paused, api } from './state.js'

export function graphPath(mode, board) {
  const q = new URLSearchParams(MODE_PARAMS[mode] || {})
  if (board !== ALL) q.set('board', board)
  const s = q.toString()
  return s ? `/graph?${s}` : '/graph'
}

// Keep cache, placeholder data and in-flight reads within one visit to a focused backend.
function options(scope, kind, path, tail = []) {
  return {
    queryKey: [ID, kind, ...scopeKey(scope), ...tail],
    queryFn: () => requestInScope(scope, readBackendScope, () => {
      if (!api) throw new Error('kanban-graph not loaded')
      // SDK v1 coalesces in-flight GETs by owner and URL, independent of the query key.
      return api.rest(`${path}${path.includes('?') ? '&' : '?'}__kg_scope=${scope.epoch}.${scope.focusRevision}`)
    }),
    retry: (count, error) => !(error instanceof RouteChanged) && count < 3
  }
}

export function useGraph(scope, mode, board) {
  return usePollingQuery({
    ...options(scope, 'graph', graphPath(mode, board), [mode, board]),
    placeholderData: (prev, prevQuery) => scopeKey(scope).every((part, i) => part === prevQuery?.queryKey[i + 2]) ? prev : undefined,
    paused: useValue($paused)
  })
}

export function useBoards(scope) {
  return usePollingQuery({
    ...options(scope, 'boards', '/boards'),
    paused: useValue($paused),
    pollMs: 60_000,
    staleTime: 60_000
  })
}

export function derive(g) {
  const byK = new Map(g.tasks.map(t => [t.k, t]))
  const up = new Map(g.tasks.map(t => [t.k, []]))
  const down = new Map(g.tasks.map(t => [t.k, []]))
  for (const [p, c] of g.links) {
    down.get(p)?.push(c)
    up.get(c)?.push(p)
  }
  return { byK, up, down }
}
