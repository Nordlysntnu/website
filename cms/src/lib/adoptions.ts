import { createHash, randomBytes } from 'node:crypto'
import { HOLD_MINUTES, MAX_PANELS_PER_ORDER, cleanEmail, cleanName, donationProblem, giverColor, priceFor, validPanelSelection } from '../../../src/features/adopt/adopt.mjs'
import type { PaymentMethod, Vipps } from './vipps'
import { nameFlagText, type NameReview } from './name-review'

export type AdoptionStatus = 'pending' | 'authorized' | 'paid' | 'cancelled' | 'failed'
/** How the giver pays: the Vipps app, or a card on the Vipps card page for people without the app (#238). */
export type AdoptionMethod = 'wallet' | 'card'
/**
 * What the giver gives: cells on the car, or an amount of their own choice without a cell (#240). A donation
 * is stored like an adoption with no cells, so payment, status, refunds, name review and the finance sheet
 * work the same; it gets no diploma and no diploma email.
 */
export type AdoptionKind = 'cells' | 'donation'
export type Adoption = {
  id: number | string
  reference: string
  status: AdoptionStatus
  /** Missing on adoptions stored before #240, which are all cells. */
  kind?: AdoptionKind | null
  panels: string[]
  panelCount: number
  amount: number // whole kroner
  displayName?: string | null // the giver, who paid
  giftTo?: string | null // the recipient, when the giver bought the cells as a gift (#204)
  showName?: boolean | null
  nameReview?: NameReview
  nameFlags?: string | null
  email?: string | null
  vippsState?: string | null
  paymentMethod?: AdoptionMethod | null
  expiresAt: string
  paidAt?: string | null
  client?: string | null
}
export type NewAdoption = Omit<Adoption, 'id'>

/** Storage for adoptions; the CMS uses Payload, the tests an in-memory list. */
export interface AdoptionStore {
  /** Paid adoptions, and unpaid ones that still hold their panels. */
  holding(now: Date): Promise<Adoption[]>
  /** Unpaid adoptions whose hold has run out without a final answer. */
  stale(now: Date, limit: number): Promise<Adoption[]>
  byReference(reference: string): Promise<Adoption | null>
  create(data: NewAdoption): Promise<Adoption>
  update(id: Adoption['id'], data: Partial<NewAdoption>): Promise<Adoption>
}

export class AdoptError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

// One checkout at a time, so two buyers cannot hold the same panel. The CMS runs as a single process.
let queue: Promise<unknown> = Promise.resolve()
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.catch(() => undefined)
  return run
}

const MAX_HELD_PER_CLIENT = MAX_PANELS_PER_ORDER
const final: AdoptionStatus[] = ['paid', 'cancelled', 'failed']

/** The name shown on the car and the thank-you list: the recipient's for a gift, otherwise the giver's. */
/** The website with the adopt page and the diplomas. */
export const adoptWebsiteURL = (env: Record<string, string | undefined> = process.env) => env.ADOPT_WEBSITE_URL || 'https://nordlysntnu.no'

export const shownName = (adoption: Pick<Adoption, 'displayName' | 'giftTo'>) => adoption.giftTo || adoption.displayName || null

/**
 * Taken panels for the website: a name only for paid adoptions whose name an administrator approved, and
 * for every paid adoption its giver's colour (#221), the same for all its cells. Held cells have no colour.
 */
export async function publicPanels(store: AdoptionStore, now = new Date()) {
  const taken: { id: string; name: string | null; held: boolean; color: string | null }[] = []
  for (const adoption of await store.holding(now)) {
    const paid = adoption.status === 'paid'
    const approved = adoption.nameReview === 'approved' && adoption.showName !== false
    const name = paid && approved ? shownName(adoption) : null
    const color = paid ? giverColor(adoption.id) : null
    for (const id of adoption.panels) taken.push({ id, name, held: !paid, color })
  }
  return taken
}

export const isDonation = (adoption: Pick<Adoption, 'kind'>) => adoption.kind === 'donation'

/**
 * Paid gifts without a cell (#240) for the thank-you list: one entry each, so the page can count them, with
 * the name only when an administrator approved it and the giver chose to show it. The amounts stay private.
 */
