import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { Menu, Search, X } from 'lucide-react'
import { ExpressionHeatmapHost } from './ExpressionHeatmap'
import { LocusDialogHost } from './LocusCard'
import Consortium from './Consortium'

const BASE = import.meta.env.BASE_URL

// Sections as tabs; every page of the open section stands in the row under them.
const NAV: { title: string; items: [string, string][] }[] = [
  { title: "Explore", items: [["/search", "Advanced search"], ["/genes", "Genes & intervals"], ["/data", "All data tables"], ["/downloads", "Downloads"]] },
  { title: "QTLome", items: [["/data/qtl", "QTL"], ["/data/gwas", "GWAS loci"], ["/manhattan", "Manhattan plot"], ["/data/metaqtl", "Meta-QTL"], ["/data/epistatic", "Epistatic QTL"], ["/data/multi-trait", "Multi-trait QTL"], ["/data/cloned-genes", "Cloned genes"], ["/data/qualitative", "Qualitative loci"], ["/markers", "Markers & primers"]] },
  { title: "Maps", items: [["/map", "Genome map"], ["/linkage-maps", "Linkage maps"]] },
  { title: "Plot your data", items: [["/plot/genome", "QTL & GWAS on a genome"], ["/plot/linkage-map", "Linkage map & QTL (cM)"]] },
  { title: "Analysis", items: [["/hotspots", "Hotspots"], ["/pangenome", "Pangenome"], ["/synteny", "Synteny"], ["/pedigree", "Pedigree"], ["/insights", "Insights"], ["/statistics", "Statistics"], ["/literature", "Literature"]] },
  { title: "About", items: [["/about", "About & sources"], ["/faq", "FAQ & methods"], ["/tutorial", "Tutorial"], ["/credits", "How to cite"], ["/links", "Related resources"], ["/contact", "Contact"]] },
]
const sectionOf = (path: string) => Math.max(0, NAV.findIndex((g) => g.items.some(([to]) => path === to || path.startsWith(to + '/'))))

function TopSearch({ onDone }: { onDone?: () => void }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const go = (e: FormEvent) => { e.preventDefault(); navigate(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search'); setQ(''); onDone?.() }
  return (
    <form onSubmit={go} className="flex h-11 w-full max-w-sm items-center gap-2 rounded-md border border-wheat-300 bg-white px-3 text-wheat-900 focus-within:border-green-600">
      <Search className="h-5 w-5 flex-shrink-0 text-wheat-500" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trait, gene, marker" aria-label="Quick search" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-wheat-500" />
    </form>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  const path = useLocation().pathname
  const [open, setOpen] = useState(false)
  const [sec, setSec] = useState(sectionOf(path))
  useEffect(() => { window.scrollTo(0, 0); setOpen(false); setSec(sectionOf(path)) }, [path])

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 bg-white">
        <div className="flex h-16 items-center gap-3 px-4 sm:gap-6 lg:h-[72px] lg:px-12">
          <Link to="/" aria-label="CottonQTLome home" className="flex-shrink-0"><img src={`${BASE}images/logos/cottonqtlome-logo.png`} alt="CottonQTLome" className="h-11 w-auto object-contain lg:h-[52px]" /></Link>
          <div className="hidden flex-1 justify-center md:flex">{path !== '/' && <TopSearch />}</div>
          
          <a href="https://chibba.agtec.uga.edu/PlantQTLdb" target="_blank" rel="noopener" className="hidden items-center gap-2 text-sm hover:underline xl:flex">
            <img src={`${BASE}images/logos/plantqtldb-mark.png`} alt="" className="h-7 w-auto" /><span>Part of <b>PlantQTLdb</b></span>
          </a>
          <button className="ml-auto grid h-11 w-11 flex-shrink-0 place-items-center md:ml-0 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">{open ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}</button>
        </div>
        <nav aria-label="Main" className="hidden lg:block">
          <div className="flex h-12 items-center gap-7 border-t border-wheat-200 bg-white px-12" role="tablist" aria-label="Sections">
            {NAV.map((g, i) => (
              <button key={g.title} role="tab" aria-selected={i === sec} onClick={() => setSec(i)} onMouseEnter={() => setSec(i)}
                className={`h-full font-serif text-lg ${i === sec ? 'text-[#22375c] underline decoration-[#b2426a] decoration-[3px] underline-offset-[10px]' : 'text-wheat-700 hover:text-wheat-900'}`}>{g.title}</button>
            ))}
          </div>
          <div className="flex min-h-[46px] flex-wrap items-center gap-x-5 bg-[#22375c] px-12" onMouseLeave={() => setSec(sectionOf(path))}>
            {NAV[sec].items.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/data'} className={({ isActive }) => `text-[15px] font-medium rounded-sm px-2.5 py-0.5 ${isActive ? 'bg-white text-[#22375c]' : 'text-white/90 hover:text-white hover:underline underline-offset-4'}`}>{label}</NavLink>
            ))}
          </div>
        </nav>
        {open && (
          <nav aria-label="Menu" className="absolute inset-x-0 top-full h-[calc(100vh-4rem)] overflow-y-auto bg-white px-5 pb-10 pt-3 text-wheat-900 lg:hidden">
            <TopSearch onDone={() => setOpen(false)} />
            {NAV.map((g) => (
              <section key={g.title} className="mt-6"><h2 className="border-b-2 border-wheat-900 pb-1 font-serif text-xl font-bold">{g.title}</h2>
                <ul className="grid grid-cols-2 gap-x-5">{g.items.map(([to, label]) => <li key={to}><Link to={to} onClick={() => setOpen(false)} className="flex min-h-[46px] items-center border-b border-wheat-200 py-1">{label}</Link></li>)}</ul></section>
            ))}
          </nav>
        )}
      </header>

      <div className="flex flex-col overflow-x-clip">
          <main className="w-full min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 2xl:px-14">{children}</main>
          <Consortium />
          <footer className="bg-[#16243d] px-4 py-10 text-sm text-white/85 sm:px-6 lg:px-12">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <span>© {new Date().getFullYear()} CottonQTLome. Developed by the Peng Chee Lab, Cotton Molecular Biology Laboratory, University of Georgia</span>
              <span className="flex flex-wrap gap-5"><Link className="hover:underline" to="/faq">Methods and limits</Link><Link className="hover:underline" to="/credits">How to cite</Link><Link className="hover:underline" to="/contact">Contact</Link><a className="hover:underline" href="mailto:Ankush.Sharma@uga.edu">Webmaster: Ankush Sharma</a><a className="hover:underline" href="https://chibba.agtec.uga.edu" target="_blank" rel="noreferrer">PGDD 2.0</a></span>
            </div>
          </footer>
      </div>
      <ExpressionHeatmapHost /> <LocusDialogHost />
    </div>
  )
}
