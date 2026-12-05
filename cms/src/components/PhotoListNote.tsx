import { headers } from 'next/headers'
import type { ServerProps } from 'payload'
import { isPublisher } from '../access'
import { legacyPhotoAlt } from '../lib/photos'
import { PhotoDescriptionsHint } from './PhotoCells'

/** Publishers can change every photo, so they are asked to fix the imported descriptions (#173). */
export async function PhotoListNote({ payload }: ServerProps) {
  // Re-read the session so the user carries its session id, which the two-factor access rules need.
  const { user } = await payload.auth({ headers: await headers() })
  if (!isPublisher(user)) return null
  const count = await payload.count({ collection: 'media', overrideAccess: false, user, where: { alt: { equals: legacyPhotoAlt } } })
    .then(({ totalDocs }) => totalDocs, () => 0)
  return <PhotoDescriptionsHint count={count} />
}