export async function publicDonors(store: AdoptionStore, now = new Date()) {
  return (await store.holding(now))
    .filter(adoption => isDonation(adoption) && adoption.status === 'paid')
    .map(adoption => ({ name: adoption.nameReview === 'approved' && adoption.showName !== false ? adoption.displayName || null : null }))
}

/**
 * What the giver's diploma shows (#200). Only for paid adoptions, and only to someone who has the
 * reference, which Vipps sends back to the giver's browser. The names come from the giver, so they are
 * shown on the diploma even when they are kept off the car or wait for review. A gift (#204) is made out
 * to the recipient, with the giver in `from`.
 */
export function diplomaFor(adoption: Adoption) {
  // A gift without a cell (#240) has no cells to put on a diploma.
  if (adoption.status !== 'paid' || isDonation(adoption)) return null
  const diploma = { name: shownName(adoption) || '', cells: adoption.panels, amount: adoption.amount, paidAt: adoption.paidAt || null }
  return adoption.giftTo ? { ...diploma, from: adoption.displayName || '' } : diploma
}

/** Asks Vipps about one adoption and records the answer. Captures authorized payments. */
export async function syncAdoption(store: AdoptionStore, vipps: Vipps, adoption: Adoption, now = new Date()) {
  if (final.includes(adoption.status)) return adoption
  const amountOre = adoption.amount * 100
  let payment = await vipps.getPayment(adoption.reference)
  if (payment.state === 'AUTHORIZED' && payment.capturedOre < amountOre) {
    try {
      payment = await vipps.capture(adoption.reference, amountOre)
    } catch (error) {
      // Keep the panels held; the next check tries the capture again.
      return store.update(adoption.id, { status: 'authorized', vippsState: payment.state })
    }
  }
  if (payment.capturedOre >= amountOre) {
    return store.update(adoption.id, { status: 'paid', vippsState: payment.state, paidAt: now.toISOString() })
  }
  if (['ABORTED', 'EXPIRED', 'TERMINATED'].includes(payment.state)) {
    return store.update(adoption.id, { status: 'cancelled', vippsState: payment.state })
  }
  if (payment.state === 'CREATED' && new Date(adoption.expiresAt) <= now) {
    await vipps.cancel(adoption.reference).catch(() => undefined)
    return store.update(adoption.id, { status: 'cancelled', vippsState: payment.state })
  }
  return adoption.vippsState === payment.state ? adoption : store.update(adoption.id, { vippsState: payment.state })
}

/** Settles a few adoptions whose hold ran out, so their panels are not given away twice. */
export async function settleStale(store: AdoptionStore, vipps: Vipps, now = new Date(), limit = 5) {
  for (const adoption of await store.stale(now, limit)) {
    await syncAdoption(store, vipps, adoption, now).catch(() => undefined)
  }
}

/** The website sends `method: 'card'` from the card button (#238). Nothing means the Vipps app; anything else is refused. */
export function paymentMethodOf(value: unknown): AdoptionMethod | null {
  if (value === undefined || value === null || value === 'wallet') return 'wallet'
  if (value === 'card') return 'card'
  return null
}

const vippsMethod: Record<AdoptionMethod, PaymentMethod> = { wallet: 'WALLET', card: 'CARD' }

export const clientKey = (ip: string, secret: string) => createHash('sha256').update(`${secret}:${ip}`).digest('hex').slice(0, 32)

