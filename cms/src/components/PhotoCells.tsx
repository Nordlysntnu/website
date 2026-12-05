'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { DefaultCell, useListDrawerContext } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'
import { legacyPhotoAlt, legacyPhotoAltURL } from '../lib/photos'

/** The photo description, with a warning when it does not help a screen reader user (#173). */
export function PhotoDescriptionCell(props: DefaultCellComponentProps) {
  const check = typeof props.rowData?.descriptionCheck === 'string' ? props.rowData.descriptionCheck : ''
  return <span className="photo-description-cell">
    <DefaultCell {...props} />
    {check && <span className="editorial-badge photo-check">{check}</span>}
  </span>
}

/** Above the Photos list: how many photos still have the imported description, with a filter link. */
export function PhotoDescriptionsHint({ count }: { count: number }) {
  const { isInDrawer } = useListDrawerContext()
  const params = useSearchParams()
  // Not while choosing a photo for an article: the link would leave the article.
  if (isInDrawer || count < 1) return null
  const showing = params.get('where[alt][equals]') === legacyPhotoAlt
  return <aside className="photo-hint" aria-label="Photo descriptions">
    <p><strong>{count} {count === 1 ? 'photo still has' : 'photos still have'} the imported description “{legacyPhotoAlt}”.</strong>{' '}
      Screen readers read it aloud, so open each photo and describe what is in it. Photos marked in the Description column
      share their text with other photos or are too general.</p>
    {showing ? <Link href="/admin/collections/media">Show all photos</Link> : <Link href={legacyPhotoAltURL}>Show these photos →</Link>}
  </aside>
}
