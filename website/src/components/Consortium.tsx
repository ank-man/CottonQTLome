const BASE = import.meta.env.BASE_URL
const PORTAL = 'https://chibba.agtec.uga.edu/PlantQTLdb'
const MEMBERS: [string, string][] = [
  ['Wheat', 'https://wheatqtldbv3.org/'],
  ['Soybean', 'https://soybeanqtldb.org/'],
  ['Rice', 'https://ank-man.github.io/RiceQTLdb/'],
  ['Maize', 'https://ramandeepkaur0303.github.io/MaizeQTLdb/'],
  ['Peanut', 'https://gautamsaripalli.github.io/PeanutQTLdb/'],
  ['Sorghum', 'https://chibba.agtec.uga.edu/PlantQTLdb/sorghum/'],
  ['Barley', 'https://chibba.agtec.uga.edu/PlantQTLdb/barley/'],
]

/** States that this database belongs to the PlantQTLdb consortium, with links to the other members. */
export default function Consortium() {
  return (
    <section aria-label="PlantQTLdb consortium" className="border-t border-wheat-200 bg-white px-4 py-8 text-wheat-700 sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-10 gap-y-5">
        <a href={PORTAL} target="_blank" rel="noopener" className="flex-shrink-0 transition hover:opacity-80">
          <img src={`${BASE}images/logos/plantqtldb-logo.png`} alt="PlantQTLdb" width={528} height={160} className="h-14 w-auto" loading="lazy" />
        </a>
        <div className="min-w-0 flex-1 basis-80">
          <p className="text-base font-bold text-wheat-900">CottonQTLome is part of the PlantQTLdb consortium</p>
          <p className="mt-1 max-w-2xl text-sm">Fibre crops stand here beside cereals and legumes, so shared traits such as height and yield can be compared.</p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
          {MEMBERS.map(([c, u]) => (
            <li key={c}><a href={u} target="_blank" rel="noopener" className="inline-block py-1.5 text-green-700 underline underline-offset-4 hover:text-green-900">{c}</a></li>
          ))}
          <li><a href={`${PORTAL}/team`} target="_blank" rel="noopener" className="inline-block py-1.5 text-green-700 underline underline-offset-4 hover:text-green-900">Consortium team</a></li>
        </ul>
      </div>
    </section>
  )
}