export async function startCheckout(options: {
  store: AdoptionStore
  vipps: Vipps
  body: unknown
  client: string
  websiteURL: string
  /** Whether card payment is switched on (VIPPS_CARD, see cardPaymentsOn). */
  cards?: boolean
  now?: Date
}) {
  const { store, vipps, client, websiteURL } = options
  const now = options.now ?? new Date()
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<string, unknown>
  // Cells unless the website says otherwise: an amount of the giver's own choice without a cell (#240).
  const kind = body.kind === undefined || body.kind === null || body.kind === 'cells' ? 'cells' : body.kind === 'donation' ? 'donation' : null
  if (!kind) throw new AdoptError('Invalid request.', 400)
  const donation = kind === 'donation'
  if (donation) {
    // The amount is the giver's own, so the server checks it instead of working out a price.
    const problem = donationProblem(body.amount)
    if (problem) throw new AdoptError(problem, 400)
  } else {
    const problem = validPanelSelection(body.panels)
    if (problem) throw new AdoptError(problem, 400)
  }
  const chosen = donation ? [] : body.panels as string[]
  // The name is required for the accounts (#195). Whether it is shown on the car is the giver's choice.
  const name = cleanName(body.name)
  if (!name) throw new AdoptError('Write your name. We need it for our accounts.', 400)
  const showName = body.showName !== false
  const email = cleanEmail(body.email)
  if (email === null) throw new AdoptError('Check the email address, or leave it empty.', 400)
  // A gift (#204): the recipient's name goes on the diploma and, if shown, on the car. The giver's name
  // stays in the accounts. The website only sends giftTo when the giver ticked "This is a gift". A gift
  // without a cell has no diploma and nothing to show the recipient on, so it is always from the giver.
  const gift = !donation && body.giftTo !== undefined && body.giftTo !== null
  const giftTo = gift ? cleanName(body.giftTo) : null
  if (gift && !giftTo) throw new AdoptError('Write the name of the person the gift is for.', 400)
  const shown = giftTo || name
  const method = paymentMethodOf(body.method)
  if (!method) throw new AdoptError('Choose Vipps or card.', 400)
  if (method === 'card' && !options.cards) throw new AdoptError('Card payment is not available right now. Please use Vipps.', 403)

  const adoption = await exclusive(async () => {
    await settleStale(store, vipps, now)
    if (donation) {
      // Nothing to hold: a gift without a cell only waits for its payment like the others.
      return store.create({
        reference: `nordlys-adopt-${randomBytes(10).toString('hex')}`,
        status: 'pending',
        kind: 'donation',
        panels: [],
        panelCount: 0,
        amount: body.amount as number,
        displayName: name,
        giftTo: null,
        showName,
        nameReview: showName ? 'pending' : 'none',
        nameFlags: showName ? nameFlagText(name) : null,
        email: email || null,
        paymentMethod: method,
        expiresAt: new Date(now.getTime() + HOLD_MINUTES * 60_000).toISOString(),
        client,
      })
    }
    const holding = await store.holding(now)
    const taken = new Set(holding.flatMap(other => other.panels))
    if (chosen.some(id => taken.has(id))) throw new AdoptError('Some of these cells were just taken. Please choose others.', 409)
    const heldByClient = holding.filter(other => other.client === client && other.status !== 'paid')
      .reduce((sum, other) => sum + other.panelCount, 0)
    if (heldByClient + chosen.length > MAX_HELD_PER_CLIENT) {
      throw new AdoptError('You already have cells waiting for payment. Finish or cancel that payment first.', 429)
    }
    const { total } = priceFor(chosen.length)
    return store.create({
      reference: `nordlys-adopt-${randomBytes(10).toString('hex')}`,
      status: 'pending',
      kind: 'cells',
      panels: chosen,
      panelCount: chosen.length,
      amount: total,
      displayName: name,
      giftTo,
      showName,
      // Every name to be shown waits for an administrator first. A name kept off the car needs no review.
      nameReview: showName ? 'pending' : 'none',
      nameFlags: showName ? nameFlagText(shown) : null,
      email: email || null,
      paymentMethod: method,
      expiresAt: new Date(now.getTime() + HOLD_MINUTES * 60_000).toISOString(),
      client,
    })
  })

  try {
    const count = adoption.panelCount
    const { redirectUrl } = await vipps.createPayment({
      reference: adoption.reference,
      amountOre: adoption.amount * 100,
      // Shown in the Vipps app. Adopting is a gift to Nordlys, with the name on the panel as a thank-you.
      description: donation ? 'Gave til Nordlys NTNU' : `Gave til Nordlys NTNU – ${count} solcelle${count === 1 ? '' : 'r'}`,
      returnUrl: `${websiteURL}/adopt?reference=${adoption.reference}`,
      method: vippsMethod[method],
    })
    return { reference: adoption.reference, redirectUrl }
  } catch (error) {
    await store.update(adoption.id, { status: 'failed' })
    throw new AdoptError('Vipps could not start the payment. Please try again in a moment.', 502)
  }
}
