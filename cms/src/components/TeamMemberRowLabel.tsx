'use client'
import { useRowLabel } from '@payloadcms/ui'

/** Names a membership row in a team project by its role and groups, so a collapsed list stays readable (#174). */
export function TeamMemberRowLabel() {
  const { data, rowNumber } = useRowLabel<{ title?: string | null; groups?: string[] | null }>()
  const groups = (data?.groups ?? []).join(', ')
  const label = [data?.title, groups].filter(Boolean).join(' · ')
  return <span>{String((rowNumber ?? 0) + 1).padStart(2, '0')}{label ? ' · ' + label : ''}</span>
}
