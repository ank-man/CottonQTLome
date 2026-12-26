import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Image as ImageIcon, Info, Route, Search, Share2, Sun, X } from 'lucide-react'
import PageHero from '../components/PageHero'
import { downloadCSV } from '../lib/csv'
import { downloadRaster, downloadSVG } from '../lib/exportSvg'
import { dataUrl } from '../lib/dataUrl'
import {
  AncNode, Net, Ped, ancestorTotals, ancestorTree, childrenOf, coefficientOfParentage, facts,
  founderMix, indexOf, nameOf, network, pedigree, search, shortestPath, spellingsOf,
} from '../lib/pedigree'

const fmt = (n: number) => n.toLocaleString()
const pc = (v: number) => `${(v * 100).toFixed(v < 0.01 ? 2 : v < 0.1 ? 1 : 0)}%`

const POD = '#166534'
const LEAF = '#2f855a'
const SAGE = '#86b89a'
const GOLD = '#b98b2e'
const CLAY = '#9c4221'
const PLUM = '#64527a'
const SLATE = '#4b5765'
const RING = [POD, GOLD, LEAF, PLUM, SAGE, CLAY, SLATE, '#6b8ea8']

const CLASS_COLOUR: Record<string, string> = {
  'Released cultivar': LEAF, 'Breeding line': PLUM, 'No parents recorded': GOLD, '': SLATE,
}

/** A cross is a step in the breeding, not a released cultivar; the compilation names it by its parents. */
const CLASS_LABEL: Record<string, string> = {
  'Released cultivar': 'Released cultivar', 'Breeding line': 'Earlier breeding line',
  'No parents recorded': 'No parents recorded',
}
const className_ = (g: string) => CLASS_LABEL[g] ?? (g || 'line')

