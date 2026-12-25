import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHero from '../components/PageHero'
import AsyncBoundary from '../components/AsyncBoundary'
import { useCSV } from '../lib/useCSV'
import { GWASRecord } from '../lib/types'
import { HUB, useAssemblyIndex } from '../lib/assemblies'

type Row = GWASRecord & { map_chr?: string; map_bp?: string; neg_log10_p?: string }
type Pt = { chr: string; pos: number; x: number; y: number; r: Row }
const CHRS = [...Array.from({ length: 13 }, (_, i) => `A${String(i + 1).padStart(2, '0')}`), ...Array.from({ length: 13 }, (_, i) => `D${String(i + 1).padStart(2, '0')}`)]
// At subgenome gold, Dt green, as on the genome map
const COL: Record<string, [string, string]> = { A: ['#b7791f', '#e0b45a'], D: ['#2f855a', '#7fbf96'] }

export default function ManhattanPage() {
  const { data, loading, error } = useCSV<Row>('gwas.csv')
  const { assemblies } = useAssemblyIndex()
  const nav = useNavigate()
  const [trait, setTrait] = useState('')
  const [species, setSpecies] = useState('')
  const [thr, setThr] = useState(7.3)
  const [hover, setHover] = useState<{ p: Pt; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const [w, setW] = useState(1000)
  const H = 460, L = 56, R = 16, T = 16, B = 44

  const lengths = useMemo(() => assemblies.find((a) => a.key === HUB)?.lengths ?? {}, [assemblies])
  const offsets = useMemo(() => {
    const o: Record<string, number> = {}; let acc = 0
    CHRS.forEach((c) => { o[c] = acc; acc += lengths[c] ?? 0 })
    return { o, total: acc }
  }, [lengths])
  const rows = useMemo(() => data.filter((r) => r.map_chr && CHRS.includes(r.map_chr) && Number(r.map_bp) > 0 && Number(r.neg_log10_p) > 0), [data])
  const traits = useMemo(() => [...new Set(rows.map((r) => r.trait))].sort(), [rows])
  const specs = useMemo(() => [...new Set(rows.map((r) => r.species))].sort(), [rows])
  const pts = useMemo(() => offsets.total ? rows
    .filter((r) => (!trait || r.trait === trait) && (!species || r.species === species))
    .map((r) => ({ chr: r.map_chr!, pos: +r.map_bp!, x: offsets.o[r.map_chr!] + +r.map_bp!, y: +r.neg_log10_p!, r })) : [], [rows, trait, species, offsets])
  const ymax = Math.max(10, Math.ceil(Math.min(60, Math.max(0, ...pts.map((p) => p.y))) + 1))

  useEffect(() => {
    const ro = new ResizeObserver((e) => setW(Math.max(600, e[0].contentRect.width)))
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  const sx = (x: number) => L + (x / (offsets.total || 1)) * (w - L - R)
  const sy = (y: number) => T + (1 - Math.min(y, ymax) / ymax) * (H - T - B)

  useEffect(() => {
    const c = cv.current; if (!c || !offsets.total) return
    const dpr = window.devicePixelRatio || 1
    c.width = w * dpr; c.height = H * dpr; c.style.width = `${w}px`; c.style.height = `${H}px`
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, H)
    g.font = '12px system-ui'; g.fillStyle = '#6b7280'; g.strokeStyle = '#e5e7eb'
    for (let v = 0; v <= ymax; v += ymax > 30 ? 10 : 2) { const y = sy(v); g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(String(v), L - 26, y + 4) }
    g.save(); g.translate(14, (H - B) / 2 + 20); g.rotate(-Math.PI / 2); g.fillText('−log₁₀ P', 0, 0); g.restore()
    CHRS.forEach((ch, i) => {
      const a = sx(offsets.o[ch]), b = sx(offsets.o[ch] + (lengths[ch] ?? 0))
      if (i % 2) { g.fillStyle = '#f9fafb'; g.fillRect(a, T, b - a, H - T - B) }
      g.fillStyle = '#4b5563'; g.textAlign = 'center'; g.fillText(ch, (a + b) / 2, H - B + 18); g.textAlign = 'left'
    })
    g.fillStyle = '#4b5563'; g.textAlign = 'center'; g.fillText(`Chromosome (${HUB.replace(/_/g, ' ')})`, (L + w - R) / 2, H - 6); g.textAlign = 'left'
    pts.forEach((p) => {
      const pair = COL[p.chr[0]], odd = CHRS.indexOf(p.chr) % 2
      g.fillStyle = p.y >= thr ? pair[0] : pair[odd ? 1 : 0]; g.globalAlpha = p.y >= thr ? 0.95 : 0.5
      g.beginPath(); g.arc(sx(p.x), sy(p.y), p.y >= thr ? 3 : 2.2, 0, 6.283); g.fill()
    })
    g.globalAlpha = 1; g.strokeStyle = '#dc2626'; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(L, sy(thr)); g.lineTo(w - R, sy(thr)); g.stroke(); g.setLineDash([])
  }, [pts, w, thr, ymax, offsets, lengths])

  const nearest = (ex: number, ey: number) => {
    let best: Pt | null = null, d = 64
    for (const p of pts) { const dx = sx(p.x) - ex, dy = sy(p.y) - ey, dd = dx * dx + dy * dy; if (dd < d) { d = dd; best = p } }
    return best
  }

  return (
    <div>
      <PageHero eyebrow="Explore" title="Manhattan plot"
        subtitle="Every GWAS association with a P-value, projected onto the TM-1 UTX v2.1 reference. Filter by trait or species; points above the dashed line pass the chosen genome-wide threshold. Hover for details, click to search the region." />
      <AsyncBoundary loading={loading || !offsets.total} error={error}>
        <div className="card mb-4 flex flex-wrap items-end gap-4">
          <label className="block min-w-[16rem]"><span className="mb-1 block text-sm font-semibold">Trait</span>
            <select className="input" value={trait} onChange={(e) => setTrait(e.target.value)}><option value="">All traits</option>{traits.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="block min-w-[14rem]"><span className="mb-1 block text-sm font-semibold">Species</span>
            <select className="input" value={species} onChange={(e) => setSpecies(e.target.value)}><option value="">All species</option>{specs.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-sm font-semibold">Threshold (−log₁₀ P)</span>
            <select className="input" value={thr} onChange={(e) => setThr(+e.target.value)}>{[[7.3, '7.3 (P = 5×10⁻⁸)'], [6, '6'], [5, '5'], [4, '4']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <div className="ml-auto text-sm"><b>{pts.length.toLocaleString()}</b> associations · <b>{pts.filter((p) => p.y >= thr).length.toLocaleString()}</b> above threshold</div>
        </div>
        <div ref={box} className="card relative overflow-hidden p-2">
          <canvas ref={cv} className="cursor-crosshair"
            onMouseMove={(e) => { const b = (e.target as HTMLCanvasElement).getBoundingClientRect(); const p = nearest(e.clientX - b.left, e.clientY - b.top); setHover(p ? { p, x: e.clientX - b.left, y: e.clientY - b.top } : null) }}
            onMouseLeave={() => setHover(null)}
            onClick={() => { if (hover) nav(`/search?q=${encodeURIComponent(hover.p.r.qtl_name || hover.p.r.parameter || hover.p.r.trait)}`) }} />
          {hover && (
            <div className="pointer-events-none absolute z-10 max-w-xs rounded-lg border bg-white p-3 text-xs shadow-lg" style={{ left: Math.min(hover.x + 14, w - 260), top: Math.max(8, hover.y - 10) }}>
              <div className="font-semibold">{hover.p.r.parameter || hover.p.r.trait}</div>
              <div>{hover.p.chr}:{Math.round(hover.p.pos).toLocaleString()} · −log₁₀P = {Number(hover.p.y).toFixed(1)}</div>
              {hover.p.r.qtl_name && <div className="font-mono">{hover.p.r.qtl_name}</div>}
              <div className="mt-1 opacity-70">{hover.p.r.species} · {(hover.p.r.reference || '').slice(0, 80)}</div>
            </div>
          )}
        </div>
        <p className="mt-3 text-xs opacity-70">Each point is a reported association (lead or significant SNP), not a full genome scan. Associations without a projected position are not shown.</p>
      </AsyncBoundary>
    </div>
  )
}
