import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Network } from 'lucide-react'

/** A parent of a mapping population, and whether the pedigree holds it. */
type Parent = { name: string; node: string | null; found: boolean }
type Links = { crosses: Record<string, { parents: Parent[]; records: number }> }

let cache: Promise<Links> | null = null

function links(): Promise<Links> {
  if (!cache) {
    cache = fetch(`${import.meta.env.BASE_URL}data/cross_links.json`)
      .then((r) => (r.ok ? r.json() : { crosses: {} }))
      .catch(() => ({ crosses: {} }))
  }
  return cache
}

/**
 * The cross a QTL was mapped in. Where the pedigree holds a parent, its name opens that line in
 * the pedigree network; where it holds both, the cross itself opens the two together, which shows
 * how closely related the parents of the mapping population were. A parent the pedigree does not
 * hold is shown as plain text: the compilations cover their own breeding programmes, and much of
 * the mapping literature uses lines they never catalogued.
 */
export function CrossCell({ value }: { value: unknown }) {
  const text = String(value ?? '').trim()
  const [ped, setPed] = useState<Links['crosses']>({})
  useEffect(() => { links().then((l) => setPed(l.crosses || {})) }, [])

  if (!text) return <span className="text-wheat-400">—</span>
  const hit = ped[text]
  if (!hit) return <span>{text}</span>

  const found = hit.parents.filter((p) => p.found && p.node)
  if (!found.length) return <span>{text}</span>

  const both =
    found.length >= 2
      ? `/pedigree?scale=line&view=network&line=${encodeURIComponent(found[0].node!)}&vs=${encodeURIComponent(found[1].node!)}`
      : null

  return (
    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
      {hit.parents.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="text-wheat-400"> × </span>}
          {p.found && p.node ? (
            <Link
              to={`/pedigree?scale=line&view=network&line=${encodeURIComponent(p.node)}`}
              className="underline decoration-dotted underline-offset-2 hover:text-wheat-700"
              title={`Open ${p.node} in the pedigree`}
            >
              {p.name}
            </Link>
          ) : (
            <span>{p.name}</span>
          )}
        </span>
      ))}
      {both && (
        <Link
          to={both}
          title="Show both parents in the pedigree, and how they are related"
          className="ml-0.5 text-wheat-500 hover:text-wheat-700"
        >
          <Network className="inline h-3.5 w-3.5" />
        </Link>
      )}
    </span>
  )
}
