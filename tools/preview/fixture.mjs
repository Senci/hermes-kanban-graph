// Entirely synthetic release work. No copied task, session, user, or machine data.
const B = 'atlas'
const STATUSES = ['triage', 'todo', 'scheduled', 'ready', 'running', 'blocked', 'review', 'done', 'archived']
const rows = [
  ['spec', 'Agree on scope', 'done', 'Riley'],
  ['schema', 'Event schema', 'done', 'Morgan'],
  ['mock', 'Draft the empty state', 'review', 'River'],
  ['worker', 'Build the import worker', 'running', 'Morgan', 9],
  ['ui', 'Batch controls', 'ready', 'River'],
  ['guide', 'Write the migration guide', 'ready', 'Riley'],
  ['limit', 'Retry policy', 'blocked', 'Morgan', 6],
  ['audit', 'Check the review flow', 'todo', 'Riley'],
  ['mobile', 'Test narrow layouts', 'review', 'River'],
  ['rollout', 'Plan rollout', 'scheduled', 'Riley'],
  ['ship', 'Release Atlas', 'todo', 'Riley', 4],
  ['note', 'Release notes', 'ready', 'River']
]
const key = s => `${B}/t_${s}`
const edges = [['spec','schema'],['spec','mock'],['schema','worker'],['mock','ui'],['spec','guide'],['worker','limit'],['worker','audit'],['ui','audit'],['ui','mobile'],['limit','rollout'],['audit','rollout'],['mobile','ship'],['rollout','ship'],['guide','note'],['note','ship']]

export function fixture(path, now) {
  const url = new URL(path, 'https://preview.invalid')
  const focus = url.searchParams.get('focus')?.split(',') ?? []
  const hidden = [...(url.searchParams.get('hide')?.split(',') ?? []), 'archived']
  const tasks = rows.map(([slug, t, s, a, p = 0], n) => {
    const running = s === 'running'
    const f = slug === 'limit' ? 2 : 0
    return {
      k: key(slug), b: B, id: `t_${slug}`, t, s, a, p,
      m: s === 'done' ? '' : 'claude-sonnet', e: '', f, c: now - 8400 + n * 180,
      st: running ? now - 1038 : null, d: null, mx: 3600,
      bk: f ? 'Waiting for quota fixtures' : '', body: '', res: '', err: '',
      hb: running ? now - 423 : null, hx: null,
      runs: running ? [{ id: 8, pr: 'atlas-worker', s, a: now - 1038, hb: now - 423 }] : [],
      live: running ? { sid: 'atlas-demo-session', calls: 13, api: 8, msgs: 9, out: 2640, cr: 160000, last: now - 84, desc: 'Ran the import fixtures', say: 'Validation passes for the small workspace. Load tests are next.', acts: [[now - 84, 'terminal', 'Run the import suite'], [now - 96, 'read_file', 'Inspect the worker log']] } : null
    }
  })
  let kept = tasks.filter(t => !hidden.includes(t.s))
  if (focus.length) {
    const ids = new Set(kept.filter(t => focus.includes(t.s)).map(t => t.id.slice(2)))
    const expand = (pos, other) => {
      const reached = new Set(ids)
      for (let changed = true; changed;) {
        changed = false
        for (const edge of edges) if (reached.has(edge[pos]) && !reached.has(edge[other])) { reached.add(edge[other]); changed = true }
      }
      return reached
    }
    const lineage = new Set([...expand(0, 1), ...expand(1, 0)])
    kept = kept.filter(t => lineage.has(t.id.slice(2)))
  }
  const ks = new Set(kept.map(t => t.k))
  const links = edges.map(e => e.map(key)).filter(e => e.every(k => ks.has(k)))
  const counts = Object.fromEntries(STATUSES.map(s => [s, tasks.filter(t => t.s === s).length]))
  const board = { slug: B, name: 'Atlas release', n: tasks.length, counts, cursor: 9 }
  if (url.pathname === '/boards') return { boards: [board] }
  if (url.pathname !== '/graph') throw new Error(`Unknown fixture path: ${url.pathname}`)
  return { tasks: kept, boards: [board], links, generated: now, statuses: STATUSES, hidden, focus }
}
