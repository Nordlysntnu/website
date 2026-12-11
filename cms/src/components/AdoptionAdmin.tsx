'use client'
// The Cell adoptions list and edit view in the admin (#248).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { DefaultCell, SelectField, useConfig, useField, useForm, useFormFields, useListDrawerContext } from '@payloadcms/ui'
import type { DefaultCellComponentProps, SelectFieldClientComponent } from 'payload'
import {
  ALL_ADOPTIONS_URL, HIDDEN_NOTE, HIDE_WARNING, PAID_ADOPTIONS_URL, diplomaLink, filtersOnStatus, reviewChoices, type ReviewChoice,
} from '../lib/adoption-admin'
import { NAME_REVIEW_OPTIONS } from '../lib/name-review'

const reviewLabel = (value: unknown) => NAME_REVIEW_OPTIONS.find(option => option.value === value)?.label || ''
const buttonText: Record<ReviewChoice, string> = { approved: 'Approve', hidden: 'Hide' }

/** Empty cells stay empty, instead of Payload's "<No Gift for>". */
export function BlankCell(props: DefaultCellComponentProps) {
  const value = props.cellData
  if (value === null || value === undefined || value === '') return null
  return <DefaultCell {...props} />
}

/** Name review in the list, with Approve and Hide for paid adoptions. */
export function NameReviewCell({ cellData, rowData }: DefaultCellComponentProps) {
  const router = useRouter()
  const { config: { routes: { api } } } = useConfig()
  const [value, setValue] = useState(cellData as string | undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => setValue(cellData as string | undefined), [cellData])
  const choices = reviewChoices({ status: rowData?.status as string | undefined, nameReview: value })

  async function choose(next: ReviewChoice) {
    if (saving || (next === 'hidden' && !window.confirm(HIDE_WARNING))) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`${api}/panel-adoptions/${rowData?.id}?depth=0`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nameReview: next }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setValue(next)
      router.refresh()
    } catch {
      setError('Could not save. Reload and try again.')
    } finally {
      setSaving(false)
    }
  }

  return <span className="adoption-review">
    <span className={`editorial-badge adoption-review__state adoption-review__state--${value || 'pending'}`}>{reviewLabel(value)}</span>
    {choices.map(choice => <button key={choice} type="button" disabled={saving}
      className={`adoption-review__button adoption-review__button--${choice}`}
      onClick={(event) => { event.stopPropagation(); void choose(choice) }}>{buttonText[choice]}</button>)}
    {error && <span className="adoption-review__error" role="alert">{error}</span>}
  </span>
}

/** Name review on an adoption: the usual select, with Approve and Hide that save at once. */
export const NameReviewField: SelectFieldClientComponent = (props) => {
  const { value, setValue } = useField<string>({ path: props.path })
  const status = useFormFields(([fields]) => fields.status?.value) as string | undefined
  const { submit } = useForm()
  const [saving, setSaving] = useState(false)
  const choices = reviewChoices({ status, nameReview: value })

  async function choose(next: ReviewChoice) {
    if (saving || (next === 'hidden' && !window.confirm(HIDE_WARNING))) return
    setSaving(true)
    setValue(next)
    try { await submit({ overrides: { nameReview: next } }) } finally { setSaving(false) }
  }

  return <div className="adoption-review-field">
    <SelectField {...props} />
    {choices.length > 0 && <div className="adoption-review__buttons">
      {choices.map(choice => <button key={choice} type="button" disabled={saving}
        className={`adoption-review__button adoption-review__button--${choice}`} onClick={() => void choose(choice)}>
        {buttonText[choice]} and save</button>)}
    </div>}
    {value === 'hidden' && <p className="adoption-review__note">{HIDDEN_NOTE}</p>}
  </div>
}

/** Above the list: paid adoptions are shown by default, with a link to every attempt. */
export function AdoptionListNote() {
  const { isInDrawer } = useListDrawerContext()
  const params = useSearchParams()
  if (isInDrawer) return null
  const ownFilter = filtersOnStatus(`?${params.toString()}`)
  return <aside className="photo-hint adoption-hint" aria-label="Which adoptions are shown">
    {ownFilter
      ? <p>The list follows your status filter.</p>
      : <p><strong>Showing paid adoptions.</strong> Unpaid, cancelled and failed attempts are left out.</p>}
    {ownFilter ? <Link href={PAID_ADOPTIONS_URL}>Show paid adoptions</Link> : <Link href={ALL_ADOPTIONS_URL}>Show all attempts</Link>}
  </aside>
}

/** Sidebar link to the giver's diploma, for paid adoptions with cells. */
export function OpenDiploma({ websiteURL = 'https://www.nordlysntnu.no' }: { websiteURL?: string }) {
  const reference = useFormFields(([fields]) => fields.reference?.value) as string | undefined
  const status = useFormFields(([fields]) => fields.status?.value) as string | undefined
  const kind = useFormFields(([fields]) => fields.kind?.value) as string | undefined
  const link = diplomaLink(websiteURL, { reference, status, kind })
  if (!link) return null
  return <section className="adoption-diploma" aria-label="Diploma">
    <h3 className="editorial-label">Diploma</h3>
    <a className="adoption-diploma__link" href={link} target="_blank" rel="noopener noreferrer">Open diploma</a>
    <p className="adoption-diploma__help">The page the giver gets by email. You can send them this link again.</p>
  </section>
}
