/** Photos are stored inline in Firestore documents as JPEG data URLs (Firebase Storage needs the paid
 *  Blaze plan), so they're downscaled and compressed to a byte budget first. */

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')) }
    img.src = url
  })
}

/** Draw (sx, sy, sw, sh) of the image into a w×h canvas and encode it under `budget` characters. */
function encode(img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number, w: number, h: number, budget: number): string | null {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
  for (let q = 0.8; q >= 0.35; q -= 0.08) {
    const out = c.toDataURL('image/jpeg', q)
    if (out.length <= budget) return out
  }
  return null
}

/** Event photo: at most `max` px wide and ~110 KB, so 8 fit in one event document (1 MiB limit). */
export async function shrinkPhoto(file: File, max = 900, budget = 110_000): Promise<string> {
  const img = await load(file)
  for (let m = max; m >= 200; m = Math.round(m * 0.75)) {
    const s = Math.min(1, m / img.width)
    const out = encode(img, 0, 0, img.width, img.height, Math.round(img.width * s), Math.round(img.height * s), budget)
    if (out) return out
  }
  throw new Error('That image is too large')
}

/** Profile photo: centre-cropped square, 256 px, ~40 KB. */
export async function squareAvatar(file: File, size = 256, budget = 40_000): Promise<string> {
  const img = await load(file)
  const side = Math.min(img.width, img.height)
  const out = encode(img, (img.width - side) / 2, (img.height - side) / 2, side, side, size, size, budget)
  if (!out) throw new Error('That image is too large')
  return out
}
