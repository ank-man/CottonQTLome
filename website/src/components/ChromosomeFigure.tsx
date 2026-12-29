import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dataUrl } from '../lib/dataUrl'

type P = { bin: number; lengths: Record<string, number>; studies: Record<string, number[]> }
type Kind = 'ear' | 'terrace' | 'pods' | 'thread'

/** Independent studies along every chromosome. Each crop draws it as a part of itself. */
export default function ChromosomeFigure({ kind, pairs, region = true }: { kind: Kind; pairs?: [string, string][]; region?: boolean }) {
  const [d, setD] = useState<P | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number; t: string } | null>(null)
  const nav = useNavigate()
  useEffect(() => { fetch(dataUrl('home_profile.json')).then((r) => r.json()).then(setD).catch(() => {}) }, [])
  if (!d) return <div className="h-80" />
  const chr = Object.keys(d.lengths)
  const longest = Math.max(...Object.values(d.lengths))
  const top = Math.max(...chr.flatMap((c) => d.studies[c]))
  const span = (c: string, i: number) => [i * d.bin, Math.min((i + 1) * d.bin, d.lengths[c])] as const
  const cell = (c: string, i: number) => {
    const [a, b] = span(c, i)
    return {
      onClick: () => nav(!region ? `/search?chromosome=${c}` : `/search?q=${encodeURIComponent(`${c}:${a / 1e6}-${+(b / 1e6).toFixed(1)} Mb`)}`),
      onMouseMove: (e: { clientX: number; clientY: number }) => setTip({ x: e.clientX, y: e.clientY, t: `${c}, ${a / 1e6} to ${+(b / 1e6).toFixed(1)} Mb: ${d.studies[c][i]} ${d.studies[c][i] === 1 ? 'study' : 'studies'}` }),
      onMouseLeave: () => setTip(null), className: 'cursor-pointer',
    }
  }
  const W = 1200, L = kind === 'pods' ? 78 : 64, X = (bp: number, w = W - L - 10) => L + (bp / longest) * w
  let H = 0, body = null
  if (kind === 'ear') {
    const row = 38; H = chr.length * row + 24
    const col = (v: number) => { const t = Math.sqrt(v / top); return v === 0 ? '#fff3cf' : t < 0.3 ? '#ffe08a' : t < 0.5 ? '#ffc73a' : t < 0.7 ? '#f0a008' : t < 0.85 ? '#c96a0b' : '#8a3208' }
    body = chr.map((c, r) => <g key={c}><text x={L - 14} y={r * row + 32} textAnchor="end" className="fill-wheat-900" style={{ fontSize: 18, fontWeight: 700 }}>{c}</text>
      {d.studies[c].map((v, i) => { const [a, b] = span(c, i); return <rect key={i} {...cell(c, i)} x={X(a) + 0.8} width={Math.max(2, X(b) - X(a) - 1.6)} y={r * row + 9} height={row - 5} rx={6} fill={col(v)} /> })}</g>)
  } else if (kind === 'terrace') {
    const row = 44; H = chr.length * row + 60
    body = chr.map((c, r) => { const base = 74 + r * row; const pts = d.studies[c].map((v, i) => { const [a, b] = span(c, i); return `${X((a + b) / 2).toFixed(1)} ${(base - (v / top) * 66).toFixed(1)}` }); const end = X(d.lengths[c])
      return <g key={c}><path d={`M${L} ${base}L${pts.join('L')}L${end} ${base}V${base + 10}H${L}Z`} fill={['#0f6b67', '#1f8279', '#3a9a86', '#6bb089'][r % 4]} stroke="#fbf5e2" strokeWidth="2.4" strokeLinejoin="round" />
        <text x={L - 14} y={base + 3} textAnchor="end" className="fill-wheat-900" style={{ fontSize: 18, fontWeight: 700 }}>{c}</text>
        {d.studies[c].map((_, i) => { const [a, b] = span(c, i); return <rect key={i} {...cell(c, i)} x={X(a)} width={X(b) - X(a)} y={base - 34} height={row} fill="transparent" /> })}</g> })
  } else if (kind === 'pods') {
    const half = Math.ceil(chr.length / 2), row = 54, w = W / 2 - L - 40; H = half * row + 8
    body = chr.map((c, k) => { const ox = k < half ? 0 : W / 2 + 8, y = (k % half) * row + 30; const xx = (bp: number) => ox + L + (bp / longest) * w
      return <g key={c}><text x={ox + L - 18} y={y + 6} textAnchor="end" className="fill-wheat-900" style={{ fontSize: 16, fontWeight: 700 }}>{c}</text>
        <path d={`M${ox + L - 10} ${y}Q${ox + L} ${y - 21} ${ox + L + 20} ${y - 20}H${xx(d.lengths[c])}Q${xx(d.lengths[c]) + 16} ${y - 16} ${xx(d.lengths[c]) + 22} ${y + 3}Q${xx(d.lengths[c]) + 8} ${y + 20} ${xx(d.lengths[c]) - 8} ${y + 20}H${ox + L + 16}Q${ox + L} ${y + 18} ${ox + L - 10} ${y}Z`} fill="#c9dc9f" />
        {d.studies[c].map((v, i) => { const [a, b] = span(c, i); return <g key={i} {...cell(c, i)}><rect x={xx(a)} width={xx(b) - xx(a)} y={y - 20} height="40" fill="transparent" /><circle cx={(xx(a) + xx(b)) / 2} cy={y} r={v ? 2 + (v / top) * 15 : 1.4} fill={v / top > 0.45 ? '#5b2f91' : '#f3d36b'} stroke={v / top > 0.45 ? '#3d1d66' : '#a68425'} strokeWidth=".8" /></g> })}</g> })
  } else {
    const list = pairs ?? []; const row = 62, mid = W / 2, w = mid - 60; H = list.length * row + 46
    const half = (c: string, r: number, s: 1 | -1) => { const y = 66 + r * row, x = (bp: number) => mid + s * (30 + (bp / longest) * w)
      return (d.studies[c] ?? []).map((v, i) => { const [a, b] = span(c, i); const h = 3 + (v / top) * 50, m = x((a + b) / 2); return <g key={c + i} {...cell(c, i)}><rect x={Math.min(x(a), x(b))} width={Math.abs(x(b) - x(a))} y={y - 34} height="58" fill="transparent" /><path d={`M${m} ${y + h * 0.3}V${y - h * 0.7}`} stroke={v / top > 0.55 ? '#b2426a' : s < 0 ? '#22375c' : '#5b7fb8'} strokeWidth={Math.max(2, Math.abs(x(b) - x(a)) - 1.6)} strokeLinecap="round" /></g> }) }
    body = <><text x={mid - 40} y="18" textAnchor="end" className="fill-wheat-900" style={{ fontSize: 18, fontWeight: 700 }}>A subgenome</text><text x={mid + 40} y="18" className="fill-wheat-900" style={{ fontSize: 18, fontWeight: 700 }}>D subgenome</text>
      {list.map(([a, b], r) => <g key={a}>{half(a, r, -1)}{half(b, r, 1)}<text x={mid} y={66 + r * row + 5} textAnchor="middle" className="fill-wheat-900" style={{ fontSize: 16, fontWeight: 700 }}>{a.replace(/\D+0?/, '')}</text></g>)}</>
  }
  return (
    <div className="overflow-x-auto"><svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[760px]" role="img" aria-label="Number of studies along each chromosome">{body}</svg>
      {tip && <div className="pointer-events-none fixed z-50 rounded bg-wheat-900 px-2.5 py-1.5 text-sm text-white" style={{ left: Math.min(tip.x + 14, window.innerWidth - 260), top: tip.y + 14 }}>{tip.t}</div>}</div>
  )
}
