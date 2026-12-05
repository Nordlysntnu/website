import type { Post } from '../payload-types'
import { postPhotoIDs } from './blog'

// Helpers for the Photos list in the CMS (#173). No server imports: the list cells use them too.

/** The description the legacy import gives photos that had none. Screen readers read it aloud. */
export const legacyPhotoAlt = 'Nordlys team photo'

/** Admin link to the photos that still have the imported description. */
export const legacyPhotoAltURL = `/admin/collections/media?where[alt][equals]=${encodeURIComponent(legacyPhotoAlt)}`

export const sameDescription = (value?: string | null) => (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/** Words that say nothing about what is in a photo. */
const generic = new Set(['a', 'an', 'the', 'of', 'our', 'nordlys', 'ntnu', 'team', 'photo', 'photos', 'picture', 'image',
  'img', 'bilde', 'foto', 'teambilde', 'solar', 'car', 'solarcar'])

/**
 * Why a photo description does not help a screen reader user, or '' if it looks fine.
 * `others` is how many other photos have the same description.
 */
export function descriptionProblem(alt: string | null | undefined, others = 0) {
  const text = sameDescription(alt)
  if (!text) return 'No description'
  if (text === sameDescription(legacyPhotoAlt)) return 'Imported text: describe the photo'
  if (/\.(jpe?g|png|webp|heic|gif)$/.test(text) || /^(img|dsc|pxl|photo|image)[\s_-]*\d+/.test(text)) return 'Looks like a file name'
  if (text.split(/[^\p{L}\p{N}]+/u).filter(Boolean).every((word) => generic.has(word))) return 'Too general'
  if (others > 0) return `Same text as ${others} other ${others === 1 ? 'photo' : 'photos'}`
  return ''
}

/** "1.4 MB · 1600 × 1200" for the Size column. */
export function photoSize(photo: { filesize?: number | null; width?: number | null; height?: number | null }) {
  const bytes = photo.filesize
  const size = typeof bytes !== 'number' || !Number.isFinite(bytes) ? '' : bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`
  const dimensions = photo.width && photo.height ? `${photo.width} × ${photo.height}` : ''
  return [size, dimensions].filter(Boolean).join(' · ')
}

/**
 * Article titles per photo ID, for the "Used in" column. Cover, gallery and body photos all count.
 * A post may be listed twice (latest draft and published copy): the first title is used.
 */
export function photoUsage(posts: Pick<Post, 'id' | 'title' | 'coverImage' | 'gallery' | 'content'>[]) {
  const titles = new Map<number, string>()
  const photos = new Map<number, Set<number>>()
  for (const post of posts) {
    if (!titles.has(post.id)) titles.set(post.id, post.title?.trim() || 'Untitled article')
    const ids = photos.get(post.id) ?? new Set<number>()
    postPhotoIDs(post as Post).forEach((id) => ids.add(id))
    photos.set(post.id, ids)
  }
  const usage = new Map<number, string[]>()
  for (const [postID, ids] of photos) for (const id of ids) usage.set(id, [...(usage.get(id) ?? []), titles.get(postID)!])
  for (const list of usage.values()) list.sort((a, b) => a.localeCompare(b, 'en'))
  return usage
}

export const usageText = (titles?: string[]) => titles?.length ? titles.join('; ') : 'Not used in an article'
