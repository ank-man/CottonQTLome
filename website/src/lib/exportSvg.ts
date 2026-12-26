/** Save a drawing on the page as a file: SVG for editing, PNG or JPEG for pasting into a slide.
 *
 *  The clone carries its own font and a white background, because an SVG taken out of the page
 *  loses the stylesheet that was giving it both.
 */
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'

function prepare(svg: SVGSVGElement): { clone: SVGSVGElement; width: number; height: number } {
  const box = svg.viewBox.baseVal
  const width = box && box.width ? box.width : svg.clientWidth || 960
  const height = box && box.height ? box.height : svg.clientHeight || 600
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  clone.setAttribute('width', String(Math.round(width)))
  clone.setAttribute('height', String(Math.round(height)))
  clone.removeAttribute('class')
  clone.removeAttribute('style')
  clone.setAttribute('font-family', FONT)
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  bg.setAttribute('width', '100%')
  bg.setAttribute('height', '100%')
  bg.setAttribute('fill', '#ffffff')
  clone.insertBefore(bg, clone.firstChild)
  return { clone, width, height }
}

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadSVG(svg: SVGSVGElement | null, filename: string) {
  if (!svg) return
  const { clone } = prepare(svg)
  const text = new XMLSerializer().serializeToString(clone)
  save(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${text}`], { type: 'image/svg+xml' }), filename)
}

/** Raster at 2x, so the text is still sharp in a slide or a figure. */
export function downloadRaster(svg: SVGSVGElement | null, filename: string, type: 'image/png' | 'image/jpeg' = 'image/png', scale = 2) {
  if (!svg) return
  const { clone, width, height } = prepare(svg)
  const text = new XMLSerializer().serializeToString(clone)
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
  const img = new Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => { if (blob) save(blob, filename) }, type, type === 'image/jpeg' ? 0.95 : undefined)
  }
  img.src = url
}
