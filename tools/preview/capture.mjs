// Reproduce the documentation screenshots from the actual desktop bundle, with synthetic data.
// This is not a native Hermes Desktop acceptance test. Only the SDK chrome is a stand-in.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const isBaseline = process.argv.includes('--baseline')
const tmp = await mkdtemp(join(tmpdir(), 'kg-capture-'))
const dest = resolve(process.env.KG_SHOTS_DIR || (isBaseline ? tmp : join(root, 'docs/assets')))
const deps = join(here, 'node_modules')
const codicon = join(deps, '@vscode/codicons/dist')
const [hostCss, codiconCss, font] = await Promise.all(['host.css', join(codicon, 'codicon.css'), join(codicon, 'codicon.ttf')].map((p, i) => readFile(i ? p : join(here, p))))
const icons = String(codiconCss).replace(/url\(["']?\.\/codicon\.ttf[^)]*\)/g, `url(data:font/ttf;base64,${font.toString('base64')})`)
const licenses = await Promise.all([join(root, 'LICENSE'), ...['react', 'react-dom', 'scheduler', '@vscode/codicons'].map(p => join(deps, p, 'LICENSE'))].map(p => readFile(p, 'utf8')))
const entry = `import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import plugin from ${JSON.stringify(join(root, 'desktop/plugin.js'))};
import { fixture } from ${JSON.stringify(join(here, 'fixture.mjs'))};
const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get('theme') || 'dark';
const storage = new Map(Object.entries({mode:'all',arrange:params.get('layout') || 'flow', density:params.get('density') || 'comfortable'}));
const now = Math.floor(Date.now()/60000)*60;
const root = createRoot(document.querySelector('#preview'));
plugin.register({
  storage: { get:(k,f)=>storage.has(k)?storage.get(k):f, set:(k,v)=>storage.set(k,v), remove:k=>storage.delete(k) },
  rest: async path => fixture(path, now), setInterval() {}, onDispose() {},
  registerMany(contrib) { root.render(contrib.find(x=>x.id==='page').render()); },
});`
const bundled = await build({ stdin: { contents: entry, resolveDir: here }, alias: { '@hermes/plugin-sdk': join(here, 'sdk.mjs') }, nodePaths: [deps], define: { 'process.env.NODE_ENV': '"production"' }, bundle: true, minify: true, write: false, format: 'iife' })
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kanban Graph · demo workspace</title><style>${icons}\n${hostCss}</style></head>
<body><header class="windowbar"><i class="codicon codicon-type-hierarchy" aria-hidden="true"></i><strong>Hermes Desktop / Kanban Graph</strong><span>Demonstration workspace</span></header><main id="preview"></main>
<script>${bundled.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script><!-- Bundled license notices\n${licenses.join('\n\n').replaceAll('-->', '--&gt;')} --></body></html>`
const file = join(tmp, 'graph-preview.html')
await writeFile(file, html)
if (process.env.KG_PREVIEW_HTML) await writeFile(resolve(process.env.KG_PREVIEW_HTML), html)
await mkdir(dest, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--disable-background-networking'] })
try {
  const page = await browser.newPage({ viewport: { width: 1560, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'UTC' })
  await page.clock.setFixedTime(new Date('2026-02-18T10:42:00Z'))
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const load = async (theme = 'dark', params = {}) => {
    const url = pathToFileURL(file)
    url.search = new URLSearchParams({ theme, ...params })
    url.hash = '/kanban-graph'
    await page.goto(url.href)
    await page.locator('.kg-node').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [], 'browser errors while rendering plugin bundle')
  }
  const boxes = () => page.locator('.kg-node').evaluateAll(nodes => nodes.map(n => [parseFloat(getComputedStyle(n).width), parseFloat(getComputedStyle(n).height)]))
  const noOverlap = () => page.locator('.kg-node').evaluateAll(nodes => {
    const rects = nodes.map(n => n.getBoundingClientRect())
    return rects.every((a, i) => rects.slice(i + 1).every(b => a.right <= b.left + .1 || b.right <= a.left + .1 || a.bottom <= b.top + .1 || b.bottom <= a.top + .1))
  })
  const screenshot = (options = {}) => page.screenshot({ animations: 'disabled', ...options })
  const fit = async () => {
    await page.getByRole('button', { name: 'Fit', exact: true }).click()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.mouse.move(3, 5)
  }
  await load()
  const baseline = await boxes()
  if (isBaseline) {
    assert.equal(new Set(baseline.map(b => b[0])).size, 1, 'baseline card widths should be fixed')
    console.log(`Baseline reproduced: ${baseline.length} cards, fixed width ${baseline[0][0]} px`)
    await screenshot({ path: join(dest, 'baseline.png') })
  } else {
    assert(new Set(baseline.map(b => b[0])).size > 1, 'card widths should adapt to their contents')
    await page.setViewportSize({ width: 1560, height: 565 })
    await fit()
    const dark = await screenshot()
    const darkBg = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor)
    await load('light')
    const lightBg = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor)
    assert.notEqual(darkBg, lightBg, 'the two captures must use different themes')
    assert.deepEqual(await boxes(), baseline, 'the themes must share the same graph geometry')
    const light = await screenshot()
    const both = await page.evaluate(async ({ dark, light }) => {
      async function decode(data) { const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode(); return image }
      const [d, l] = await Promise.all([decode(dark), decode(light)])
      const c = document.createElement('canvas'), ctx = c.getContext('2d')
      c.width = d.width; c.height = d.height
      ctx.drawImage(d, 0, 0)
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(c.width * .73, 0); ctx.lineTo(c.width * .47, c.height); ctx.lineTo(0, c.height); ctx.closePath(); ctx.clip()
      ctx.drawImage(l, 0, 0)
      return c.toDataURL('image/png').split(',')[1]
    }, { dark: dark.toString('base64'), light: light.toString('base64') })
    await writeFile(join(dest, 'overview.png'), Buffer.from(both, 'base64'))

    await page.setViewportSize({ width: 1560, height: 595 })
    await load('dark')
    const arrange = page.getByRole('combobox', { name: 'Arrange' })
    await arrange.selectOption('lanes-assignee')
    await fit()
    await page.locator('.kg-world').getByText('Morgan', { exact: true }).first().waitFor()
    assert.equal(await page.locator('.kg-lane').count(), 3)
    assert(await page.locator('.kg-cross-lane').count() > 0, 'dashed handoff edges exist')
    assert(await noOverlap(), 'assignee lanes keep rendered cards apart')
    await screenshot({ path: join(dest, 'lanes.png') })
    await arrange.selectOption('lanes-status')
    await fit()
    assert.equal((await boxes()).length, baseline.length, 'both lane arrangements keep the cards')
    assert(await page.locator('.kg-lane').count() > 3)
    assert(await noOverlap(), 'status lanes keep rendered cards apart')
    await page.getByRole('button', { name: /^Build the import worker,/ }).click()
    await page.locator('.kg-panel').getByText('Build the import worker', { exact: true }).waitFor()
    assert(await page.locator('.kg-edge.hl').count() > 0, 'selection highlights a dependency path')
    await page.keyboard.press('Escape')
    await page.locator('.kg-panel').waitFor({ state: 'hidden' })

    await page.setViewportSize({ width: 1340, height: 540 })
    await load('light')
    await page.getByRole('button', { name: 'Card view', exact: true }).click()
    await page.getByRole('button', { name: 'Condensed', exact: true }).click()
    const condensed = await boxes()
    assert.deepEqual([...new Set(condensed.map(b => b[1]))].length, 1, 'condensed cards have one line')
    assert(Math.max(...condensed.map(b => b[1])) < Math.max(...baseline.map(b => b[1])), 'condensed cards reduce height')
    const switches = page.getByRole('region', { name: 'Card view settings' }).getByRole('switch')
    assert(await switches.count() >= 4, 'settings expose configurable indicators')
    const priority = page.getByRole('switch', { name: 'Show priority indicator' })
    const running = page.getByRole('button', { name: /^Build the import worker, running, Priority 9/ })
    assert.equal(await running.locator('[data-indicator=priority]').count(), 1)
    assert.equal(await running.locator('[data-indicator=stale]').getAttribute('title'), 'No heartbeat for 7 min')
    await priority.click()
    assert.equal(await page.locator('.kg-node [data-indicator=priority]').count(), 0)
    assert.equal(await running.locator('.kg-status-icon').count(), 1)
    await priority.click()
    assert.equal(await running.locator('[data-indicator=priority]').count(), 1)
    await screenshot({ path: join(dest, 'card-view.png') })
    await page.setViewportSize({ width: 700, height: 690 })
    await page.getByRole('button', { name: 'Card view', exact: true }).click()
    const stage = await page.locator('.kg-stage').boundingBox()
    assert(stage && stage.width <= 700 && stage.height > 400, 'split-width graph remains usable')
    await fit()
    await running.click()
    const inspector = page.locator('.kg-panel')
    const selectedVisible = () => page.waitForFunction(() => {
      const panel = document.querySelector('.kg-panel')?.getBoundingClientRect()
      const card = document.querySelector('.kg-node.sel')?.getBoundingClientRect()
      const world = document.querySelector('.kg-stage')?.getBoundingClientRect()
      return panel && card && world && card.right <= panel.left && card.left >= world.left
    }, null, { timeout: 3000 })
    await selectedVisible()
    await page.setViewportSize({ width: 520, height: 690 })
    await selectedVisible()
    await inspector.getByRole('button', { name: 'Event schema, done', exact: true }).press('Enter')
    await inspector.getByRole('heading', { name: 'Event schema', exact: true }).waitFor()
    await selectedVisible()
    await page.keyboard.press('Escape')
    assert.equal(await inspector.count(), 0, 'Escape still works after following a dependency')
    assert.equal(await page.locator('.kg-node:focus').getAttribute('data-id'), 't_schema')
    await page.keyboard.press('Space')
    await inspector.waitFor()
    await page.keyboard.press('/')
    await page.keyboard.type('schema')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.kg-bar input').inputValue(), '')
    assert.equal(await inspector.count(), 1, 'first Escape only clears the search')
    await page.keyboard.press('Escape')
    assert.equal(await inspector.count(), 0, 'second Escape closes the inspector')
    assert.deepEqual(errors, [], 'no browser errors during graph interactions')
    console.log(`Captured overview.png, lanes.png and card-view.png in ${dest}; verified adaptive sizes, both lanes, lineage and split-width controls.`)
  }
} finally {
  await browser.close()
  if (dest !== tmp) await rm(tmp, { recursive: true, force: true })
}
