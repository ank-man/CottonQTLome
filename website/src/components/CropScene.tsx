import { ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'

/** A trait group pinned to the part of the plant where it is measured. x, y: per cent of the drawing. */
export interface SceneLabel { part: string; name: string; traits: string[]; x: number; y: number; side?: 'right'; light?: boolean }
export type Dim = (...parts: string[]) => { opacity: number; transition: string }

/** The drawing with its labels; on small screens the labels become a list under it. */
export default function CropScene({ counts, labels, children, listClass, stage = '' }: {
  counts: Record<string, number>; labels: SceneLabel[]; children: (dim: Dim) => ReactNode; listClass: string; stage?: string
}) {
  const [hot, setHot] = useState<string | null>(null)
  const dim: Dim = (...p) => ({ opacity: hot && !p.includes(hot) ? 0.25 : 1, transition: 'opacity .25s' })
  const total = (t: string[]) => t.reduce((n, k) => n + (counts[k] ?? 0), 0)
  const to = (t: string[]) => `/search?trait=${encodeURIComponent(t[0])}`
  const on = (p: string) => ({ onMouseEnter: () => setHot(p), onMouseLeave: () => setHot(null), onFocus: () => setHot(p), onBlur: () => setHot(null) })
  return (
    <div>
      <div className={`relative mx-auto w-full ${stage}`}>
        {children(dim)}
        <div className="absolute inset-0 hidden lg:block">
          {labels.map((l) => (
            <Link key={l.name} to={to(l.traits)} {...on(l.part)}
              style={l.side ? { right: `${100 - l.x}%`, top: `${l.y}%` } : { left: `${l.x}%`, top: `${l.y}%` }}
              className={`absolute w-44 py-1 leading-tight ${l.side ? 'text-right' : ''} ${l.light ? 'text-white' : 'text-wheat-900'}`}>
              <b className="block font-serif text-2xl tabular-nums">{total(l.traits).toLocaleString()}</b>
              <span className="text-[15px] underline decoration-current/30 underline-offset-4 hover:decoration-current">{l.name}</span>
            </Link>
          ))}
        </div>
      </div>
      <ul className={`grid grid-cols-1 gap-x-6 px-5 py-4 min-[420px]:grid-cols-2 lg:hidden ${listClass}`}>
        {labels.map((l) => (
          <li key={l.name}><Link to={to(l.traits)} className="flex min-h-[48px] items-center justify-between gap-3 border-b border-current/20 py-2"><span>{l.name}</span><b className="tabular-nums">{total(l.traits).toLocaleString()}</b></Link></li>
        ))}
      </ul>
    </div>
  )
}
