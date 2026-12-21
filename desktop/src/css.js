// kanban-graph's stylesheet: the graph rules in kit/css.js plus the rules only this page has (status
// icon sizing in the card text, the detail panel code blocks, run table, activity list).
import { graphCss } from './kit/css.js'

import { ANIM_MS } from './model.js'

const bar = `
.kg-bar .kg-seg{grid-auto-columns:auto}
.kg-bar .kg-arrange{width:min(178px,100%);min-width:0}
.kg-lane-note{flex:1 0 100%;min-width:0;color:var(--ui-text-secondary);font-size:11.5px}
`
const nodeText = `
.kg-node{box-sizing:border-box;font-family:inherit}
.kg-node:focus-visible,.kg-rl:focus-visible{outline:2px solid var(--ui-accent);outline-offset:2px;opacity:1}
.kg-node .kg-t{display:flex;align-items:flex-start;gap:6px;font-size:12.5px;font-weight:600;line-height:17px}
.kg-node .kg-tt{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.kg-node[data-density="condensed"] .kg-tt{display:block;white-space:nowrap;text-overflow:ellipsis}
.kg-node .kg-status-icon,.kg-node .kg-flags>span{display:inline-flex;flex:none;justify-content:center;align-items:center;width:14px;height:17px}
.kg-node .kg-flags .codicon,.kg-node .kg-status-icon .codicon{font-size:13px}
.kg-node .kg-flags{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:4px}
.kg-node .kg-s{font-size:11px;font-weight:400;line-height:15px;color:var(--ui-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kg-lane{box-sizing:border-box;border-style:solid;border-radius:8px;background:color-mix(in srgb,var(--ui-bg-elevated) 45%,transparent)}
.kg-lane-title{box-sizing:border-box;position:absolute;inset:14px auto auto 12px;width:144px;display:flex;align-items:baseline;gap:.45em;font-size:17px;font-weight:600;line-height:1.12;color:var(--ui-text-primary);pointer-events:auto}
.kg-lane-title>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kg-lane-title>small{flex:none;font-size:.66em;font-weight:500;color:var(--ui-text-secondary)}
`
const edge = `.kg-edge.kg-cross-lane{stroke:var(--ui-text-tertiary);stroke-dasharray:6 4}.kg-edge.kg-cross-lane.hl{stroke:var(--ui-accent)}`
const panel = `
.kg-pbody pre{margin:4px 0 10px;padding:8px;white-space:pre-wrap;word-break:break-word;border:1px solid var(--ui-stroke-secondary);border-radius:6px;background:var(--ui-bg-editor);font:11.5px/1.45 var(--font-mono,ui-monospace,monospace)}
`
const end = `
.kg-runs{width:100%;border-collapse:collapse;font-size:11.5px;margin:4px 0 10px}
.kg-runs td{padding:2px 6px 2px 0;vertical-align:top;border-top:1px solid var(--ui-stroke-secondary)}
.kg-acts{margin:4px 0 10px;font:11px/1.4 var(--font-mono,ui-monospace,monospace)}
.kg-acts>div{display:grid;grid-template-columns:44px 96px 1fr;gap:6px;padding:2px 0;border-top:1px solid var(--ui-stroke-secondary)}
.kg-acts b{font-weight:600;color:var(--ui-green)}
.kg-acts span:last-child{display:-webkit-box;overflow:hidden;word-break:break-word;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.kg-view{display:grid;gap:10px;font-size:12px;width:min(290px,calc(100vw - 24px));max-height:var(--radix-popover-content-available-height,85vh);overflow-y:auto}
.kg-view-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.kg-view-row>span:first-child,.kg-view-sub>span{color:var(--ui-text-secondary)}
.kg-view-sub{display:grid;gap:6px}
.kg-view-sub small{color:var(--ui-text-tertiary)}
.kg-view-label{display:inline-flex;align-items:center;gap:6px}
.kg-live-dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:4px}
`

export const CSS = graphCss('kg', ANIM_MS, { bar, edge, nodeText, panel, end })
