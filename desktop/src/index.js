// Kanban graph: a live, read-only dependency graph across kanban boards. Data comes from this
// package's own backend (dashboard/plugin_api.py via ctx.rest), using buffered REST polling.
//
// Source of desktop/plugin.js. Build: `sh scripts/rebuild.sh` (esbuild 0.28.2, one file, SDK and react
// external; CONTRIBUTING.md has the details). The modules in kit/ are a one-time fork, edit them here.
// Every named import from '@hermes/plugin-sdk' must exist in the host's SDK at the oldest Hermes in
// plugin.yaml's requires_hermes; the loader import()s the bundle as a real ES module, so a missing
// export is a link-time SyntaxError that takes the page route, sidebar row and palette row down
// together.

import { host, ROUTES_AREA, SIDEBAR_NAV_AREA, PALETTE_AREA } from '@hermes/plugin-sdk'
import { createElement as h } from 'react'

import { mountStyle } from './kit/theme.js'

// Order matters: the bundle emits modules in this order and the layout markers must wrap the
// layout and kit/layered.js (see layout-start.js).
import './sizes.js'
import './layout-start.js'
import { KG_MODES } from './layout.js'
import './layout-end.js'

import { CSS } from './css.js'
import { observeBackendFocus } from './kit/live.js'
import { COLOR_BYS, DEFAULTS, DENSITIES, ID, normalizeIndicators, PATH, SUBTITLE_FIELDS } from './model.js'
import { GraphPage } from './page.js'
import { route } from './route.js'
import { $arrange, $color, $density, $fields, $indicators, $minute, $mode, $now, $paused, setApi } from './state.js'

export default {
  id: ID,
  name: 'Kanban Graph',
  register(ctx) {
    setApi(ctx)
    $mode.set(ctx.storage.get('mode', DEFAULTS.mode))
    $arrange.set(KG_MODES.some(([m]) => m === ctx.storage.get('arrange')) ? ctx.storage.get('arrange') : DEFAULTS.arrange)

    $density.set(DENSITIES.some(d => d.id === ctx.storage.get('density')) ? ctx.storage.get('density') : DEFAULTS.density)
    $color.set(COLOR_BYS.some(c => c.id === ctx.storage.get('color')) ? ctx.storage.get('color') : DEFAULTS.color)
    const fields = ctx.storage.get('fields', null)
    $fields.set(Array.isArray(fields) ? SUBTITLE_FIELDS.map(f => f.id).filter(id => fields.includes(id)) : DEFAULTS.fields)
    $indicators.set(normalizeIndicators(ctx.storage.get('indicators', null)))

    const unmountStyle = mountStyle(ID, CSS)
    const stopBackendFocus = observeBackendFocus()
    ctx.setInterval(() => {
      if ($paused.get()) return
      const now = Math.floor(Date.now() / 1000)
      $now.set(now)
      $minute.set(Math.floor(now / 60))
    }, 1000)

    ctx.onDispose(() => {
      stopBackendFocus()
      unmountStyle()
      setApi(null)
    })

    // The palette handler is route-independent: from anywhere it reveals the page; on the page it
    // re-asserts the current view, so a stray run never drops the selection you were reading.
    const openGraph = () => {
      host.navigate(route.on() ? window.location.hash.replace(/^#/, '') : PATH)
    }

    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path: PATH }, render: () => h(GraphPage) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, order: 51, data: { path: PATH, label: 'Kanban graph', codicon: 'type-hierarchy' } },
      {
        id: 'open',
        area: PALETTE_AREA,
        data: {
          id: 'kanban-graph.open',
          action: 'kanban-graph.open',
          label: 'Open kanban graph',
          keywords: ['kanban', 'graph', 'dependencies', 'lineage', 'running'],
          run: openGraph
        }
      }
    ])
  }
}
