// Partner logos are published as they were uploaded (no re-encoding), so an SVG must be a plain drawing:
// no scripts, event handlers, embedded documents or links to other files. Payload checks SVG uploads too;
// this stricter check runs on upload and again before a logo is published.
export const PARTNER_LOGO_DIR = 'partner-logos'
export const PARTNER_LOGO_FORMATS: Record<string, string> = {
  'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif',
}
const unsafe = /<script|<foreignObject|<iframe|<embed|<object|<!ENTITY|<!DOCTYPE|\son[a-z]+\s*=|javascript:|@import/i
export function safeSvg(data: Buffer) {
  const text = data.toString('utf8')
  if (!/<svg[\s>]/i.test(text) || unsafe.test(text)) return false
  for (const match of text.matchAll(/href\s*=\s*["']\s*([^"']*)["']/gi)) {
    if (!match[1].startsWith('#') && !/^data:image\/(png|jpeg|webp);base64,/i.test(match[1])) return false
  }
  return !/url\(\s*['"]?\s*(?!#)/i.test(text)
}
