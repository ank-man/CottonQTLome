/**
 * Synteny search: start from a gene in another Gossypium species (or cacao), follow PGDD 2.0
 * collinearity into upland cotton, and see which QTL and GWAS records sit around the matching gene.
 *
 * Upland cotton is an allotetraploid, so one diploid gene usually leads to two regions here, one in
 * the At subgenome and one in Dt. Blocks come live from PGDD 2.0; the QTL overlap is computed from
 * this site's own records on TM-1 UTX v2.1.
 */
import { FormEvent, useMemo, useState } from 'react'
import { ExternalLink, Loader2, Search } from 'lucide-react'
import PageHero from '../components/PageHero'
import { useCSV } from '../lib/useCSV'
import { QTLRecord } from '../lib/types'
import { Gene, genesOn } from '../lib/genes'
import { parsePositionInterval, isPhysicalPosition } from '../lib/map'
import { PGDD, pgddGeneUrl } from '../lib/pgdd'
import { openLocus } from '../components/LocusCard'

/** Gossypium and outgroup genomes in PGDD 2.0 with collinearity to upland cotton (Goshi). */
const GENOMES: [string, string, string][] = [
  ['Gosra', 'G. raimondii (D5, the Dt donor relative)', 'Grai_11G026640.1'],
  ['Gosar', 'G. arboreum (A2, the At donor relative)', 'Garb_11G013080.1'],
  ['Gosba', 'G. barbadense (Pima, AD2)', 'Gobar.A11G126400.1'],
  ['Gosda', 'G. darwinii (AD5)', 'Godar.A11G135200.1'],
  ['Goshe', 'G. herbaceum (A1)', 'Gheraf_11G013630'],
  ['Tcac', 'Cacao (Theobroma cacao)', 'TCM_000001'],
]

const FLANKS = [[250_000, '± 250 kb'], [500_000, '± 500 kb'], [1_000_000, '± 1 Mb'], [2_000_000, '± 2 Mb']] as const

type Block = {
  partner_gene?: string; partner_species_code?: string; partner_species?: string
  chr_b?: string; start_b?: number; end_b?: number; anchors?: number; wgd?: string; relation?: string
}
type Hit = {
  gene: Gene | null; chr: string; partner: string; anchors: number
  records: QTLRecord[]; traits: [string, number][]
}

const mb = (n: number) => `${(n / 1e6).toFixed(2)} Mb`

function span(r: QTLRecord) {
  const bp = Number((r as QTLRecord & { map_bp?: string }).map_bp)
  if (Number.isFinite(bp) && bp > 0) return { start: bp, end: bp }
  if ((r as QTLRecord & { position_unit?: string }).position_unit !== 'bp') return null
  const p = parsePositionInterval(r.position_interval || '')
  if (!isPhysicalPosition(p)) return null
  if (p.start != null && p.end != null) return { start: p.start, end: p.end }
  if (p.point != null) return { start: p.point, end: p.point }
  return null
}

