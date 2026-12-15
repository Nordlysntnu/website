import sharp from 'sharp'

// Partner logos are shown on the light page and, in dark mode, on a white tile (#252). A logo drawn in white,
// made for dark backgrounds, cannot be seen on either, so it is refused on upload.
const WHITE = 235 // luminance (0-255) above which a pixel reads as white
const SHARE = 0.95 // the share of the logo's visible pixels that may not be white

/** Whether a logo (SVG, PNG, JPEG, WebP or AVIF) is all, or almost all, white. */
export async function whiteLogo(data: Buffer) {
  let pixels: Buffer
  try {
    pixels = await sharp(data).resize(200, 200, { fit: 'inside' }).ensureAlpha().raw().toBuffer()
  } catch {
    return false // not a picture sharp can read: Payload's own checks deal with it
  }
  let shown = 0
  let white = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    shown++
    if (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2] > WHITE) white++
  }
  return shown > 0 && white / shown >= SHARE
}
