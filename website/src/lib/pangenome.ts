/** PGDD 2.0 species pangenome: synteny-constrained pan-genes (union of MCScanX anchor pairs between all genomes of the species). */
// ---- per-site configuration (the only lines that differ between the PlantQTLome databases) ----
export const PAN_SP: string = 'Gossypium_hirsutum'
export const PAN_COMMON: string = 'Upland cotton'
export const PAN_LATIN: string = 'Gossypium hirsutum'
const PGDD_URL = 'https://chibba.agtec.uga.edu'
// -------------------------------------------------------------------------------------------------
export const PAN_API = `${PGDD_URL}/api/pangenome/genus/${PAN_SP}`
export const PAN_PAGE = `${PGDD_URL}/pangenome/genus/${PAN_SP}`

export interface PanSummary {
  n_genomes: number; n_genes: number; pan_genes: number; core: number; softcore: number; softcore_min: number; shell: number; private: number
  private_note: string; method: string; quality: string; synteny_share: number; genomes: string[]; species: string[]
  frequency: number[]
  accumulation: { k: number; core_mean: number; core_min: number; core_max: number; pan_mean: number; pan_min: number; pan_max: number }[]
  per_genome: { abbr: string; species: string; genes: number; pan_genes: number; core: number; private: number }[]
}
export interface PanGene { id: string; n: number; genes: string[] }

let summary: Promise<PanSummary> | null = null
export function panSummary(): Promise<PanSummary> {
  if (!PAN_SP) return Promise.reject(new Error('no PGDD pangenome for this species'))
  summary ??= fetch(PAN_API).then((r) => { if (!r.ok) throw new Error(`PGDD ${r.status}`); return r.json() })
  return summary
}

/** Pan-gene group of a reference gene: which genomes carry a syntenic copy. */
export async function panGene(gene: string): Promise<{ columns: string[]; row: PanGene | null }> {
  const r = await fetch(`${PAN_API}/gene?q=${encodeURIComponent(gene)}`)
  if (!r.ok) throw new Error(`PGDD ${r.status}`)
  const d = await r.json()
  return { columns: d.columns ?? [], row: (d.rows ?? [])[0] ?? null }
}

/** Core (all genomes), soft-core (>= softcore_min), shell (2+) or private (1). */
export function panClass(n: number, s: Pick<PanSummary, 'n_genomes' | 'softcore_min'>): { label: string; color: string } {
  if (n >= s.n_genomes) return { label: 'core', color: '#15803d' }
  if (n >= s.softcore_min) return { label: 'soft-core', color: '#65a30d' }
  if (n >= 2) return { label: 'shell (dispensable)', color: '#d97706' }
  return { label: 'private', color: '#b91c1c' }
}
