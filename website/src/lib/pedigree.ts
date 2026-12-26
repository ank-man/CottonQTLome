/** The published cotton pedigree.
 *
 *  The page reads one compact file (pedigree_graph.json, ~150 kB over the wire) rather than the
 *  CSVs, which are the download: every name once, parents as indices into that list, and only the
 *  fields the viewer shows. Founder composition, coefficients of parentage, ancestor lists and the
 *  shortest path between two lines are all computed here from those indices.
 */
import { dataUrl } from './dataUrl'

export type Graph = {
  names: string[]
  p1: number[]
  p2: number[]
  gen: number[]
  desc: number[]
  group: number[]
  groups: string[]
  year: Record<string, string>
  species: Record<string, string>
  source: Record<string, string>
  conflict: Record<string, string>
  alias: Record<string, number>
}

export type PedSummary = {
  n_lines: number
  n_edges: number
  n_released: number
  n_breeding_lines: number
  n_reported_both: number
  n_selections: number
  n_unresolved: number
  max_generations: number
  mean_generations: number
  n_with_year: number
  species: [string, number][]
  n_conflicting_rows: number
  n_cycles_dropped: number
  n_aliases: number
  countries?: Record<string, number>
  n_from_cottongen?: number
  decades: [string, number][]
  river_founders: string[]
  top_founders: { founder: string; summed: number; lines: number; mean: number }[]
  source: string
}

export type Ped = {
  g: Graph
  summary: PedSummary
  byKey: Map<string, number>
  kids: Map<number, number[]>
}

/** Same identity rule as the build script: case, punctuation and a selection tag ignored. */
export function pedKey(name: string): string {
  let s = (name || '').trim().toLowerCase()
  for (;;) {
    const next = s.replace(/\((?:\d+|\?+)\)\s*$/, '').trim()
    if (next === s) break
    s = next
  }
  return s.replace(/[^a-z0-9]/g, '')
}

let cache: Promise<Ped> | null = null

export function pedigree(): Promise<Ped> {
  if (cache) return cache
  cache = (async () => {
    const [g, summary] = await Promise.all([
      fetch(dataUrl('pedigree_graph.json')).then((r) => r.json() as Promise<Graph>),
      fetch(dataUrl('pedigree_summary.json')).then((r) => r.json() as Promise<PedSummary>),
    ])
    const byKey = new Map<string, number>()
    g.names.forEach((n, i) => byKey.set(pedKey(n), i))
    for (const [sp, i] of Object.entries(g.alias || {})) {
      const k = pedKey(sp)
      if (!byKey.has(k)) byKey.set(k, i)
    }
    const kids = new Map<number, number[]>()
    const add = (p: number, c: number) => {
      if (p < 0) return
      const a = kids.get(p)
      if (a) a.push(c)
      else kids.set(p, [c])
    }
    for (let i = 0; i < g.names.length; i++) {
      add(g.p1[i], i)
      add(g.p2[i], i)
    }
    return { g, summary, byKey, kids }
  })()
  return cache
}

/* ---------------------------------------------------------------- lookups */
export const nameOf = (p: Ped, i: number) => p.g.names[i] ?? ''
export const indexOf = (p: Ped, name: string) => p.byKey.get(pedKey(name)) ?? -1

export function parentsOf(p: Ped, i: number): number[] {
  if (i < 0) return []
  return [p.g.p1[i], p.g.p2[i]].filter((x) => x >= 0)
}

export const childrenOf = (p: Ped, i: number) => p.kids.get(i) || []

export type LineFacts = {
  i: number
  name: string
  parents: number[]
  group: string
  year: string
  species: string
  generations: number
  descendants: number
  children: number
  source: string
  conflict: string
}

