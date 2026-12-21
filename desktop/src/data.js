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

// Data is per backend: a gateway or profile switch must neither reuse nor show another backend's
// graph, so connection and profile are in the key and placeholder data crosses only a same-backend change.
function options(scope, kind, path, tail = []) {
  return {
    queryKey: [ID, kind, ...scopeKey(scope), ...tail],
    queryFn: () => requestInScope(scope, readBackendScope, () => {
      if (!api) throw new Error('kanban-graph not loaded')
      return api.rest(path)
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
