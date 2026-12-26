// URL of a file under public/data. Kept as its own helper so the pedigree viewer, which fetches a
// JSON graph rather than a CSV, builds the same URL as the table loader.
export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}`
}
