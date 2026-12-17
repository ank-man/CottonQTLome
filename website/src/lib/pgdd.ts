// PGDD 2.0 (Plant Genome Duplication Database): companion resource for synteny and gene duplication.
// Upland cotton there is genome "Goshi": TM-1 UTX v2.1 (JGI Gohir) genes on the same coordinates, ids
// Goshi_<Gohir id>.<transcript>. scripts/build_pgdd_links.py stores the transcripts that are not .1.
export const PGDD = 'https://chibba.agtec.uga.edu'
export const PGDD_PARTNERS: [string, string][] = [
  ['Garb', 'G. arboreum (A2, At donor relative)'], ['Gra', 'G. raimondii (D5, Dt donor relative)'],
  ['Gosda', 'G. darwinii (AD5)'], ['Tcac', 'cacao (Theobroma)'],
]
type Table = { suffix: Record<string, number>; missing: string[] }
let t: Table | null = null
let p: Promise<Table> | null = null
export function loadPgdd(): Promise<Table> {
  if (t) return Promise.resolve(t)
  p ??= fetch(`${import.meta.env.BASE_URL}data/genes/pgdd_goshi.json`).then((r) => r.json()).then((j) => (t = j as Table)).catch(() => (t = { suffix: {}, missing: [] }))
  return p
}
export function pgddGeneUrl(id: string): string | null {
  const g = id.trim().replace(/\.\d+$/, '')
  if (!t || !/^Gohir\.[AD]\d\dG\d+$/.test(g) || t.missing.includes(g)) return null
  return `${PGDD}/locus/gene/Goshi_${g}.${t.suffix[g] ?? 1}`
}
export const pgddDotplotUrl = (partner: string) => `${PGDD}/dotplot-app/?sp1=Goshi&sp2=${partner}`
export const pgddRiparianUrl = (partner: string) => `${PGDD}/riparian-app/?sp1=Goshi&sp2=${partner}`
