import { useState } from 'react'
import { PgddPromo } from '../components/Pgdd'
import { Link, useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import CottonBranch from '../components/CottonBranch'
import ChromosomeFigure from '../components/ChromosomeFigure'
import { SceneLabel } from '../components/CropScene'
import { useJSON } from '../lib/useJSON'
import { Summary } from '../lib/types'
import { TRAIT_CATEGORIES, TRAIT_COLORS } from '../lib/map'

const SCENE: SceneLabel[] = [
  { part: 'flower', name: 'Flowering and maturity', traits: ['Phenology'], x: 1, y: 5, light: true },
  { part: 'fibre', name: 'Fibre length, strength, micronaire', traits: ['Fiber quality'], x: 99, y: 5, side: 'right', light: true },
  { part: 'stem', name: 'Plant architecture', traits: ['Plant architecture'], x: 1, y: 22, light: true },
  { part: 'boll', name: 'Bolls, lint and yield', traits: ['Yield'], x: 99, y: 19, side: 'right', light: true },
  { part: 'leaf', name: 'Leaf shape and gossypol glands', traits: ['Morphology'], x: 1, y: 38, light: true },
  { part: 'seed', name: 'Seed oil and protein', traits: ['Seed quality'], x: 88, y: 77, side: 'right', light: true },
  { part: 'leaf', name: 'Wilts, nematodes and insects', traits: ['Biotic stress'], x: 1, y: 74, light: true },
  { part: 'leaf', name: 'Drought, heat and salt', traits: ['Abiotic stress'], x: 24, y: 86, light: true },
]

export default function Home() {
  const { data } = useJSON<Summary>('summary.json')
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const c = data?.counts
  const i = data?.insights
  const n = (v?: number) => (v !== undefined ? v.toLocaleString() : '—')

  const contents: [string, number | undefined, string, string][] = [
    ['Linkage QTL', c?.qtl, '/data/qtl', 'interval mapping'],
    ['GWAS loci', c?.gwas_loci, '/data/gwas', `${n(c?.gwas_associations)} associations`],
    ['Meta-QTL', c?.mqtl, '/data/metaqtl', `${n(c?.mqtl_high)} with ≥ 5 studies`],
    ['Epistatic pairs', c?.epistatic, '/data/epistatic', 'two-locus interactions'],
    ['Hotspot regions', c?.hotspots, '/hotspots', 'study-supported'],
    ['Linkage maps', c?.maps, '/linkage-maps', `${n(c?.map_loci)} loci`],
    ['Trait markers', c?.markers, '/markers', `${n(c?.markers_with_primers)} with primers`],
    ['Indexed papers', c?.papers_indexed, '/literature', 'by study type'],
  ]
  const cats = TRAIT_CATEGORIES.filter((t) => !data || data.by_category[t].qtl + data.by_category[t].gwas_loci > 0)
  const maxCat = Math.max(1, ...cats.map((t) => (data ? data.by_category[t].qtl + data.by_category[t].gwas_loci : 1)))

  const sceneCounts = Object.fromEntries(TRAIT_CATEGORIES.map((t) => [t, data ? data.by_category[t].qtl + data.by_category[t].gwas_loci : 0]))
  const below = (<><dl className="grid grid-cols-2 gap-x-6 gap-y-4 xl:grid-cols-[repeat(4,auto)]">
        {([['QTL', c?.qtl, '/data/qtl'], ['GWAS loci', c?.gwas_loci, '/data/gwas'], ['Meta-QTL', c?.mqtl, '/data/metaqtl'], ['Hotspots', c?.hotspots, '/hotspots']] as [string, number | undefined, string][]).map(([l, v, to]) => (
          <Link key={l} to={to} className="group"><dd className="font-serif text-3xl font-bold tabular-nums">{n(v as number)}</dd><dt className="text-[15px] opacity-85 group-hover:underline">{l}</dt></Link>
        ))}
      </dl>
      <p className="flex flex-wrap items-center gap-x-4 text-[15px]"><span className="opacity-80">Try</span>
        {['fiber strength', 'verticillium', 'lint percentage', 'drought', 'NAU1085'].map((t) => <button key={t} onClick={() => navigate(`/search?q=${encodeURIComponent(t)}`)} className="py-1.5 underline decoration-current/40 underline-offset-4 hover:decoration-current">{t}</button>)}
      </p></>)

  return (
    <div className="-mx-4 -mt-6 sm:-mx-6 sm:-mt-8 lg:-mx-10 2xl:-mx-14">
      <section className="crop-hero">
        <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[minmax(0,1fr)_minmax(0,800px)]">
          <div className="bg-[#22375c] text-white px-5 pb-8 pt-10 sm:px-8 lg:bg-transparent lg:px-12 lg:py-0 " >
            <div className="flex flex-col justify-center lg:h-[470px]">
              <h1 className="font-serif text-4xl font-bold leading-[1.06] text-white sm:text-5xl xl:text-[3.7rem]">Cotton loci, boll by boll</h1>
              <p className="mt-4 max-w-xl text-lg text-white/90">{`${n(c ? c.qtl + c.gwas_loci : undefined)} published QTL and GWAS loci from ${n(c?.studies_with_data)} studies. Pick a part of the branch, or search.`}</p>
              <form onSubmit={(e) => { e.preventDefault(); navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search') }} className="mt-6 flex max-w-xl overflow-hidden rounded-md bg-white shadow-[0_2px_0_rgba(0,0,0,.25)]">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trait, gene, marker or region" aria-label="Search CottonQTLome" className="h-14 min-w-0 flex-1 bg-transparent px-4 text-lg text-wheat-900 outline-none" />
                <button type="submit" className="flex w-16 items-center justify-center bg-[#b2426a] text-white" aria-label="Search"><Search className="h-6 w-6" /></button>
              </form>
            </div>
            <div className="hidden flex-col justify-center gap-4 text-white lg:flex lg:h-[250px]">{below}</div>
          </div>
          <CottonBranch counts={sceneCounts} labels={SCENE} />
          <div className="space-y-6 bg-[#16243d] px-5 pb-10 pt-4 text-white sm:px-8 lg:hidden">{below}</div>
        </div>
      </section>
      <div className="mx-auto max-w-[1600px] space-y-14 px-4 py-12 sm:px-8 lg:px-12">
      <section>
        <h2 className="font-serif text-3xl font-bold text-wheat-900">Thirteen chromosome pairs, A against D</h2>
        <p className="mb-6 mt-2 max-w-3xl text-lg text-wheat-600">Upland cotton carries two subgenomes. Each thread is as long as the number of independent studies that mapped a trait to that stretch; the most studied are pink. Select one to open that chromosome.</p>
        <ChromosomeFigure kind="thread" region={false} pairs={Array.from({ length: 13 }, (_, i) => { const x = String(i + 1).padStart(2, '0'); return [`A${x}`, `D${x}`] as [string, string] })} />
      </section>
      {/* contents: one ruled strip across the page */}
      <section className="panel grid grid-cols-2 overflow-hidden sm:grid-cols-4 2xl:grid-cols-8">
        {contents.map(([label, value, to, note]) => (
          <Link key={label} to={to} className="group -mb-px -mr-px border-b border-r border-wheat-200 p-4 transition hover:bg-accent-soft sm:p-5">
            <div className="font-serif text-3xl text-wheat-900 2xl:text-4xl">{n(value)}</div>
            <div className="mt-1 font-medium text-accent group-hover:underline">{label}</div>
            <div className="text-sm text-wheat-500">{note}</div>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="panel p-6">
          <h2 className="font-serif text-2xl text-wheat-900">Trait categories</h2>
          <p className="mt-1 text-sm text-wheat-600">Linkage QTL and GWAS loci per category; select one to search it.</p>
          <div className="mt-4 space-y-2.5">
            {cats.map((t) => {
              const q = data?.by_category[t].qtl ?? 0
              const g = data?.by_category[t].gwas_loci ?? 0
              return (
                <Link key={t} to={`/search?trait=${encodeURIComponent(t)}`} className="group grid grid-cols-[9.5rem_1fr_auto] items-center gap-3 text-[15px]">
                  <span className="text-wheat-900 group-hover:underline">{t}</span>
                  <span className="h-3 bg-wheat-100">
                    <span className="block h-3" style={{ width: `${Math.max(1, ((q + g) / maxCat) * 100)}%`, background: TRAIT_COLORS[t] }} />
                  </span>
                  <span className="w-28 text-right tabular-nums text-wheat-600">{(q + g).toLocaleString()}</span>
                </Link>
              )
            })}
          </div>
        </div>

        <div className="panel p-6">
          <h2 className="font-serif text-2xl text-wheat-900">Findings from the compiled record</h2>
          {i && (
            <ol className="mt-4 space-y-4">
              {[
                [`${(i.subgenome.frac_Dt * 100).toFixed(0)}%`, `of study-level loci lie on the Dt subgenome, which is only ${(i.subgenome.frac_Dt_length * 100).toFixed(0)}% of the genome by length. The parity holds in every trait category.`],
                [`${i.hotspots.n_hotspots}`, `hotspot regions cover ${(i.hotspots.genome_fraction * 100).toFixed(1)}% of the genome and hold ${(i.hotspots.fraction_loci_in_hotspots * 100).toFixed(0)}% of placed loci; most lie near chromosome ends.`],
                [`${n(c?.mqtl_high)}`, `meta-QTL rest on five or more independent studies, out of ${n(c?.mqtl)} computed across ${c?.mqtl_traits} traits.`],
                [`${i.effects.median_pve.toFixed(1)}%`, `is the median phenotypic variance explained by a linkage QTL; only ${(i.effects.frac_ge10 * 100).toFixed(0)}% explain 10% or more.`],
              ].map(([big, text]) => (
                <li key={text} className="grid grid-cols-[6.5rem_1fr] items-baseline gap-4 border-b border-wheat-200 pb-4 last:border-0 last:pb-0">
                  <span className="text-right font-serif text-3xl text-accent">{big}</span>
                  <span className="leading-relaxed text-wheat-800">{text}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-sm"><Link className="underline" to="/insights">All findings, with tests and figures</Link></p>
        </div>
      </section>

      <PgddPromo variant="band" />

      <section className="panel p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl text-wheat-900">Where the loci are</h2>
          <Link className="text-sm underline" to="/hotspots">Explore hotspots interactively</Link>
        </div>
        <p className="mt-1 text-sm text-wheat-600">Independent studies reporting a locus in each 2-Mb window across the 26 chromosomes; the dashed line is the hotspot threshold.</p>
        <img
          src={`${import.meta.env.BASE_URL}figures/fig3_genomewide_hotspots.png`}
          alt="Number of independent studies per 2-Mb window across the 26 cotton chromosomes, with the hotspot threshold"
          loading="lazy"
          className="mt-4 w-full"
        />
      </section>

      <section className="border-t border-wheat-300 pt-4 text-sm leading-relaxed text-wheat-700">
        <strong className="text-wheat-900">Reliability.</strong> Records marked <span className="badge">database</span> were curated or computed by the
        source databases. Records marked <span className="badge">auto-extracted</span> were parsed automatically from tables in papers
        and have not been reviewed by a person; use them to find the paper, then confirm the values there.{' '}
        <Link className="underline" to="/faq">Methods and limits</Link>.
      </section>
      </div>
    </div>
  )
}
