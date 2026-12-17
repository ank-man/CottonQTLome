import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { PGDD, PGDD_PARTNERS, loadPgdd, pgddDotplotUrl, pgddGeneUrl, pgddRiparianUrl } from '../lib/pgdd'

const logo = `${import.meta.env.BASE_URL}images/logos/pgdd.png`
function usePgdd() {
  const [ready, setReady] = useState(false)
  useEffect(() => { let live = true; loadPgdd().then(() => live && setReady(true)); return () => { live = false } }, [])
  return ready
}

/** Small "PGDD" badge beside a gene id: the gene's locus page in PGDD 2.0. */
export function PgddGeneBadge({ id }: { id: string }) {
  const ready = usePgdd()
  const url = ready ? pgddGeneUrl(id) : null
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
      className="ml-1 inline-flex items-center rounded border border-green-300 bg-green-50 px-1 font-sans text-[10px] font-semibold leading-4 text-green-800 hover:bg-green-100"
      title={`Open ${id} in PGDD 2.0: locus page, duplication type and synteny`}>PGDD</a>
  )
}

/** Locus page plus cotton synteny viewers with the genomes preselected. */
export function PgddLinks({ gene }: { gene?: string }) {
  const ready = usePgdd()
  const url = gene && ready ? pgddGeneUrl(gene) : null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="font-semibold text-wheat-700" title="Plant Genome Duplication Database 2.0">PGDD 2.0:</span>
      {url && <a className="btn px-2 py-0.5 text-xs" href={url} target="_blank" rel="noreferrer" title="Locus page: duplication type, protein and coding sequence">Locus page <ExternalLink className="h-3 w-3" /></a>}
      <span className="text-wheat-600">synteny of upland cotton with</span>
      {PGDD_PARTNERS.map(([code, name]) => (
        <span key={code} className="inline-flex items-center gap-1 rounded border border-wheat-200 px-1.5 py-0.5">
          <span title={name}>{name.split(' (')[0]}</span>
          <a className="underline" href={pgddDotplotUrl(code)} target="_blank" rel="noreferrer">dot plot</a>
          <a className="underline" href={pgddRiparianUrl(code)} target="_blank" rel="noreferrer">riparian</a>
        </span>
      ))}
    </div>
  )
}

/** Promotion block: "band" for the home page, "inline" card for analysis pages. */
export function PgddPromo({ variant = 'inline', context }: { variant?: 'band' | 'inline'; context?: string }) {
  if (variant === 'inline') {
    return (
      <aside className="flex flex-wrap items-center gap-3 rounded-xl border border-green-200 bg-gradient-to-r from-green-50 to-white px-4 py-3 text-sm">
        <img src={logo} alt="PGDD 2.0" className="h-8 w-auto" loading="lazy" />
        <p className="min-w-[16rem] flex-1 text-wheat-800">{context ?? 'Follow a cotton region or gene across related genomes:'} synteny and gene duplication of upland cotton with <i>G. arboreum</i>, <i>G. raimondii</i> and 2,300+ plant genomes in <strong>PGDD 2.0</strong>.</p>
        <a className="btn px-2.5 py-1 text-xs" href={pgddDotplotUrl('Gra')} target="_blank" rel="noreferrer">At/Dt vs <i>G. raimondii</i> dot plot <ExternalLink className="h-3 w-3" /></a>
        <a className="btn-primary px-2.5 py-1 text-xs" href={PGDD} target="_blank" rel="noreferrer">Open PGDD 2.0 <ExternalLink className="h-3 w-3" /></a>
      </aside>
    )
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-green-200 bg-gradient-to-br from-green-50 via-white to-amber-50">
      <div className="grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[auto_1fr_auto]">
        <a href={PGDD} target="_blank" rel="noreferrer" className="justify-self-center"><img src={logo} alt="PGDD 2.0 — Plant Genome Duplication Database" className="h-20 w-auto" loading="lazy" /></a>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-green-700">Companion resource</p>
          <h2 className="mt-1 font-serif text-2xl text-wheat-900">From QTL to synteny with PGDD 2.0</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-wheat-700">
            Every cotton gene in CottonQTLome links to its locus page in the <strong>Plant Genome Duplication Database</strong>:
            duplication type, sequences, and collinear blocks with <i>G. arboreum</i>, <i>G. raimondii</i>, other tetraploid
            cottons and more than 2,300 plant genomes. Use it to compare At and Dt homoeologous regions, trace a QTL to its
            diploid progenitors, or find paralogs of a candidate gene.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {[['Garb', 'G. arboreum'], ['Gra', 'G. raimondii'], ['Tcac', 'cacao']].map(([c, n]) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-white px-2.5 py-1">
                Upland cotton vs <i>{n}</i>:
                <a className="underline" href={pgddDotplotUrl(c)} target="_blank" rel="noreferrer">dot plot</a>
                <a className="underline" href={pgddRiparianUrl(c)} target="_blank" rel="noreferrer">riparian</a>
              </span>
            ))}
          </div>
        </div>
        <a className="btn-primary justify-self-start md:justify-self-end" href={PGDD} target="_blank" rel="noreferrer">Explore PGDD 2.0 <ExternalLink className="h-4 w-4" /></a>
      </div>
    </section>
  )
}