/* ------------------------------------------------------------------ search box */
function LineSearch({ ped, value, onPick, label, placeholder }: {
  ped: Ped; value: string; label: string; placeholder: string
  onPick: (name: string) => void
}) {
  const [q, setQ] = useState(value)
  const [open, setOpen] = useState(false)
  useEffect(() => setQ(value), [value])
  const hits = useMemo(() => search(ped, q), [q, ped])

  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-wheat-600">{label}</label>
      <div className="flex items-center gap-2 rounded-lg border border-wheat-200 bg-white px-3 py-2 dark:border-ink-700 dark:bg-ink-800">
        <Search className="h-4 w-4 flex-shrink-0 text-wheat-400" />
        <input
          value={q} placeholder={placeholder} aria-label={label}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Enter' && hits[0] !== undefined) { onPick(nameOf(ped, hits[0])); setOpen(false) } }}
          className="w-full bg-transparent text-sm outline-none" />
        {q && <button aria-label="Clear" onClick={() => { setQ(''); onPick('') }}><X className="h-3.5 w-3.5 text-wheat-400" /></button>}
      </div>
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-wheat-200 bg-white shadow-lg dark:border-ink-700 dark:bg-ink-800">
          {hits.map((i) => {
            const f = facts(ped, i)!
            return (
              <li key={i}>
                <button className="flex w-full items-baseline justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-wheat-100 dark:hover:bg-ink-700"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setQ(f.name); onPick(f.name); setOpen(false) }}>
                  <span className="truncate">{f.name}</span>
                  <span className="flex-shrink-0 text-xs text-wheat-500">
                    {className_(f.group)}{f.year ? ` · ${f.year}` : ''}
                    {f.descendants ? ` · ${fmt(f.descendants)} descendants` : ''}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Save the drawing itself: SVG to edit, PNG or JPEG to paste into a slide. */
function SaveFigure({ svgRef, name }: { svgRef: React.RefObject<SVGSVGElement | null>; name: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-wheat-500">
      <ImageIcon className="h-3.5 w-3.5" />save
      {([['SVG', () => downloadSVG(svgRef.current, `${name}.svg`)],
         ['PNG', () => downloadRaster(svgRef.current, `${name}.png`, 'image/png')],
         ['JPEG', () => downloadRaster(svgRef.current, `${name}.jpg`, 'image/jpeg')]] as const).map(([lab, fn]) => (
        <button key={lab} onClick={fn}
                className="rounded border border-wheat-200 px-1.5 py-0.5 hover:bg-wheat-100">{lab}</button>
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ the network */
function NetworkView({ ped, centre, up, down, path, onPick }: {
  ped: Ped; centre: number; up: number; down: number; path: number[]
  onPick: (n: string) => void
}) {
  const [hover, setHover] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const net: Net = useMemo(() => network(ped, centre, up, down), [ped, centre, up, down])
  const onPath = useMemo(() => new Set(path), [path])
  const pos = useMemo(() => new Map(net.nodes.map((n) => [n.i, n])), [net])
  const levels = useMemo(() => [...new Set(net.nodes.map((n) => n.level))].sort((a, b) => a - b), [net])

  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const my = (a.y + b.y) / 2
    return `M${a.x},${a.y}C${a.x},${my} ${b.x},${my} ${b.x},${b.y}`
  }
  const hoverFacts = hover !== null ? facts(ped, hover) : null

  return (
    <div>
      <div className="rounded-lg border border-wheat-200 bg-[#FBFAF7] dark:border-ink-700 dark:bg-ink-900">
        <svg ref={svgRef} viewBox={`0 0 ${net.width} ${net.height}`} preserveAspectRatio="xMidYMid meet"
             className="w-full" style={{ aspectRatio: `${net.width} / ${net.height}` }}
             role="img" aria-label={`Pedigree network around ${nameOf(ped, centre)}`}>
          {levels.map((l) => {
            const y = net.nodes.find((n) => n.level === l)!.y
            return (
              <g key={l}>
                <line x1={0} x2={net.width} y1={y} y2={y} stroke="#EDF0F3" />
                <text x={8} y={y - 26} fontSize="11.5" fill="#9aa7b4">
                  {l === 0 ? 'this line' : l < 0 ? `${-l} generation${l < -1 ? 's' : ''} back` : `${l} forward`}
                </text>
              </g>
            )
          })}
          {net.edges.map((e, i) => {
            const a = pos.get(e.from)
            const b = pos.get(e.to)
            if (!a || !b) return null
            const lit = onPath.has(e.from) && onPath.has(e.to)
            const near = hover !== null && (e.from === hover || e.to === hover)
            return (
              <path key={i} d={curve(a, b)} fill="none"
                    stroke={lit ? CLAY : near ? LEAF : '#CBD5DC'} strokeWidth={lit ? 2.4 : near ? 1.8 : 1.1} />
            )
          })}
          {net.nodes.map((n, idx) => {
            const f = facts(ped, n.i)!
            const r = n.i === centre ? 14 : 6.5 + Math.min(7, Math.log10(1 + f.descendants) * 2.6)
            const lit = onPath.has(n.i)
            return (
              <g key={n.i} className="cursor-pointer" onMouseEnter={() => setHover(n.i)}
                 onMouseLeave={() => setHover(null)} onClick={() => onPick(f.name)}>
                <circle cx={n.x} cy={n.y} r={r + (lit ? 3 : 0)} fill={CLASS_COLOUR[f.group] ?? SLATE}
                        stroke={n.i === centre ? '#141a21' : lit ? CLAY : '#fff'}
                        strokeWidth={n.i === centre ? 2.4 : lit ? 2 : 1.2} />
                <text x={n.x} y={n.y + r + (n.i === centre ? 16 : 14 + (idx % 2) * 15)} textAnchor="middle"
                      fontSize="12.5" fill={n.i === centre ? '#141a21' : '#36414d'}
                      fontWeight={n.i === centre ? 600 : 400}>
                  {f.name.length > 14 ? `${f.name.slice(0, 13)}…` : f.name}
                </text>
                <title>{`${f.name}${f.year ? ` (${f.year})` : ''} · ${className_(f.group)} · ${fmt(f.descendants)} descendants`}</title>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-wheat-600">
        {Object.entries(CLASS_COLOUR).filter(([k]) => k).map(([k, c]) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{className_(k)}
          </span>
        ))}
        <span>dot size: descendants</span>
        {net.truncated && <span className="text-wheat-500">· crowded rows were capped to stay readable</span>}
        <SaveFigure svgRef={svgRef} name={`${nameOf(ped, centre).replace(/[^\w.-]+/g, '_')}_pedigree_network`} />
        <span className="ml-auto">
          {hoverFacts
            ? `${hoverFacts.name}${hoverFacts.year ? ` · ${hoverFacts.year}` : ''} · ${fmt(hoverFacts.descendants)} descendants`
            : 'click a line to centre the network on it'}
        </span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the rings */
function Sunburst({ ped, centre, gens, onPick, onNetwork }: {
  ped: Ped; centre: number; gens: number; onPick: (n: string) => void; onNetwork: () => void
}) {
  const [hover, setHover] = useState<AncNode | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const tree = useMemo(() => ancestorTree(ped, centre, gens), [ped, centre, gens])
  const size = 560
  const cx = size / 2
  const cy = size / 2
  const r0 = 48
  const rw = (size / 2 - r0 - 12) / Math.max(1, gens)

  type Arc = { node: AncNode; a0: number; a1: number; r0: number; r1: number; hue: string }
  const arcs: Arc[] = []
  const walk = (n: AncNode, a0: number, a1: number, hue: string) => {
    if (n.gen > 0) arcs.push({ node: n, a0, a1, r0: r0 + (n.gen - 1) * rw, r1: r0 + n.gen * rw, hue })
    if (!n.kids.length) return
    const span = (a1 - a0) / n.kids.length
    n.kids.forEach((k, i) => walk(k, a0 + i * span, a0 + (i + 1) * span, n.gen === 0 ? RING[i % RING.length] : hue))
  }
  walk(tree, -Math.PI / 2, Math.PI * 1.5, SAGE)

  const pt = (ang: number, r: number) => `${cx + r * Math.cos(ang)},${cy + r * Math.sin(ang)}`
  const path = (a: Arc) => {
    const big = a.a1 - a.a0 > Math.PI ? 1 : 0
    return `M${pt(a.a0, a.r0)}A${a.r0},${a.r0} 0 ${big} 1 ${pt(a.a1, a.r0)}` +
      `L${pt(a.a1, a.r1)}A${a.r1},${a.r1} 0 ${big} 0 ${pt(a.a0, a.r1)}Z`
  }
  // further back means paler, so the rings read as generations rather than one block of colour
  const fade = (gen: number) => Math.max(0.3, 0.95 - 0.11 * (gen - 1))

  const label = (a: Arc, i: number) => {
    const sweep = a.a1 - a.a0
    const r = (a.r0 + a.r1) / 2
    if (sweep * r < 46) return null
    const mid = (a.a0 + a.a1) / 2
    const flip = mid > Math.PI / 2 && mid < Math.PI * 1.5
    const id = `pedarc${i}`
    const big = sweep > Math.PI ? 1 : 0
    const d = flip
      ? `M${pt(a.a1, r)}A${r},${r} 0 ${big} 0 ${pt(a.a0, r)}`
      : `M${pt(a.a0, r)}A${r},${r} 0 ${big} 1 ${pt(a.a1, r)}`
    const text = a.node.name.length > 17 ? `${a.node.name.slice(0, 16)}…` : a.node.name
    return (
      <g key={id} pointerEvents="none">
        <path id={id} d={d} fill="none" />
        <text fontSize={Math.min(11, Math.max(8, rw * 0.28))} fill="#fff" fontWeight={500}>
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{text}</textPath>
        </text>
      </g>
    )
  }

  const f = facts(ped, centre)
  if (!arcs.length) {
    const kids = childrenOf(ped, centre).length
    return (
      <div className="rounded-lg border border-dashed border-wheat-300 bg-wheat-50 p-6 text-center">
        <p className="text-sm text-wheat-800">
          No ancestry is recorded for <strong>{f?.name}</strong>: it is one of the lines the pedigree starts
          from, so the rings, which only show ancestors, have nothing to draw.
        </p>
        <p className="mt-1 text-sm text-wheat-600">
          {kids > 0
            ? `What it does have is descendants — ${fmt(ped.g.desc[centre])} of them, ${kids} in the first generation.`
            : 'It has no recorded descendants in this pedigree either.'}
        </p>
        {kids > 0 && (
          <button className="btn mt-3 text-sm" onClick={onNetwork}>
            <Share2 className="mr-1 inline h-3.5 w-3.5" />Show them on the network
          </button>
        )}
      </div>
    )
  }
  return (
    <div>
      <svg ref={svgRef} viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-xl" role="img"
           aria-label={`Ancestors of ${nameOf(ped, centre)} to ${gens} generations`}>
        {Array.from({ length: gens }, (_, g) => (
          <circle key={g} cx={cx} cy={cy} r={r0 + (g + 1) * rw} fill="none" stroke="#EDF0F3" />
        ))}
        {arcs.map((a, i) => (
          <path key={i} d={path(a)} fill={a.hue} fillOpacity={fade(a.node.gen)} stroke="#fff" strokeWidth={1.4}
                className="cursor-pointer transition-opacity hover:opacity-75"
                onMouseEnter={() => setHover(a.node)} onMouseLeave={() => setHover(null)}
                onClick={() => onPick(a.node.name)}>
            <title>{`${a.node.name} · ${a.node.gen} generation${a.node.gen > 1 ? 's' : ''} back · ${pc(a.node.share)} of the genome`}</title>
          </path>
        ))}
        {arcs.map(label)}
        <circle cx={cx} cy={cy} r={r0 - 5} fill="#fff" stroke="#e4e9ee" />
        <text x={cx} y={cy - 1} textAnchor="middle" fontSize="13" fontWeight="600" fill="#141a21">
          {(f?.name ?? '').length > 14 ? `${f!.name.slice(0, 13)}…` : f?.name}
        </text>
        <text x={cx} y={cy + 15} textAnchor="middle" fontSize="9.5" fill="#6b7886">{f?.year || f?.group || 'line'}</text>
      </svg>
      <div className="mt-1 flex justify-end">
        <SaveFigure svgRef={svgRef} name={`${nameOf(ped, centre).replace(/[^\w.-]+/g, '_')}_ancestry_rings`} />
      </div>
      <p className="mt-1 min-h-[2.25rem] text-sm">
        {hover ? (
          <span>
            <strong className="font-semibold">{hover.name}</strong> · {hover.gen} generation
            {hover.gen > 1 ? 's' : ''} back · contributes <strong>{pc(hover.share)}</strong> of the genome
          </span>
        ) : (
          <span className="text-wheat-500">
            Each ring is a generation back, and an arc's width is the share of genome that ancestor contributes,
            halving at every step. The same name in two rings is inbreeding. Click an arc to re-centre.
          </span>
        )}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ facts panel */
function Facts({ ped, i, onPick }: { ped: Ped; i: number; onPick: (n: string) => void }) {
  const f = facts(ped, i)
  const mix = useMemo(() => [...founderMix(ped, i)].sort((a, b) => b[1] - a[1]), [ped, i])
  const anc = useMemo(() => [...ancestorTotals(ped, i)].sort((a, b) => b[1] - a[1]), [ped, i])
  const kids = useMemo(() => childrenOf(ped, i), [ped, i])
  const spell = useMemo(() => spellingsOf(ped, i), [ped, i])
  if (!f) return null

  const role = (_q: number) => 'parent'

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-semibold text-wheat-900">{f.name}</h3>
          <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-white"
                style={{ background: CLASS_COLOUR[f.group] ?? SLATE }}>{className_(f.group)}</span>
        </div>
        <dl className="mt-2 space-y-1 text-sm">
          <Row k="Parents">
            {f.parents.length
              ? f.parents.map((q, n) => (
                <span key={q}>{n > 0 && ' × '}
                  <button className="underline" title={role(q)} onClick={() => onPick(nameOf(ped, q))}>
                    {nameOf(ped, q)}
                  </button>
                </span>))
              : <span className="text-wheat-500">no ancestry on record</span>}
          </Row>
          <Row k="How we know">{f.source}</Row>
          {f.conflict && <Row k="Also reported as">{f.conflict}</Row>}
          {f.year && <Row k="Released">{f.year}{f.species ? ` · ${f.species}` : ''}</Row>}
          {!f.year && f.species && <Row k="Species">{f.species}</Row>}
          <Row k="Generations deep">{f.generations}</Row>
          <Row k="Descendants">{fmt(f.descendants)} in all ({f.children} direct)</Row>
          {spell.length > 0 && <Row k="Also written">{spell.join(', ')}</Row>}
        </dl>
        {kids.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-wheat-700">
              {kids.length} line{kids.length > 1 ? 's' : ''} bred directly from it
            </summary>
            <div className="mt-2 flex flex-wrap gap-1">
              {kids.slice(0, 60).map((k) => (
                <button key={k} onClick={() => onPick(nameOf(ped, k))}
                        className="rounded-full border border-wheat-200 px-2 py-0.5 text-xs hover:bg-wheat-100">
                  {nameOf(ped, k)}
                </button>
              ))}
              {kids.length > 60 && <span className="text-xs text-wheat-500">and {kids.length - 60} more</span>}
            </div>
          </details>
        )}
      </div>

      <div className="card">
        <h3 className="font-semibold text-wheat-900">Founder composition</h3>
        <p className="mt-1 text-xs text-wheat-500">
          Share of the genome traced to each ancestor with no recorded parent.
        </p>
        <div className="mt-2 flex h-5 w-full overflow-hidden rounded-full">
          {mix.slice(0, 8).map(([fi, v], n) => (
            <div key={fi} style={{ width: `${v * 100}%`, background: RING[n % RING.length] }}
                 title={`${nameOf(ped, fi)}: ${pc(v)}`} />
          ))}
        </div>
        <ul className="mt-2 space-y-1">
          {mix.slice(0, 8).map(([fi, v], n) => (
            <li key={fi} className="flex items-center gap-2 text-sm">
              <span className="h-2.5 w-2.5 flex-shrink-0 rounded-sm" style={{ background: RING[n % RING.length] }} />
              <button className="truncate underline" onClick={() => onPick(nameOf(ped, fi))}>{nameOf(ped, fi)}</button>
              <span className="ml-auto tabular-nums text-wheat-600">{pc(v)}</span>
            </li>
          ))}
        </ul>
        {mix.length > 8 && <p className="mt-1 text-xs text-wheat-500">and {mix.length - 8} more founders</p>}
        <button className="btn mt-3 text-xs"
                onClick={() => downloadCSV(`${f.name}_ancestry.csv`,
                  anc.map(([a, v]) => ({ line: f.name, ancestor: nameOf(ped, a), share_of_genome: v.toFixed(5) })))}>
          <Download className="mr-1 inline h-3 w-3" />All {anc.length} ancestors as CSV
        </button>
      </div>
    </div>
  )
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-32 flex-shrink-0 text-wheat-500">{k}</dt>
      <dd className="min-w-0 text-wheat-900">{children}</dd>
    </div>
  )
}

/* ------------------------------------------------------------------ relatedness and path */
function Relate({ ped, a, b, path, onPick }: {
  ped: Ped; a: number; b: number; path: number[]; onPick: (slot: 'a' | 'b', n: string) => void
}) {
  const res = useMemo(() => (a >= 0 && b >= 0 ? coefficientOfParentage(ped, a, b) : null), [ped, a, b])
  return (
    <div className="card">
      <h3 className="flex items-center gap-2 font-semibold text-wheat-900">
        <Route className="h-4 w-4 text-wheat-500" />Compare two lines
      </h3>
      <p className="mt-1 text-sm text-wheat-600">
        The coefficient of parentage is the chance that a gene drawn from each line at one locus came from the
        same ancestor: full sibs are about 0.25, unrelated lines 0. The shortest chain of crosses between the
        two is drawn on the network above.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <LineSearch ped={ped} value={a >= 0 ? nameOf(ped, a) : ''} label="This line" placeholder="Deltapine 565"
                    onPick={(n) => onPick('a', n)} />
        <LineSearch ped={ped} value={b >= 0 ? nameOf(ped, b) : ''} label="Compared with" placeholder="Acala 1517-04"
                    onPick={(n) => onPick('b', n)} />
      </div>
      {res && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-semibold tabular-nums" style={{ color: POD }}>{res.cop.toFixed(3)}</span>
            <span className="text-sm text-wheat-700">
              {res.cop > 0.4 ? 'closely related — little contrast to map with'
                : res.cop > 0.15 ? 'related, as most elite US lines are'
                  : res.cop > 0.02 ? 'distantly related' : 'no shared ancestry on record'}
            </span>
          </div>
          {path.length > 1 && (
            <div className="text-sm">
              <span className="text-wheat-500">Shortest chain of crosses ({path.length - 1} steps): </span>
              {path.map((i, n) => (
                <span key={`${i}-${n}`}>
                  {n > 0 && <span className="text-wheat-400"> → </span>}
                  <button className="underline" onClick={() => onPick('a', nameOf(ped, i))}>{nameOf(ped, i)}</button>
                </span>
              ))}
            </div>
          )}
          {res.shared.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wide text-wheat-600">Ancestors they share</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {res.shared.map(([f, v]) => (
                  <button key={f} onClick={() => onPick('a', nameOf(ped, f))}
                          className="rounded-full bg-wheat-100 px-2 py-0.5 text-xs hover:bg-wheat-200">
                    {nameOf(ped, f)} <span className="text-wheat-500">{pc(v)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the whole record */
type DecRow = { decade: string; n_lines: string; founder: string; mean_share: string }

function Macro({ ped, onPick }: { ped: Ped; onPick: (n: string) => void }) {
  const s = ped.summary
  const [river, setRiver] = useState<DecRow[]>([])
  useEffect(() => {
    fetch(dataUrl('pedigree_decades.csv')).then((r) => r.text()).then((t) => {
      const [head, ...rows] = t.trim().split('\n')
      const cols = head.split(',')
      setRiver(rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [cols[i], v])) as DecRow))
    }).catch(() => {})
  }, [])

  const tops = s.top_founders.slice(0, 15)
  const maxSum = Math.max(...tops.map((t) => t.summed))
  const total = s.top_founders.reduce((x, t) => x + t.summed, 0)

  const byGen = useMemo(() => {
    const c = new Map<number, number>()
    for (const g of ped.g.gen) if (Number.isFinite(g)) c.set(g, (c.get(g) || 0) + 1)
    return [...c.entries()].sort((a, b) => a[0] - b[0])
  }, [ped])
  const maxGenCount = Math.max(...byGen.map(([, n]) => n), 1)

  const quality = [
    { k: 'Both parents recorded', n: s.n_reported_both, c: LEAF },
    { k: 'Founders', n: s.n_unresolved, c: GOLD },
    {
      k: 'One parent, a selection, or added from the compilation',
      n: Math.max(0, s.n_lines - s.n_reported_both - s.n_unresolved - s.n_unresolved),
      c: SAGE,
    },
    { k: 'No ancestry on record', n: s.n_unresolved, c: CLAY },
  ].filter((x) => x.n > 0)

  const hubs = useMemo(() => ped.g.names
    .map((n, i) => ({ n, i, d: ped.g.desc[i] }))
    .sort((a, b) => b.d - a.d).slice(0, 12), [ped])

  const decades = useMemo(() => [...new Set(river.map((r) => r.decade))].sort(), [river])
  const founders = useMemo(() => [...new Set(river.map((r) => r.founder))].filter((f) => f !== 'other'), [river])
  const shareAt = (d: string, f: string) => Number(river.find((r) => r.decade === d && r.founder === f)?.mean_share || 0)

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,28rem)_1fr]">
          <LineSearch ped={ped} value="" label="Jump to a line"
                      placeholder="Deltapine 565, Acala 1517-04, Pima S-6…" onPick={onPick} />
          <div className="flex flex-wrap items-end gap-2 text-xs text-wheat-600">
            <span className="mr-1 text-wheat-500">or start from</span>
            {['Deltapine 565', 'Acala 1517-04', 'Pima S-6', 'Paymaster 147', 'DES56', 'Georgia King'].map((n) => (
              <button key={n} onClick={() => onPick(n)}
                      className="rounded-full border border-wheat-200 px-2.5 py-1 hover:bg-wheat-100">{n}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Lines', fmt(s.n_lines), `${fmt(s.n_edges)} parent links`],
          ['Founders', fmt(s.n_unresolved), `${fmt(s.n_unresolved)} lines have no ancestry on record`],
          ['Deepest pedigree', String(s.max_generations), `${s.mean_generations} generations on average`],
          ['Released cultivars', fmt(s.n_released), `${fmt(s.n_breeding_lines)} earlier breeding lines behind them`],
        ].map(([k, v, sub]) => (
          <div key={k} className="card">
            <div className="text-xs uppercase tracking-wide text-wheat-500">{k}</div>
            <div className="text-2xl font-semibold tabular-nums text-wheat-900">{v}</div>
            <div className="text-xs text-wheat-500">{sub}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h3 className="font-semibold text-wheat-900">A narrow base</h3>
        <p className="mt-1 text-sm text-wheat-600">
          Every line is traced back to the ancestors with no recorded parent, and each ancestor's share added
          up. One genome-equivalent means that ancestor accounts, somewhere in the collection, for a whole
          line's worth of genome.
        </p>
        <ul className="mt-3 space-y-1.5">
          {tops.map((t, i) => (
            <li key={`${t.founder}-${i}`} className="flex items-center gap-2 text-sm">
              <button className="w-28 flex-shrink-0 truncate text-left underline" title={t.founder}
                      onClick={() => onPick(t.founder)}>{t.founder}</button>
              <span className="h-3 rounded-sm" style={{ width: `${(t.summed / maxSum) * 52}%`, background: POD }} />
              <span className="tabular-nums text-wheat-700">{t.summed.toFixed(0)}</span>
              <span className="ml-auto hidden text-xs text-wheat-500 sm:inline">
                in {fmt(t.lines)} lines · {pc(t.mean)} of each
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-wheat-500">
          These {tops.length} ancestors account for {pc(tops.reduce((x, t) => x + t.summed, 0) / total)} of all
          traced ancestry in {fmt(s.n_lines)} lines.
        </p>
      </div>

      {decades.length > 0 && (
        <div className="card">
          <h3 className="font-semibold text-wheat-900">The base through the decades</h3>
          <p className="mt-1 text-sm text-wheat-600">
            Average founder composition of the varieties released in each decade: how much of a cultivar
            still comes from the same handful of introductions.
          </p>
          <svg viewBox="0 0 760 262" className="mt-3 w-full" role="img" aria-label="Founder composition by decade">
            {decades.map((d, di) => {
              const x = 40 + di * ((720 - 40) / Math.max(1, decades.length - 1))
              const w = Math.max(14, (720 - 40) / decades.length - 8)
              let y = 215
              const n = Number(river.find((r) => r.decade === d)?.n_lines || 0)
              return (
                <g key={d}>
                  {founders.map((f, fi) => {
                    const v = shareAt(d, f)
                    const h = v * 170
                    y -= h
                    return (
                      <rect key={f} x={x - w / 2} y={y} width={w} height={h} fill={RING[fi % RING.length]} opacity={0.9}>
                        <title>{`${d}s · ${f}: ${pc(v)} of the average genome (n = ${n})`}</title>
                      </rect>
                    )
                  })}
                  <text x={x} y={232} fontSize="10" textAnchor="middle" fill="#6b7886">{d}</text>
                  <text x={x} y={244} fontSize="8.5" textAnchor="middle" fill="#9aa7b4">{n}</text>
                </g>
              )
            })}
            <text x={380} y={259} fontSize="10.5" textAnchor="middle" fill="#4b5765">
              decade of release (count below each bar)
            </text>
          </svg>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-wheat-600">
            {founders.map((f, fi) => (
              <button key={f} className="inline-flex items-center gap-1 hover:underline" onClick={() => onPick(f)}>
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: RING[fi % RING.length] }} />{f}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h3 className="font-semibold text-wheat-900">How deep the pedigrees run</h3>
          <svg viewBox="0 0 520 215" className="mt-2 w-full" role="img" aria-label="Lines by generation depth">
            {byGen.map(([g, n]) => {
              const x = 30 + (g / Math.max(1, s.max_generations)) * 470
              const h = (n / maxGenCount) * 155
              return (
                <g key={g}>
                  <rect x={x - 7} y={180 - h} width={14} height={h} fill={LEAF} rx={2}>
                    <title>{`${fmt(n)} lines sit ${g} generations from their deepest recorded ancestor`}</title>
                  </rect>
                  {g % 5 === 0 && <text x={x} y={196} fontSize="10" textAnchor="middle" fill="#6b7886">{g}</text>}
                </g>
              )
            })}
            <text x={275} y={211} fontSize="10.5" textAnchor="middle" fill="#4b5765">generations on record</text>
          </svg>
        </div>

        <div className="card">
          <h3 className="font-semibold text-wheat-900">What the record contains</h3>
          <div className="mt-3 flex h-6 w-full overflow-hidden rounded-full">
            {quality.map((q) => (
              <div key={q.k} style={{ width: `${(q.n / s.n_lines) * 100}%`, background: q.c }}
                   title={`${q.k}: ${fmt(q.n)}`} />
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {quality.map((q) => (
              <li key={q.k} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-sm" style={{ background: q.c }} />{q.k}
                <span className="ml-auto tabular-nums text-wheat-700">{fmt(q.n)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-wheat-500">
            Built from {fmt(s.n_released)} released cultivars and the {fmt(s.n_breeding_lines)} earlier breeding
            lines and obsolete cultivars their pedigrees name. Both parents are on record for {fmt(s.n_reported_both)}
            of them and one parent for {fmt(s.n_selections)}, which are selections out of a single line rather than
            crosses. {fmt(s.n_aliases)} alternative spellings were merged into the line they name
            {s.n_cycles_dropped > 0 ? `, and ${s.n_cycles_dropped} link that made a line its own ancestor was dropped` : ''}.
          </p>
        </div>
      </div>

      <div className="card">
        <h3 className="font-semibold text-wheat-900">The lines everything descends from</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {hubs.map((h) => (
            <button key={h.i} onClick={() => onPick(h.n)}
                    className="flex items-baseline justify-between gap-2 rounded-lg border border-wheat-200 px-3 py-2 text-left text-sm hover:bg-wheat-100">
              <span className="truncate">{h.n}</span>
              <span className="flex-shrink-0 text-xs text-wheat-500">{fmt(h.d)} descendants</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}


/* ------------------------------------------------------------------ find a line */
type Sort = 'descendants' | 'generations' | 'name' | 'year'

function Finder({ ped, onPick }: { ped: Ped; onPick: (n: string) => void }) {
  const [q, setQ] = useState('')
  const [letter, setLetter] = useState('')
  const [group, setGroup] = useState('')
  const [decade, setDecade] = useState('')
  const [onlyParents, setOnlyParents] = useState(false)
  const [sort, setSort] = useState<Sort>('descendants')
  const [limit, setLimit] = useState(50)

  const decades = useMemo(
    () => [...new Set(Object.values(ped.g.year).map((y) => `${String(y).slice(0, 3)}0`))].filter(Boolean).sort(),
    [ped])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out: number[] = []
    for (let i = 0; i < ped.g.names.length; i++) {
      if (needle && !ped.g.names[i].toLowerCase().includes(needle)) continue
      if (letter) {
        const c = (ped.g.names[i].replace(/^[^A-Za-z0-9]+/, '')[0] || '').toUpperCase()
        if (letter === '0-9' ? !/[0-9]/.test(c) : c !== letter) continue
      }
      if (group && (ped.g.groups[ped.g.group[i]] || '') !== group) continue
      const y = ped.g.year[String(i)] || ''
      if (decade && `${y.slice(0, 3)}0` !== decade) continue
      if (onlyParents && ped.g.p1[i] < 0 && ped.g.p2[i] < 0) continue
      out.push(i)
    }
    const key = (i: number) =>
      sort === 'name' ? ped.g.names[i].toLowerCase()
        : sort === 'year' ? -Number(ped.g.year[String(i)] || 0)
          : sort === 'generations' ? -ped.g.gen[i] : -ped.g.desc[i]
    return out.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
  }, [ped, q, letter, group, decade, onlyParents, sort])

  useEffect(() => setLimit(50), [q, letter, group, decade, onlyParents, sort])

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <div className="flex items-center gap-2 rounded-lg border border-wheat-200 bg-white px-3 py-2 dark:border-ink-700 dark:bg-ink-800">
            <Search className="h-4 w-4 flex-shrink-0 text-wheat-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search lines"
                   placeholder="Any part of a name: Deltapine, Acala, Pima…"
                   className="w-full bg-transparent text-sm outline-none" />
            {q && <button aria-label="Clear" onClick={() => setQ('')}><X className="h-3.5 w-3.5 text-wheat-400" /></button>}
          </div>
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Class"
                  className="rounded-lg border border-wheat-200 bg-white px-2 py-2 text-sm dark:border-ink-700 dark:bg-ink-800">
            <option value="">Any class</option>
            {ped.g.groups.filter(Boolean).map((g) => <option key={g} value={g}>{className_(g)}</option>)}
          </select>
          <select value={decade} onChange={(e) => setDecade(e.target.value)} aria-label="Decade of release"
                  className="rounded-lg border border-wheat-200 bg-white px-2 py-2 text-sm dark:border-ink-700 dark:bg-ink-800">
            <option value="">Any decade</option>
            {decades.map((d) => <option key={d} value={d}>{d}s</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort by"
                  className="rounded-lg border border-wheat-200 bg-white px-2 py-2 text-sm dark:border-ink-700 dark:bg-ink-800">
            <option value="descendants">Most descendants</option>
            <option value="generations">Deepest pedigree</option>
            <option value="year">Most recent</option>
            <option value="name">Name</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs uppercase tracking-wide text-wheat-500">Browse</span>
          <button onClick={() => setLetter('')}
                  className={`rounded px-2 py-0.5 text-xs ${letter === '' ? 'bg-green-700 text-white' : 'hover:bg-wheat-100'}`}>
            all
          </button>
          {['0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')].map((c) => (
            <button key={c} onClick={() => setLetter(c === letter ? '' : c)}
                    className={`rounded px-1.5 py-0.5 text-xs ${letter === c ? 'bg-green-700 text-white' : 'hover:bg-wheat-100'}`}>
              {c}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-wheat-700">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={onlyParents} onChange={(e) => setOnlyParents(e.target.checked)} />
            with parents on record
          </label>
          <span className="ml-auto text-xs text-wheat-500">{fmt(rows.length)} of {fmt(ped.g.names.length)} lines</span>
          <button className="btn text-xs"
                  onClick={() => downloadCSV('pedigree_selection.csv', rows.slice(0, 5000).map((i) => {
                    const f = facts(ped, i)!
                    return {
                      line: f.name, class: f.group, year: f.year, species: f.species,
                      parent1: f.parents[0] !== undefined ? nameOf(ped, f.parents[0]) : '',
                      parent2: f.parents[1] !== undefined ? nameOf(ped, f.parents[1]) : '',
                      generations: f.generations, descendants: f.descendants,
                      source: f.source,
                    }
                  }))}>
            <Download className="mr-1 inline h-3 w-3" />CSV
          </button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase text-wheat-600">
            <tr className="border-b border-wheat-200">
              <th className="py-1.5 text-left">Line</th>
              <th className="text-left">Class</th>
              <th className="text-left">Parents</th>
              <th className="text-right">Released</th>
              <th className="text-right">Gen.</th>
              <th className="text-right">Descendants</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((i) => {
              const f = facts(ped, i)!
              return (
                <tr key={i} className="border-b border-wheat-100 hover:bg-wheat-50">
                  <td className="py-1.5">
                    <button className="font-medium underline" onClick={() => onPick(f.name)}>{f.name}</button>
                  </td>
                  <td>
                    <span className="rounded-full px-1.5 py-0.5 text-[11px] text-white"
                          style={{ background: CLASS_COLOUR[f.group] ?? SLATE }}>{className_(f.group)}</span>
                  </td>
                  <td className="max-w-[20rem] truncate text-wheat-600">
                    {f.parents.map((p) => nameOf(ped, p)).join(' × ') || '—'}
                  </td>
                  <td className="text-right tabular-nums text-wheat-600">{f.year || '—'}</td>
                  <td className="text-right tabular-nums text-wheat-600">{f.generations}</td>
                  <td className="text-right tabular-nums text-wheat-600">{fmt(f.descendants)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length > limit && (
          <button className="btn mt-3 text-xs" onClick={() => setLimit(limit + 200)}>
            Show more ({fmt(rows.length - limit)} left)
          </button>
        )}
        {rows.length === 0 && <p className="py-4 text-sm text-wheat-600">No line matches those filters.</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ page */
export default function PedigreePage() {
  const [ped, setPed] = useState<Ped | null>(null)
  const [err, setErr] = useState('')
  const [params, setParams] = useSearchParams()
  const topRef = useRef<HTMLDivElement>(null)

  const scaleParam = params.get('scale')
  const scale = scaleParam === 'line' ? 'line' : scaleParam === 'find' ? 'find' : 'collection'
  const view = params.get('view') === 'rings' ? 'rings' : 'network'
  const up = Number(params.get('up') || 3)
  const down = Number(params.get('down') || 2)
  const gens = Number(params.get('gens') || 5)

  useEffect(() => { pedigree().then(setPed).catch((e) => setErr(String(e))) }, [])

  const a = ped ? indexOf(ped, params.get('line') || 'Deltapine 565') : -1
  const b = ped ? indexOf(ped, params.get('vs') || '') : -1
  const path = useMemo(() => (ped && a >= 0 && b >= 0 ? shortestPath(ped, a, b) : []), [ped, a, b])

  const set = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    setParams(p, { replace: true })
  }
  const pick = (name: string) => {
    const i = ped ? indexOf(ped, name) : -1
    const hasAncestry = i >= 0 && (ped!.g.p1[i] >= 0 || ped!.g.p2[i] >= 0)
    set({ line: name, scale: 'line', view: hasAncestry ? view : 'network' })
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div>
      <PageHero
        eyebrow="Explore the genome" title="Pedigree"
        subtitle="Who every cotton cultivar descends from, at two scales: the breeding record as a whole, and the network around one line. A mapping population is only as informative as the contrast between its parents, and this is where that contrast can be measured."
        variant="side" />
      {err && <p className="text-sm text-red-700">Could not load the pedigree: {err}</p>}
      {!ped && !err && <p className="text-sm text-wheat-500">Loading the pedigree…</p>}
      {ped && (
        <div ref={topRef} className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {(['collection', 'find', 'line'] as const).map((sc) => (
              <button key={sc} onClick={() => set({ scale: sc })}
                      className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                        scale === sc ? 'bg-green-700 text-white'
                          : 'border border-wheat-200 text-wheat-700 hover:bg-wheat-100'}`}>
                {sc === 'collection' ? `The whole record · ${fmt(ped.summary.n_lines)} lines`
                  : sc === 'find' ? 'Browse and search' : 'One line and its network'}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-1 text-xs text-wheat-500">
              <Info className="h-3 w-3" />every name is clickable
            </span>
          </div>

          {scale === 'collection' ? <Macro ped={ped} onPick={pick} />
            : scale === 'find' ? <Finder ped={ped} onPick={pick} /> : (
            <div className="space-y-6">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,24rem)_1fr]">
                <LineSearch ped={ped} value={a >= 0 ? nameOf(ped, a) : params.get('line') || ''} label="Line"
                            placeholder="Deltapine 565, Acala 1517-04, Pima S-6…" onPick={(n) => set({ line: n })} />
                <div className="flex flex-wrap items-end gap-3 text-xs text-wheat-600">
                  <div className="inline-flex overflow-hidden rounded-lg border border-wheat-200">
                    {([['network', 'Network', Share2], ['rings', 'Rings', Sun]] as const).map(([v, lab, Icon]) => (
                      <button key={v} onClick={() => set({ view: v })}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 ${
                                view === v ? 'bg-green-700 text-white' : 'hover:bg-wheat-100'}`}>
                        <Icon className="h-3.5 w-3.5" />{lab}
                      </button>
                    ))}
                  </div>
                  {view === 'network' ? (
                    <>
                      <label className="flex items-center gap-1">ancestors
                        <input type="range" min={1} max={6} value={up} onChange={(e) => set({ up: e.target.value })} />
                        <span className="w-3 tabular-nums">{up}</span>
                      </label>
                      <label className="flex items-center gap-1">descendants
                        <input type="range" min={0} max={4} value={down} onChange={(e) => set({ down: e.target.value })} />
                        <span className="w-3 tabular-nums">{down}</span>
                      </label>
                    </>
                  ) : (
                    <label className="flex items-center gap-1">generations
                      <input type="range" min={2} max={8} value={gens} onChange={(e) => set({ gens: e.target.value })} />
                      <span className="w-3 tabular-nums">{gens}</span>
                    </label>
                  )}
                </div>
              </div>

              {a < 0 ? (
                <p className="card text-sm text-wheat-600">No line of that name is in the pedigree.</p>
              ) : (
                <>
                  <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <div className="card">
                      <h3 className="mb-2 font-semibold text-wheat-900">
                        {view === 'network' ? `The network around ${nameOf(ped, a)}` : `Where ${nameOf(ped, a)} comes from`}
                      </h3>
                      {view === 'network'
                        ? <NetworkView ped={ped} centre={a} up={up} down={down} path={path} onPick={(n) => set({ line: n })} />
                        : <Sunburst ped={ped} centre={a} gens={gens} onPick={(n) => set({ line: n })}
                                    onNetwork={() => set({ view: 'network', down: String(Math.max(1, down)) })} />}
                    </div>
                    <Facts ped={ped} i={a} onPick={(n) => set({ line: n })} />
                  </div>
                  <Relate ped={ped} a={a} b={b} path={path}
                          onPick={(slot, n) => set(slot === 'a' ? { line: n } : { vs: n })} />
                </>
              )}
            </div>
          )}

          {ped.summary.countries && Object.keys(ped.summary.countries).length > 1 && (
            <div className="rounded-xl border border-wheat-200 bg-white p-4">
              <h3 className="font-semibold">Where the lines were bred</h3>
              <p className="mt-1 text-sm text-wheat-700">
                Country as the germplasm record gives it; most accessions carry no country, so these counts are a
                floor, not a census.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(ped.summary.countries).slice(0, 24).map(([c, n]) => (
                  <span key={c} className="rounded-full border border-wheat-200 bg-wheat-50 px-2.5 py-1 text-xs">
                    {c} <span className="font-semibold">{n.toLocaleString()}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="text-sm text-wheat-700">
            {ped.summary.source}. The full tables are in the <Link className="underline" to="/downloads">downloads</Link>: lines
            with their parents, every parent link, the founders, each line's founder composition and the decade
            series. Ancestry shares follow the halving rule and assume the founders are unrelated, which makes
            them a lower bound on relatedness.
          </p>
        </div>
      )}
    </div>
  )
}
