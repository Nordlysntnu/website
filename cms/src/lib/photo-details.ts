import type { FieldHook, PayloadRequest } from 'payload'
import { isEditor } from '../access'
import type { Post } from '../payload-types'
import { descriptionProblem, photoSize, photoUsage, sameDescription, usageText } from './photos'

// Read-only columns for the Photos list (#173). The fields are virtual: nothing is stored.
// They are worked out once per request, and only for signed-in members reading photos directly,
// not for photos loaded inside an article or for the website snapshot.

type HookArgs = Parameters<FieldHook>[0]
const wanted = ({ req, currentDepth }: HookArgs) => isEditor(req) && (currentDepth ?? 1) <= 1

function once<T>(req: PayloadRequest, key: string, load: () => Promise<T>): Promise<T | null> {
  const cache = req.context as Record<string, Promise<T | null> | undefined>
  return cache[key] ??= load().catch((error) => {
    req.payload.logger.error({ err: error, msg: 'Could not work out photo details for the Photos list.' })
    return null
  })
}

/**
 * Titles of the articles that show the photo: every published article, and the drafts the reader
 * may open. Drafts use the reader's own access, so other writers' private drafts stay private.
 */
export const usedInHook: FieldHook = async (args) => {
  if (!wanted(args)) return undefined
  const { req } = args
  const usage = await once(req, 'nordlysPhotoUsage', async () => {
    const select = { title: true, coverImage: true, gallery: true, content: true } as const
    const [drafts, published] = await Promise.all([
      req.payload.find({ collection: 'posts', draft: true, depth: 0, pagination: false, overrideAccess: false, req, select }),
      req.payload.find({ collection: 'posts', draft: false, depth: 0, pagination: false, overrideAccess: true, req, select,
        where: { _status: { equals: 'published' } } }),
    ])
    return photoUsage([...drafts.docs, ...published.docs] as Post[])
  })
  return usage ? usageText(usage.get(args.data?.id)) : undefined
}

/** Flags descriptions that are missing, too general or shared with other photos. '' if it looks fine. */
export const descriptionCheckHook: FieldHook = async (args) => {
  if (!wanted(args)) return undefined
  const photos = await once(args.req, 'nordlysPhotoDescriptions', async () => {
    // Read without this request: the inner read has no user, so these hooks skip it.
    const all = await args.req.payload.find({ collection: 'media', depth: 0, pagination: false, overrideAccess: true, select: { alt: true } })
    const ids = new Map<string, number[]>()
    for (const photo of all.docs) ids.set(sameDescription(photo.alt), [...(ids.get(sameDescription(photo.alt)) ?? []), photo.id])
    return ids
  })
  const alt = args.data?.alt
  const others = (photos?.get(sameDescription(alt)) ?? []).filter((id) => id !== args.data?.id).length
  return descriptionProblem(alt, others)
}

/** The uploader's name instead of their account number. */
export const uploadedByHook: FieldHook = async (args) => {
  if (!wanted(args)) return undefined
  const owner = args.data?.ownerId
  if (typeof owner !== 'number') return 'Not recorded'
  const names = await once(args.req, 'nordlysPhotoOwners', async () => {
    const users = await args.req.payload.find({ collection: 'users', depth: 0, pagination: false, overrideAccess: true,
      req: args.req, select: { name: true } })
    return new Map(users.docs.map((user) => [user.id, user.name]))
  })
  return names ? names.get(owner) || 'Former member' : undefined
}

export const sizeHook: FieldHook = (args) => wanted(args) ? photoSize(args.data ?? {}) : undefined
