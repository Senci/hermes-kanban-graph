// Card size, shared by the layout and the page. Outside the layout markers on purpose: the snapshot
// template defines its own NW and NH before it pastes the layout block.
export const NW = 240, NH = 58

export const TITLE_FONT = '600 12.5px'
export const SUBTITLE_FONT = '400 11px'

// Border-box geometry mirrors the card rules in css.js. Include the 2px selected border
// in the width budget so selecting a task doesn't change its text wrapping.
const INSET_X = 28, STATUS = 22, INDICATOR = 18, INDICATORS_GAP = 2
const DENSITY = {
  comfortable: { min: 116, max: 336, chrome: 18, lines: 2, subtitle: true },
  compact: { min: 108, max: 308, chrome: 14, lines: 2 },
  condensed: { min: 104, max: 284, chrome: 8, lines: 1 }
}
const approximate = (text, kind) => [...text].length * (kind === 'subtitle' ? 6 : 7)
const normalize = text => String(text ?? '').trim().replace(/\s+/gu, ' ')

export function cardSize({ title, subtitle, density, icons = 0 }, measure = approximate) {
  const { min, max, chrome, lines, subtitle: showSubtitle } = DENSITY[density] || DENSITY.comfortable
  const sub = showSubtitle ? normalize(subtitle) : ''
  const fixed = INSET_X + STATUS + (icons ? icons * INDICATOR + INDICATORS_GAP : 0)
  const titleWidth = Math.ceil(measure(normalize(title), 'title'))
  const w = Math.min(max, Math.max(min, fixed + titleWidth, INSET_X + Math.ceil(measure(sub, 'subtitle'))))
  const titleLines = lines > 1 && titleWidth > w - fixed ? 2 : 1
  return [w, chrome + titleLines * 17 + (sub ? 18 : 0)]
}

export function cardCenter(at, size) {
  return [at[0] + size[0] / 2, at[1] + size[1] / 2]
}
