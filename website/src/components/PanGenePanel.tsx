import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { PAN_PAGE, PAN_SP, PanGene, PanSummary, panClass, panGene, panSummary } from '../lib/pangenome'

const short = (g: string) => g.replace(/^[A-Za-z0-9]+_/, '').replace(/\.\d+$/, '')

/** Presence of one reference gene across the cultivar genomes of the PGDD 2.0 species pangenome, read live. */
export default function PanGenePanel({ gene }: { gene: string }) {
  const [st, setSt] = useState<{ s?: PanSummary; cols?: string[]; row?: PanGene | null; err?: string } | null>(null)
  useEffect(() => {
    if (!PAN_SP) return
    let live = true
    setSt(null)
    Promise.all([panSummary(), panGene(gene)])
      .then(([s, g]) => live && setSt({ s, cols: g.columns, row: g.row }))
      .catch((e) => live && setSt({ err: String(e) }))
    return () => { live = false }
  }, [gene])
  if (!PAN_SP) return null
  if (!st) return <p className="text-xs text-wheat-600">Loading pangenome from PGDD 2.0…</p>
  if (st.err || !st.s) return <p className="text-xs text-wheat-500">Pangenome not available ({st.err}).</p>
  const { s, cols = [], row } = st
  if (!row) return <p className="text-xs text-wheat-600">{gene} is not in a pan-gene group of the PGDD 2.0 {PAN_SP.replace('_', ' ')} pangenome ({s.n_genomes} genomes).</p>
  const c = panClass(row.n, s)
  const name = (abbr: string) => s.species[s.genomes.indexOf(abbr)] ?? abbr
  return (
    <div className="rounded-lg border border-wheat-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-wheat-900">
          Pangenome: present in <span style={{ color: c.color }}>{row.n} of {s.n_genomes}</span> genomes
          <span className="ml-2 rounded-full px-2 py-0.5 text-xs font-medium text-white" style={{ background: c.color }}>{c.label}</span>
        </h4>
        <a className="inline-flex items-center gap-1 text-xs underline" href={PAN_PAGE} target="_blank" rel="noreferrer">
          {row.id} in PGDD 2.0 <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-1 text-xs">
        {cols.map((col, i) => {
          const g = (row.genes[i] ?? '').split(',').filter(Boolean)
          return (
            <div key={col} title={g.map(short).join('\n') || 'no syntenic copy'}
                 className={`truncate rounded px-1.5 py-0.5 ${g.length ? 'bg-green-50 text-wheat-800' : 'bg-wheat-100 text-wheat-400 line-through'}`}>
              {name(col).replace(/^\S+ \S+ /, '') || col}{g.length > 1 ? ` ×${g.length}` : ''}
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-[11px] text-wheat-500">Syntenic copies (union of MCScanX anchor pairs) in each genome; hover a genome for its gene IDs. A gene missing from some genomes may be absent, unannotated or outside a collinear block.</p>
    </div>
  )
}