export function facts(p: Ped, i: number): LineFacts | null {
  if (i < 0 || i >= p.g.names.length) return null
  return {
    i,
    name: p.g.names[i],
    parents: parentsOf(p, i),
    group: p.g.groups[p.g.group[i]] || '',
    year: p.g.year[String(i)] || '',
    species: p.g.species?.[String(i)] || '',
    generations: p.g.gen[i] ?? 0,
    descendants: p.g.desc[i] ?? 0,
    children: childrenOf(p, i).length,
    source: p.g.source[String(i)] || 'reported',
    conflict: p.g.conflict[String(i)] || '',
  }
}

export function spellingsOf(p: Ped, i: number): string[] {
  const out: string[] = []
  for (const [sp, j] of Object.entries(p.g.alias || {})) if (j === i) out.push(sp)
  return out.sort()
}

/** Name matches for the search box: prefixes first, then anything containing the text. */
export function search(p: Ped, q: string, limit = 12): number[] {
  const needle = q.trim().toLowerCase()
  if (needle.length < 2) return []
  const starts: number[] = []
  const has: number[] = []
  for (let i = 0; i < p.g.names.length; i++) {
    const n = p.g.names[i].toLowerCase()
    if (n.startsWith(needle)) starts.push(i)
    else if (n.includes(needle)) has.push(i)
    if (starts.length >= limit) break
  }
  return [...starts, ...has].slice(0, limit)
}

/* ---------------------------------------------------------------- ancestry */
const mixCache = new Map<number, Map<number, number>>()

/** Founder composition by the halving rule: the share of a line's genome from each ancestor with
 *  no recorded parent. Repeated ancestors add up, which is what inbreeding means here. */
export function founderMix(p: Ped, i: number, depth = 0, open = new Set<number>()): Map<number, number> {
  if (i < 0) return new Map()
  const hit = mixCache.get(i)
  if (hit) return hit
  if (open.has(i) || depth > 60) return new Map([[i, 1]])
  const ps = parentsOf(p, i)
  let out: Map<number, number>
  if (!ps.length) {
    out = new Map([[i, 1]])
  } else {
    open.add(i)
    out = new Map()
    const share = 1 / ps.length
    for (const q of ps) {
      for (const [f, v] of founderMix(p, q, depth + 1, open)) out.set(f, (out.get(f) || 0) + v * share)
    }
    open.delete(i)
  }
  if (depth < 40) mixCache.set(i, out)
  return out
}

/** Malécot's coefficient of parentage, treating the founders as unrelated. */
export function coefficientOfParentage(p: Ped, a: number, b: number) {
  const ma = founderMix(p, a)
  const mb = founderMix(p, b)
  let cop = 0
  const shared: [number, number][] = []
  for (const [f, va] of ma) {
    const vb = mb.get(f)
    if (!vb) continue
    cop += va * vb
    shared.push([f, Math.min(va, vb)])
  }
  shared.sort((x, y) => y[1] - x[1])
  return { cop, shared: shared.slice(0, 12) }
}

export type AncNode = { i: number; name: string; share: number; gen: number; kids: AncNode[] }

export function ancestorTree(p: Ped, i: number, maxGen = 5): AncNode {
  const build = (j: number, share: number, gen: number, seen: Set<number>): AncNode => {
    const node: AncNode = { i: j, name: nameOf(p, j), share, gen, kids: [] }
    if (gen >= maxGen || seen.has(j)) return node
    const next = new Set(seen).add(j)
    const ps = parentsOf(p, j)
    for (const q of ps) node.kids.push(build(q, share / ps.length, gen + 1, next))
    return node
  }
  return build(i, 1, 0, new Set())
}

/** Every distinct ancestor with the share of genome it accounts for. */
export function ancestorTotals(p: Ped, i: number, maxGen = 14): Map<number, number> {
  const totals = new Map<number, number>()
  const walk = (j: number, share: number, gen: number, seen: Set<number>) => {
    if (gen > maxGen || seen.has(j)) return
    if (gen > 0) totals.set(j, (totals.get(j) || 0) + share)
    const ps = parentsOf(p, j)
    const next = new Set(seen).add(j)
    for (const q of ps) walk(q, share / ps.length, gen + 1, next)
  }
  walk(i, 1, 0, new Set())
  return totals
}

