import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpDown, ExternalLink, Search } from 'lucide-react'
import PageHero from '../components/PageHero'
import {
  PAN_API, PAN_COMMON, PAN_LATIN, PAN_PAGE, PAN_SP, PanGene, PanSummary, panClass, panGene, panSummary,
} from '../lib/pangenome'
import { pgddGeneUrl } from '../lib/pgdd'

const fmt = (n: number) => n.toLocaleString()
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—')

const GREEN = '#15803d'
const LIME = '#65a30d'
const AMBER = '#d97706'
const RUST = '#b91c1c'

function Accumulation({ s }: { s: PanSummary }) {
  const W = 640, H = 290, L = 62, B = 40, T = 14, R = 16
  const a = s.accumulation
  const ymax = Math.max(...a.map((x) => x.pan_max)) * 1.05
  const x = (k: number) => L + ((k - 1) / Math.max(1, a.length - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - v / ymax) * (H - T - B)
  const band = (lo: (d: typeof a[0]) => number, hi: (d: typeof a[0]) => number) =>
    a.map((d) => `${x(d.k)},${y(hi(d))}`).join(' ') + ' ' + [...a].reverse().map((d) => `${x(d.k)},${y(lo(d))}`).join(' ')
  const line = (f: (d: typeof a[0]) => number) => a.map((d, i) => `${i ? 'L' : 'M'}${x(d.k)},${y(f(d))}`).join(' ')
  const ticks = Array.from({ length: 5 }, (_, i) => (ymax / 5) * (i + 1))
  const last = a[a.length - 1]
  const prev = a[a.length - 2] ?? last
  const slope = Math.max(0, Math.round(last.pan_mean - prev.pan_mean))
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pan- and core-gene accumulation">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e7e4dc" />
            <text x={L - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill="#8a9099">{Math.round(t / 1000)}k</text>
          </g>
        ))}
        <polygon points={band((d) => d.pan_min, (d) => d.pan_max)} fill={AMBER} opacity="0.16" />
        <polygon points={band((d) => d.core_min, (d) => d.core_max)} fill={GREEN} opacity="0.16" />
        <path d={line((d) => d.pan_mean)} fill="none" stroke={AMBER} strokeWidth="2.4" />
        <path d={line((d) => d.core_mean)} fill="none" stroke={GREEN} strokeWidth="2.4" />
        {a.filter((d) => d.k === 1 || d.k % Math.ceil(a.length / 10) === 0 || d.k === a.length).map((d) => (
          <text key={d.k} x={x(d.k)} y={H - B + 16} fontSize="11" textAnchor="middle" fill="#8a9099">{d.k}</text>
        ))}
        <text x={(W + L) / 2} y={H - 6} fontSize="12" textAnchor="middle" fill="#46535e">Number of genomes</text>
        <text x={W - R} y={y(last.pan_mean) - 8} fontSize="12" textAnchor="end" fill={AMBER}>pan-genes</text>
        <text x={W - R} y={y(last.core_mean) - 8} fontSize="12" textAnchor="end" fill={GREEN}>core genes</text>
      </svg>
      <p className="text-xs text-wheat-500">
        Mean over random genome orders, with the range shaded. Adding the last of the {s.n_genomes} genomes still brings in about{' '}
        <strong className="font-semibold text-wheat-700">{fmt(slope)}</strong> pan-genes, so the pangenome is still
        open: more genomes would still find more genes.
      </p>
    </>
  )
}

function Frequency({ s }: { s: PanSummary }) {
  const f = s.frequency.slice(1)
  const W = 640, H = 215, L = 60, B = 36, T = 10, R = 10
  const ymax = Math.max(...f)
  const bw = (W - L - R) / f.length
  const col = (n: number) => (n >= s.n_genomes ? GREEN : n >= s.softcore_min ? LIME : n >= 2 ? AMBER : RUST)
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pan-genes by number of genomes">
        {f.map((v, i) => {
          const h = Math.sqrt(v / ymax) * (H - T - B)
          return (
            <g key={i}>
              <rect x={L + i * bw + 1} y={H - B - h} width={Math.max(1, bw - 2)} height={h} fill={col(i + 1)} rx={1}>
                <title>{`${i + 1} genome${i ? 's' : ''}: ${fmt(v)} pan-genes`}</title>
              </rect>
              {(i === 0 || (i + 1) % Math.ceil(f.length / 12) === 0 || i === f.length - 1) && (
                <text x={L + i * bw + bw / 2} y={H - B + 14} fontSize="11" textAnchor="middle" fill="#8a9099">{i + 1}</text>
              )}
            </g>
          )
        })}
        <text x={(W + L) / 2} y={H - 4} fontSize="12" textAnchor="middle" fill="#46535e">
          Genomes carrying the pan-gene (bar height: square root of the count)
        </text>
      </svg>
      <p className="text-xs text-wheat-500">{fmt(s.private)} pan-genes are in one genome only. {s.private_note}.</p>
    </>
  )
}