export default function SyntenySearch() {
  const qtl = useCSV<QTLRecord>('qtl.csv')
  const gwas = useCSV<QTLRecord>('gwas.csv')
  const [code, setCode] = useState('Gosra')
  const [gene, setGene] = useState('')
  const [flank, setFlank] = useState<number>(1_000_000)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [asked, setAsked] = useState('')

  const placed = useMemo(
    () => [...qtl.data, ...gwas.data].map((r) => ({ r, s: span(r) })).filter((x) => x.s),
    [qtl.data, gwas.data])

  async function run(e?: FormEvent, override?: [string, string]) {
    e?.preventDefault()
    const [c, g0] = override ?? [code, gene]
    const g = g0.trim().replace(new RegExp(`^${c}_`), '')
    if (!g) return
    if (override) { setCode(c); setGene(g) }
    setBusy(true); setErr(''); setHits(null); setAsked(`${c}_${g}`)
    try {
      let blocks: Block[] | null = null
      for (const id of [`${c}_${g}`, `${c}_${g}.1`, `${c}_${g}.2`]) {
        const r = await fetch(`${PGDD}/api/locus/blocks?gene=${encodeURIComponent(id)}&all=1`)
          .then((x) => x.json()).catch(() => null)
        if (r?.blocks?.length) { blocks = r.blocks as Block[]; setAsked(id); break }
      }
      if (!blocks) {
        setErr(`PGDD 2.0 has no collinear blocks for ${c}_${g}. Check the gene id as PGDD writes it, or try another genome.`)
        return
      }
      const here = blocks.filter((b) => b.partner_species_code === 'Goshi' && b.partner_gene)
      if (!here.length) {
        setErr('The gene is in PGDD 2.0, but no collinear block of upland cotton contains it. PGDD holds no self-collinearity for upland cotton yet, so a Gohir gene cannot be used as the starting point here.')
        return
      }
      // one row per distinct partner gene
      const seen = new Map<string, Block>()
      here.forEach((b) => { if (!seen.has(b.partner_gene!)) seen.set(b.partner_gene!, b) })

      const out: Hit[] = []
      for (const [pg, b] of seen) {
        const bare = pg.replace(/^Goshi_/, '').replace(/\.\d+$/, '')
        const chr = (bare.match(/Gohir\.([AD]\d\d)G/) || [])[1] || b.chr_b || ''
        let gx: Gene | null = null
        if (chr) {
          const all = await genesOn(chr).catch(() => [] as Gene[])
          gx = all.find((x) => x.id === bare) ?? null
        }
        let records: QTLRecord[] = []
        if (gx) {
          const a = Math.max(0, gx.start - flank), z = gx.end + flank
          records = placed.filter((x) => x.r.chromosome === chr && x.s!.start <= z && x.s!.end >= a).map((x) => x.r)
        }
        const t = new Map<string, number>()
        records.forEach((r) => t.set(r.trait, (t.get(r.trait) ?? 0) + 1))
        out.push({
          gene: gx, chr, partner: bare, anchors: b.anchors ?? 0, records,
          traits: [...t.entries()].sort((x, y) => y[1] - x[1]),
        })
      }
      out.sort((a, b) => b.records.length - a.records.length || b.anchors - a.anchors)
      setHits(out)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHero eyebrow="Explore" title="Synteny search"
        subtitle="Start from a gene in G. raimondii, G. arboreum, Pima or cacao and find the matching region of upland cotton through PGDD 2.0 collinearity, then the QTL mapped around it. Upland cotton is an allotetraploid, so one diploid gene usually leads to two regions, one in At and one in Dt." />

      <form onSubmit={run} className="card flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs uppercase tracking-wide text-wheat-500">Genome</span>
          <select className="input w-72" value={code} onChange={(e) => setCode(e.target.value)}>
            {GENOMES.map(([c, label]) => <option key={c} value={c}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs uppercase tracking-wide text-wheat-500">Gene id (as in PGDD 2.0)</span>
          <input className="input w-72" value={gene} onChange={(e) => setGene(e.target.value)} placeholder="Godar.A01G002600.1" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs uppercase tracking-wide text-wheat-500">QTL window</span>
          <select className="input w-36" value={flank} onChange={(e) => setFlank(Number(e.target.value))}>
            {FLANKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Find
        </button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-wheat-600">
          <span>Examples:</span>
          {GENOMES.filter(([, , ex]) => ex).map(([c, label, ex]) => (
            <button key={c} type="button" onClick={() => run(undefined, [c, ex])}
                    className="rounded-full border border-wheat-200 px-2.5 py-1 hover:bg-wheat-100">
              {label.split(' (')[0]}: {ex}
            </button>
          ))}
          <a className="inline-flex items-center gap-1 underline" href={`${PGDD}/locus/search`} target="_blank" rel="noreferrer">
            look up gene ids <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </form>

      {err && <p className="card text-sm text-wheat-700">{err}</p>}

      {hits && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-wheat-900">
            {asked}: {hits.length} upland-cotton {hits.length === 1 ? 'region' : 'regions'}
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {hits.map((h) => (
              <div key={h.partner} className="card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-bold text-wheat-900">
                    {pgddGeneUrl(h.partner)
                      ? <a className="underline" href={pgddGeneUrl(h.partner)!} target="_blank" rel="noreferrer">{h.partner}</a>
                      : h.partner}
                  </h3>
                  <span className="text-xs text-wheat-500">
                    {h.chr}{h.chr.startsWith('A') ? ' · At subgenome' : h.chr.startsWith('D') ? ' · Dt subgenome' : ''}
                    {h.anchors ? ` · ${h.anchors} collinear anchors` : ''}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-wheat-600">
                  {h.gene ? <>{mb(h.gene.start)}–{mb(h.gene.end)}{h.gene.description ? ` · ${h.gene.description}` : ''}</>
                          : 'not found in this assembly’s gene table'}
                </p>
                <p className="mt-2 text-sm text-wheat-800">
                  <strong>{h.records.length}</strong> mapped {h.records.length === 1 ? 'record' : 'records'} within the window
                  {h.traits.length > 0 && <>, mostly {h.traits[0][0].toLowerCase()}</>}
                </p>
                {h.traits.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-wheat-600">
                    {h.traits.slice(0, 5).map(([t, n]) => <li key={t}>{t} · {n}</li>)}
                  </ul>
                )}
                {h.records.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-semibold text-green-700">List them</summary>
                    <div className="mt-1 max-h-48 overflow-y-auto">
                      {h.records.slice(0, 100).map((r) => (
                        <div key={r.id} className="border-b border-wheat-100 py-1 text-xs last:border-0">
                          <button className="font-mono underline" onClick={() => openLocus(r.id)}>{r.id}</button>{' '}
                          {r.trait} <span className="text-wheat-500">{r.reference}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-wheat-500">
            A collinear block means the genes sit in the same order, which is stronger evidence of
            correspondence than sequence similarity alone. A region with QTL in both At and Dt points at a
            homoeologous pair; one with QTL in only one of them is where the two copies have diverged, or
            where nobody has mapped the other yet.
          </p>
        </div>
      )}
    </div>
  )
}
