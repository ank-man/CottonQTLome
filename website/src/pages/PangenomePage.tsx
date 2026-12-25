import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import PageHero from '../components/PageHero'
import { PAN_COMMON, PAN_LATIN, PAN_PAGE, PAN_SP, PanSummary, panSummary } from '../lib/pangenome'

const fmt = (n: number) => n.toLocaleString()

function Accumulation({ s }: { s: PanSummary }) {
  const W = 640, H = 300, L = 64, B = 40, T = 16, R = 16
  const a = s.accumulation
  const ymax = Math.max(...a.map((x) => x.pan_max)) * 1.05
  const x = (k: number) => L + ((k - 1) / Math.max(1, a.length - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - v / ymax) * (H - T - B)
  const band = (lo: (d: typeof a[0]) => number, hi: (d: typeof a[0]) => number) =>
    a.map((d) => `${x(d.k)},${y(hi(d))}`).join(' ') + ' ' + [...a].reverse().map((d) => `${x(d.k)},${y(lo(d))}`).join(' ')
  const line = (f: (d: typeof a[0]) => number) => a.map((d, i) => `${i ? 'L' : 'M'}${x(d.k)},${y(f(d))}`).join(' ')
  const ticks = Array.from({ length: 5 }, (_, i) => (ymax / 5) * (i + 1))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pan- and core-gene accumulation">
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e5e7eb" /><text x={L - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill="#6b7280">{Math.round(t / 1000)}k</text></g>)}
      <polygon points={band((d) => d.pan_min, (d) => d.pan_max)} fill="#2563eb" opacity="0.15" />
      <polygon points={band((d) => d.core_min, (d) => d.core_max)} fill="#16a34a" opacity="0.15" />
      <path d={line((d) => d.pan_mean)} fill="none" stroke="#2563eb" strokeWidth="2.5" />
      <path d={line((d) => d.core_mean)} fill="none" stroke="#16a34a" strokeWidth="2.5" />
      {a.filter((d) => d.k === 1 || d.k % Math.ceil(a.length / 10) === 0 || d.k === a.length).map((d) =>
        <text key={d.k} x={x(d.k)} y={H - B + 16} fontSize="11" textAnchor="middle" fill="#6b7280">{d.k}</text>)}
      <text x={(W + L) / 2} y={H - 6} fontSize="12" textAnchor="middle" fill="#374151">Number of genomes</text>
      <text x={W - R} y={y(a[a.length - 1].pan_mean) - 8} fontSize="12" textAnchor="end" fill="#2563eb">pan-genes</text>
      <text x={W - R} y={y(a[a.length - 1].core_mean) - 8} fontSize="12" textAnchor="end" fill="#16a34a">core genes</text>
    </svg>
  )
}

function Frequency({ s }: { s: PanSummary }) {
  const f = s.frequency.slice(1)
  const W = 640, H = 220, L = 64, B = 36, T = 10, R = 10
  const ymax = Math.max(...f)
  const bw = (W - L - R) / f.length
  const col = (n: number) => (n >= s.n_genomes ? '#15803d' : n >= s.softcore_min ? '#65a30d' : n >= 2 ? '#d97706' : '#b91c1c')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pan-genes by number of genomes">
      {f.map((v, i) => {
        const h = Math.sqrt(v / ymax) * (H - T - B)
        return <g key={i}><rect x={L + i * bw + 1} y={H - B - h} width={bw - 2} height={h} fill={col(i + 1)}><title>{`${i + 1} genome${i ? 's' : ''}: ${fmt(v)} pan-genes`}</title></rect>
          {(i === 0 || (i + 1) % Math.ceil(f.length / 12) === 0 || i === f.length - 1) && <text x={L + i * bw + bw / 2} y={H - B + 14} fontSize="11" textAnchor="middle" fill="#6b7280">{i + 1}</text>}</g>
      })}
      <text x={(W + L) / 2} y={H - 4} fontSize="12" textAnchor="middle" fill="#374151">Genomes carrying the pan-gene (bar height: square root of count)</text>
    </svg>
  )
}

export default function PangenomePage() {
  const [s, setS] = useState<PanSummary | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { panSummary().then(setS).catch((e) => setErr(String(e))) }, [])
  return (
    <div>
      <PageHero eyebrow="Explore the genome" title="Pangenome"
        subtitle={`Which ${PAN_COMMON} genes are shared by every sequenced genome and which are dispensable: the PGDD 2.0 synteny-based pangenome of ${PAN_LATIN}, read live. Every gene card in this database shows the same presence and absence for one gene.`}
        variant="side" />
      {!PAN_SP && <p>No PGDD pangenome is configured for this species.</p>}
      {err && <p className="text-sm text-red-700">Could not load the pangenome from PGDD 2.0: {err}</p>}
      {s && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[['Genomes', s.n_genomes], ['Genes', s.n_genes], ['Pan-genes', s.pan_genes], ['Core', s.core], [`Soft-core (≥${s.softcore_min})`, s.softcore], ['Shell', s.shell]].map(([k, v]) => (
              <div key={k as string} className="card text-center"><div className="text-2xl font-bold text-wheat-900">{fmt(v as number)}</div><div className="text-xs text-wheat-600">{k}</div></div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card"><h3 className="mb-2 font-semibold">Pan- and core-gene accumulation</h3><Accumulation s={s} />
              <p className="text-xs text-wheat-500">Mean over random genome orders, with the range shaded. A pan-gene curve still rising at the right means more genomes would add more genes.</p></div>
            <div className="card"><h3 className="mb-2 font-semibold">How many genomes carry each pan-gene</h3><Frequency s={s} />
              <p className="text-xs text-wheat-500">{fmt(s.private)} private pan-genes are in one genome only. {s.private_note}.</p></div>
          </div>
          <div className="card overflow-x-auto">
            <h3 className="mb-2 font-semibold">Genomes in the pangenome</h3>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-wheat-600"><th className="py-1">Genome</th><th>PGDD code</th><th className="text-right">Genes</th><th className="text-right">Pan-genes</th><th className="text-right">Private</th></tr></thead>
              <tbody>{s.per_genome.map((g) => (
                <tr key={g.abbr} className="border-t border-wheat-200"><td className="py-1">{g.species}</td><td className="font-mono text-xs">{g.abbr}</td>
                  <td className="text-right">{fmt(g.genes)}</td><td className="text-right">{fmt(g.pan_genes)}</td><td className="text-right">{fmt(g.private)}</td></tr>))}</tbody>
            </table>
          </div>
          <p className="text-sm text-wheat-700">
            Method: {s.method}; {Math.round(s.synteny_share * 100)}% of genes fall in collinear blocks.{' '}
            <a className="inline-flex items-center gap-1 underline" href={PAN_PAGE} target="_blank" rel="noreferrer">Open the full pangenome in PGDD 2.0 (synteny viewer, gene search, pairwise plots) <ExternalLink className="h-3 w-3" /></a>
          </p>
        </div>
      )}
    </div>
  )
}