/** Core, soft-core, shell and private as one bar, each part saying what it means. */
function Composition({ s }: { s: PanSummary }) {
  const parts = [
    { k: 'Core', n: s.core, c: GREEN, d: `in all ${s.n_genomes} genomes` },
    { k: 'Soft-core', n: s.softcore, c: LIME, d: `in ${s.softcore_min} or more` },
    { k: 'Shell', n: s.shell, c: AMBER, d: 'in two or more, not most' },
    { k: 'Private', n: s.private, c: RUST, d: 'in one genome only' },
  ]
  return (
    <div className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-wheat-900">What the {fmt(s.pan_genes)} pan-genes are made of</h3>
        <span className="text-xs text-wheat-500">{s.n_genomes} genomes · {fmt(s.n_genes)} annotated genes</span>
      </div>
      <div className="mt-3 flex h-6 w-full overflow-hidden rounded-full">
        {parts.map((p) => (
          <div key={p.k} style={{ width: `${(p.n / s.pan_genes) * 100}%`, background: p.c }}
               title={`${p.k}: ${fmt(p.n)} (${pct(p.n, s.pan_genes)}) — ${p.d}`} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map((p) => (
          <div key={p.k}>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.c }} />
              <span className="text-sm font-semibold text-wheat-900">{fmt(p.n)}</span>
              <span className="text-xs text-wheat-500">{pct(p.n, s.pan_genes)}</span>
            </div>
            <div className="text-xs font-medium text-wheat-700">{p.k}</div>
            <div className="text-[11px] leading-tight text-wheat-500">{p.d}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

const EXAMPLES = ['Gohir.A01G001500', 'Gohir.D05G100100', 'Gohir.A07G064000', 'Gohir.D11G199800']

/** Whether one gene is core or dispensable, and which genomes carry it. */
function GeneLookup({ s }: { s: PanSummary }) {
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ columns: string[]; row: PanGene | null } | null>(null)
  const [err, setErr] = useState('')

  const run = async (gene: string) => {
    const g = gene.trim()
    if (!g) return
    setBusy(true); setErr(''); setRes(null); setAsked(g)
    try { setRes(await panGene(g)) } catch (e) { setErr(String(e)) } finally { setBusy(false) }
  }

  const cls = res?.row ? panClass(res.row.n, s) : null
  const present = useMemo(() => {
    if (!res?.row) return new Set<string>()
    return new Set(res.row.genes.map((x) => (x || '').split('_')[0]).filter(Boolean))
  }, [res])

  return (
    <div className="card">
      <h3 className="font-semibold text-wheat-900">Is my candidate gene core or dispensable?</h3>
      <p className="mt-1 text-sm text-wheat-600">
        A candidate inside a QTL means little if half the cultivars do not carry it. Give a TM-1 UTX v2.1 gene id to see
        how many of the {s.n_genomes} genomes have a syntenic copy.
      </p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(q) }}>
        <div className="flex min-w-[15rem] flex-1 items-center gap-2 rounded-lg border border-wheat-200 bg-white px-3 py-2">
          <Search className="h-4 w-4 flex-shrink-0 text-wheat-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gohir.A01G001500"
                 aria-label="Gene id" className="w-full bg-transparent text-sm outline-none" />
        </div>
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? 'Looking…' : 'Look up'}</button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-wheat-500">
        <span>Try</span>
        {EXAMPLES.map((g) => (
          <button key={g} type="button" onClick={() => { setQ(g); run(g) }}
                  className="rounded-full border border-wheat-200 px-2 py-0.5 font-mono text-[11px] hover:bg-wheat-100">
            {g}
          </button>
        ))}
      </div>

      {err && <p className="mt-3 text-sm text-red-700">PGDD 2.0 could not answer for that gene: {err}</p>}
      {res && !res.row && !err && (
        <p className="mt-3 text-sm text-wheat-600">
          {asked} is not in a pan-gene group. It may lie outside every collinear block, or the id may not be a
          TM-1 UTX v2.1 gene.
        </p>
      )}
      {res?.row && cls && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: cls.color }}>
              {cls.label}
            </span>
            <span className="text-sm text-wheat-800">
              <span className="font-mono text-xs">{asked}</span> is in <strong>{res.row.n}</strong> of {s.n_genomes}{' '}
              genomes ({pct(res.row.n, s.n_genomes)})
            </span>
            {pgddGeneUrl(asked) && (
              <a className="inline-flex items-center gap-1 text-sm underline" href={pgddGeneUrl(asked)!}
                 target="_blank" rel="noreferrer">
                locus page in PGDD 2.0 <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {s.per_genome.map((g) => {
              const here = present.has(g.abbr)
              return (
                <span key={g.abbr}
                      title={`${g.species} (${g.abbr}): ${here ? 'carries a syntenic copy' : 'no syntenic copy in a collinear block'}`}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${here ? 'bg-green-700 text-white' : 'bg-wheat-100 text-wheat-400'}`}>
                  {g.abbr}
                </span>
              )
            })}
          </div>
          <p className="text-xs text-wheat-500">
            An empty cell is not proof of absence: the gene may be present but unannotated, or outside the collinear
            block the method uses.
          </p>
        </div>
      )}
    </div>
  )
}

type SortKey = 'species' | 'genes' | 'pan_genes' | 'core' | 'private'

function GenomeTable({ s }: { s: PanSummary }) {
  const [q, setQ] = useState('')
  const [key, setKey] = useState<SortKey>('private')
  const [desc, setDesc] = useState(true)
  const maxPan = Math.max(...s.per_genome.map((g) => g.pan_genes))
  const maxPriv = Math.max(...s.per_genome.map((g) => g.private))

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = s.per_genome.filter((g) =>
      !needle || g.species.toLowerCase().includes(needle) || g.abbr.toLowerCase().includes(needle))
    return [...list].sort((a, b) => {
      const va = a[key] as string | number
      const vb = b[key] as string | number
      const c = typeof va === 'string' ? String(va).localeCompare(String(vb)) : Number(vb) - Number(va)
      return desc ? c : -c
    })
  }, [s.per_genome, q, key, desc])

  const th = (k: SortKey, label: string, right = true) => (
    <th className={`py-1.5 ${right ? 'text-right' : 'text-left'}`}>
      <button className="inline-flex items-center gap-1 hover:text-wheat-900"
              onClick={() => { if (k === key) setDesc(!desc); else { setKey(k); setDesc(true) } }}>
        {label}<ArrowUpDown className="h-3 w-3 opacity-50" />
      </button>
    </th>
  )

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-wheat-900">The {s.n_genomes} genomes</h3>
        <div className="flex items-center gap-2 rounded-lg border border-wheat-200 px-2 py-1">
          <Search className="h-3.5 w-3.5 text-wheat-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by cultivar or code"
                 aria-label="Filter genomes" className="w-44 bg-transparent text-xs outline-none" />
        </div>
      </div>
      <div className="mt-2 max-h-[26rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white text-xs uppercase text-wheat-600">
            <tr>
              {th('species', 'Genome', false)}
              <th className="text-left">Code</th>
              {th('genes', 'Genes')}
              {th('pan_genes', 'Pan-genes')}
              {th('private', 'Private')}
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.abbr} className="border-t border-wheat-200">
                <td className="py-1.5">{g.species}</td>
                <td className="font-mono text-xs text-wheat-500">{g.abbr}</td>
                <td className="text-right tabular-nums">{fmt(g.genes)}</td>
                <td className="text-right tabular-nums">
                  <span className="inline-flex items-center justify-end gap-2">
                    <span className="hidden h-1.5 rounded-full bg-green-700/70 sm:inline-block"
                          style={{ width: `${Math.round((g.pan_genes / maxPan) * 56)}px` }} />
                    {fmt(g.pan_genes)}
                  </span>
                </td>
                <td className="text-right tabular-nums">
                  <span className="inline-flex items-center justify-end gap-2">
                    <span className="hidden h-1.5 rounded-full bg-amber-600/70 sm:inline-block"
                          style={{ width: `${Math.round((g.private / maxPriv) * 56)}px` }} />
                    {fmt(g.private)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-wheat-500">
        {rows.length} of {s.per_genome.length} genomes shown. Private genes are those found in that genome alone; a
        high count can mean real cultivar-specific content, or simply a more generous annotation.
      </p>
    </div>
  )
}

export default function PangenomePage() {
  const [s, setS] = useState<PanSummary | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { panSummary().then(setS).catch((e) => setErr(String(e))) }, [])

  return (
    <div>
      <PageHero
        eyebrow="Explore the genome" title="Pangenome"
        subtitle={`Which ${PAN_COMMON} genes every sequenced genome carries and which only some do, from the PGDD 2.0 synteny-based pangenome of ${PAN_LATIN}, read live. Look a candidate gene up before you trust it: a gene missing from half the cultivars cannot explain a QTL that segregates in all of them.`}
        variant="side" />
      {!PAN_SP && <p>No PGDD pangenome is configured for this species.</p>}
      {err && <p className="text-sm text-red-700">Could not load the pangenome from PGDD 2.0: {err}</p>}
      {!s && !err && PAN_SP && <p className="text-sm text-wheat-500">Loading the pangenome from PGDD 2.0…</p>}
      {s && (
        <div className="space-y-6">
          <Composition s={s} />
          <div className="grid gap-6 lg:grid-cols-2">
            <GeneLookup s={s} />
            <div className="card">
              <h3 className="mb-2 font-semibold text-wheat-900">Pan- and core-gene accumulation</h3>
              <Accumulation s={s} />
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card">
              <h3 className="mb-2 font-semibold text-wheat-900">How many genomes carry each pan-gene</h3>
              <Frequency s={s} />
            </div>
            <div className="card">
              <h3 className="font-semibold text-wheat-900">Using this with the QTL</h3>
              <ul className="mt-2 space-y-2 text-sm text-wheat-700">
                <li>
                  <strong className="font-semibold text-wheat-900">Rank candidates by presence.</strong> Of two genes
                  in an interval, the one carried by every cultivar is the better explanation of a QTL that segregates
                  in every population. <Link className="underline" to="/genes">Genes</Link>
                </li>
                <li>
                  <strong className="font-semibold text-wheat-900">Explain a QTL that will not replicate.</strong> A
                  locus found in one cross and nowhere else is worth checking against a shell or private gene: the
                  allele may be absent, not merely non-significant.
                </li>
                <li>
                  <strong className="font-semibold text-wheat-900">Carry a locus to another Gossypium species.</strong> Presence
                  across upland-cotton genomes is one question; the same block in G. arboreum, G. raimondii or cacao is another.{' '}
                  <a className="underline" href="https://chibba.agtec.uga.edu/dotplot-app/?sp1=Goshi&sp2=Gra" target="_blank" rel="noreferrer">Synteny in PGDD 2.0</a>
                </li>
              </ul>
              <p className="mt-3 text-xs text-wheat-500">
                Presence here means a syntenic copy inside a collinear block, which is stricter than a sequence match:
                it asks whether the gene sits where it should, not merely whether something similar exists somewhere.
              </p>
            </div>
          </div>
          <GenomeTable s={s} />
          <p className="text-sm text-wheat-700">
            Method: {s.method}; {Math.round(s.synteny_share * 100)}% of genes fall in collinear blocks. Read live from{' '}
            <a className="underline" href={PAN_API} target="_blank" rel="noreferrer">the PGDD 2.0 pangenome API</a>, so
            this page follows PGDD as genomes are added.{' '}
            <a className="inline-flex items-center gap-1 underline" href={PAN_PAGE} target="_blank" rel="noreferrer">
              Open the full pangenome in PGDD 2.0 <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>
      )}
    </div>
  )
}
