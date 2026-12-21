// forked from packages/ui-kit at 51feea6, no sync (D41)
// Buffered REST works without a streaming transport. React Query owns the poll lifecycle.
import { gatewayActivationEpoch, host, useGatewayActivationEpoch, useQuery, useValue } from '@hermes/plugin-sdk'

import { focusedScope } from './route.js'

export const POLL_MS = 15_000

// Data is per backend: a gateway or profile switch must neither reuse nor show another backend's
// data. Put both in every query key.
export const readBackendScope = () => focusedScope(host.state.focusedSessionOwner.get(), gatewayActivationEpoch())

export function useBackend() {
  return focusedScope(useValue(host.state.focusedSessionOwner), useGatewayActivationEpoch())
}

// A user pause stops automatic refreshes; a deliberate change of query key still fetches.
export function usePollingQuery({ paused = false, pollMs = POLL_MS, ...query }) {
  return useQuery({ ...query, refetchInterval: paused ? false : pollMs, ...(paused ? { refetchOnWindowFocus: false, refetchOnReconnect: false } : {}) })
}
