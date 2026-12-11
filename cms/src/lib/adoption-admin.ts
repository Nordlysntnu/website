// The Cell adoptions list in the admin (#248). No server imports: the admin components use this too.
import type { Where } from 'payload'

/** The list shows paid adoptions unless the reviewer filters on status. */
export const PAID_ONLY: Where = { status: { equals: 'paid' } }
export const PAID_ADOPTIONS_URL = '/admin/collections/panel-adoptions'
/** Every attempt, also unpaid, cancelled and failed ones: a status filter turns the default off. */
export const ALL_ADOPTIONS_URL = '/admin/collections/panel-adoptions?where[status][exists]=true'

/** The default list filter, given the parsed query of the list page. */
export function adoptionListFilter(query: unknown): Where | null {
  const where = (query as { where?: unknown } | null | undefined)?.where
  return where && JSON.stringify(where).includes('"status"') ? null : PAID_ONLY
}

/** True when the list page's query filters on status itself. */
export const filtersOnStatus = (search: string) => /(^|[?&])where(%5B|\[)[^=]*status/i.test(search)

export type ReviewChoice = 'approved' | 'hidden'

/** The review buttons a row gets: only paid adoptions whose giver wants the name shown. */
export function reviewChoices(adoption: { status?: string | null; nameReview?: string | null }): ReviewChoice[] {
  if (adoption.status !== 'paid' || !adoption.nameReview || adoption.nameReview === 'none') return []
  return (['approved', 'hidden'] as const).filter(choice => choice !== adoption.nameReview)
}

export const HIDE_WARNING = 'Hide this name? The cells stay adopted without a name. The terms promise the giver the money back, '
  + 'so refund the payment in the Vipps business portal.'
export const HIDDEN_NOTE = 'Hidden. Remember to refund the payment in the Vipps business portal.'

/** The address of a giver's diploma on the website, also used in the diploma email. */
export const diplomaURL = (websiteURL: string, reference: string) =>
  `${websiteURL.replace(/\/+$/, '')}/adopt/diploma?reference=${encodeURIComponent(reference)}`

/** The diploma link for the admin, or null when there is none: unpaid, or an amount without a cell (#240). */
export function diplomaLink(websiteURL: string, adoption: { reference?: string | null; status?: string | null; kind?: string | null }) {
  if (!adoption.reference || adoption.status !== 'paid' || adoption.kind === 'donation') return null
  return diplomaURL(websiteURL, adoption.reference)
}