/* ---------------------------------------------------------------- the network around a line */
export type NetNode = { i: number; level: number; x: number; y: number; onPath?: boolean }
export type NetEdge = { from: number; to: number; onPath?: boolean }
export type Net = { nodes: NetNode[]; edges: NetEdge[]; truncated: boolean; width: number; height: number }

/** The subgraph around one line: `up` generations of ancestors, `down` of descendants, laid out in
 *  rows by generation. Rows are capped so a line with thousands of descendants stays readable. */
export function network(p: Ped, centre: number, up = 3, down = 2, perRow = 12): Net {
  const level = new Map<number, number>()
  const edges: NetEdge[] = []
  const seenEdge = new Set<string>()
  let truncated = false

  const addEdge = (child: number, parent: number) => {
    const k = `${child}>${parent}`
    if (seenEdge.has(k)) return
    seenEdge.add(k)
    edges.push({ from: child, to: parent })
  }

  level.set(centre, 0)
  let frontier = [centre]
  for (let d = 1; d <= up; d++) {
    const next: number[] = []
    for (const n of frontier) {
      for (const q of parentsOf(p, n)) {
        addEdge(n, q)
        if (!level.has(q)) {
          level.set(q, -d)
          next.push(q)
        }
      }
    }
    if (next.length > perRow) truncated = true
    frontier = next.slice(0, perRow)
  }

  frontier = [centre]
  for (let d = 1; d <= down; d++) {
    const next: number[] = []
    for (const n of frontier) {
      const kids = childrenOf(p, n)
      if (kids.length > perRow) truncated = true
      for (const c of kids.slice(0, perRow)) {
        addEdge(c, n)
        if (!level.has(c)) {
          level.set(c, d)
          next.push(c)
        }
      }
    }
    frontier = next.slice(0, perRow)
  }

  // lay out: one row per generation, ordered so that related nodes sit near each other
  const rows = new Map<number, number[]>()
  for (const [i, l] of level) {
    const r = rows.get(l)
    if (r) r.push(i)
    else rows.set(l, [i])
  }
  const levels = [...rows.keys()].sort((a, b) => a - b)
  const widest = Math.max(...levels.map((l) => rows.get(l)!.length), 1)
  void widest
  // One fixed drawing width, so the whole network fits the card and nothing needs scrolling:
  // rows are spread across it and the labels stay legible because the card scales the viewBox.
  const width = 960
  const rowH = Math.max(86, Math.min(120, 520 / Math.max(1, levels.length - 1)))
  const height = (levels.length - 1) * rowH + 104

  const nodes: NetNode[] = []
  levels.forEach((l, li) => {
    const row = rows.get(l)!
    row.sort((a, b) => p.g.names[a].localeCompare(p.g.names[b]))
    const step = width / (row.length + 1)
    row.forEach((i, ri) => {
      nodes.push({ i, level: l, x: step * (ri + 1), y: 54 + li * rowH })
    })
  })
  return { nodes, edges, truncated, width, height }
}

/** Shortest path between two lines through parent links, in either direction (PedigreeNet does
 *  the same for maize). Returns the line indices in order, or an empty array if they are not
 *  connected in the recorded pedigree. */
export function shortestPath(p: Ped, a: number, b: number, limit = 400_000): number[] {
  if (a < 0 || b < 0) return []
  if (a === b) return [a]
  const prev = new Map<number, number>([[a, -1]])
  const q: number[] = [a]
  let seen = 0
  while (q.length && seen < limit) {
    const n = q.shift() as number
    seen++
    const neighbours = [...parentsOf(p, n), ...childrenOf(p, n)]
    for (const m of neighbours) {
      if (prev.has(m)) continue
      prev.set(m, n)
      if (m === b) {
        const out = [b]
        let cur = n
        while (cur !== -1) {
          out.push(cur)
          cur = prev.get(cur) ?? -1
        }
        return out.reverse()
      }
      q.push(m)
    }
  }
  return []
}
