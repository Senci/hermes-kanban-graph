// The card view popover: how much a card shows. Choices are remembered like the toolbar's.
import { Button, Codicon, Popover, PopoverContent, PopoverTrigger, SegmentedControl, Switch, Tip, useValue } from '@hermes/plugin-sdk'
import { createElement as h } from 'react'

import { COLOR_BYS, DENSITIES, INDICATORS, SUBTITLE_FIELDS } from './model.js'
import { $color, $density, $fields, $indicators, setPref } from './state.js'

export function CardView() {
  const density = useValue($density), fields = useValue($fields), color = useValue($color)
  const indicators = useValue($indicators)
  const toggle = (key, options, enabled, id) => setPref(key, options.map(f => f.id).filter(x => (x === id) !== enabled.includes(x)))
  return h(Popover, null,
    h(Tip, { label: 'Card view' }, h(PopoverTrigger, { asChild: true }, h(Button, { size: 'icon-xs', variant: 'ghost', 'aria-label': 'Card view' }, h(Codicon, { name: 'settings-gear' })))),
    h(PopoverContent, { align: 'end', className: 'kg-view' },
      h('div', { className: 'kg-view-row', role: 'group', 'aria-label': 'Density', 'data-density': density },
        h('span', null, 'Density'),
        h(SegmentedControl, { options: DENSITIES, value: density, onChange: id => setPref('density', id) })),
      h('div', { className: 'kg-view-row', role: 'group', 'aria-label': 'Stripe color' },
        h('span', null, 'Stripe color'),
        h(SegmentedControl, { options: COLOR_BYS, value: color, onChange: id => setPref('color', id) })),
      h('div', { className: 'kg-view-sub', role: 'group', 'aria-label': 'Subtitle fields' },
        h('span', null, density === 'comfortable' ? 'Subtitle shows' : 'Subtitle shows in Comfortable'),
        ...SUBTITLE_FIELDS.map(f => h('label', { key: f.id, className: 'kg-view-row' },
          h('span', null, f.label),
          h(Switch, { size: 'xs', checked: fields.includes(f.id), disabled: density !== 'comfortable', onCheckedChange: () => toggle('fields', SUBTITLE_FIELDS, fields, f.id), 'aria-label': `Show ${f.label.toLowerCase()} in the subtitle` })))),
      h('div', { className: 'kg-view-sub', role: 'group', 'aria-label': 'Card indicators' },
        h('span', null, 'Card indicators'),
        ...INDICATORS.map(f => h('label', { key: f.id, className: 'kg-view-row' },
          h('span', { className: 'kg-view-label' }, h(Codicon, { name: f.icon, 'aria-hidden': true, style: { color: f.tone } }), f.label),
          h(Switch, { size: 'xs', checked: indicators.includes(f.id), onCheckedChange: () => toggle('indicators', INDICATORS, indicators, f.id), 'aria-label': `Show ${f.label.toLowerCase()} indicator` }))),
        h('small', null, 'Task status is always shown.'))))
}
