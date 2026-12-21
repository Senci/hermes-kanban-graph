// forked from packages/ui-kit at 51feea6, no sync (D41)
// Buffered REST works without a streaming transport. React Query owns the poll lifecycle.
import { atom, gatewayActivationEpoch, host, useGatewayActivationEpoch, useQuery, useValue } from '@hermes/plugin-sdk'

import { focusedScope } from './route.js'

export const POLL_MS = 15_000

const $owner = host.state.focusedSessionOwner
const $focus = atom({ owner: null, revision: 0 })
const sameOwner = (a, b) => a?.connectionId === b?.connectionId && a?.profile === b?.profile

// Socket activation doesn't see focus-only switches. Observe every owner change while the plugin
// is registered, even if React skips the intermediate render or the graph page isn't mounted.
export function observeBackendFocus() {
  const update = next => {
    const owner = next?.connectionId && next.profile ? next : null
    const previous = $focus.get()
    if (!sameOwner(owner, previous.owner)) $focus.set({ owner, revision: previous.revision + 1 })
  }
  const stop = $owner.subscribe(update)
  return () => { stop(); update(null) }
}

export function readBackendScope() {
  const { owner, revision } = $focus.get()
  // Fail closed if called re-entrantly before the focus observer processes an owner change.
  return sameOwner(owner, $owner.get()) ? focusedScope(owner, gatewayActivationEpoch(), revision) : null
}

export function useBackend() {
  const { owner, revision } = useValue($focus)
  return focusedScope(owner, useGatewayActivationEpoch(), revision)
}

// A user pause stops automatic refreshes; a deliberate change of query key still fetches.
export function usePollingQuery({ paused = false, pollMs = POLL_MS, ...query }) {
  return useQuery({ ...query, refetchInterval: paused ? false : pollMs, ...(paused ? { refetchOnWindowFocus: false, refetchOnReconnect: false } : {}) })
}
