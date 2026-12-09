import type { Payload } from 'payload'

// Every paid adoption is sent to the finance group's Google Sheet, which adds a row and emails the
// finance contact (#182; Apps Script in docs/adopt-ledger). The website publisher service calls
// sendLedgerRows every few seconds, so a payment is reported within moments and a failed send is
// retried. The giver's name is sent because the accounts need it (#195), and the email address when
// the giver wrote one, so the finance group can reach them. The sheet is shared only with them.
// The method is 'wallet' (Vipps app) or 'card' (Vipps card page, #238); Code.gs before #238 ignores it.
// The kind is 'cells', or 'donation' for an amount without a cell (#240), which has 0 cells and no cell list;
// Code.gs before #240 ignores it and shows the 0.

export type LedgerConfig = { url: string; secret: string }
export type LedgerRow = { reference: string; paidAt: string; name: string; email: string; amount: number; panelCount: number; panels: string; method: string; kind: string }

/** Both settings, or neither (no ledger yet). Anything in between is a mistake worth stopping for. */
export function ledgerConfig(env: Record<string, string | undefined> = process.env): LedgerConfig | null {
  const url = env.ADOPT_LEDGER_URL?.trim()
  const secret = env.ADOPT_LEDGER_SECRET?.trim()
  if (!url && !secret) return null
  if (!url || !secret) throw new Error('Set both ADOPT_LEDGER_URL and ADOPT_LEDGER_SECRET, or neither.')
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('ADOPT_LEDGER_URL must be the /exec address of the Apps Script web app.')
  if (secret.length < 24) throw new Error('ADOPT_LEDGER_SECRET must be at least 24 characters.')
  return { url, secret }
}

type PaidAdoption = {
  id: number | string; reference: string; paidAt?: string | null; displayName?: string | null; email?: string | null
  amount: number; panelCount: number; panels: unknown; paymentMethod?: string | null; kind?: string | null
}

export function ledgerRow(adoption: PaidAdoption): LedgerRow {
  return {
    reference: adoption.reference,
    paidAt: adoption.paidAt || '',
    name: adoption.displayName || '',
    email: adoption.email || '',
    amount: adoption.amount,
    panelCount: adoption.panelCount,
    panels: Array.isArray(adoption.panels) ? adoption.panels.join(', ') : '',
    method: adoption.paymentMethod || 'wallet',
    kind: adoption.kind || 'cells',
  }
}

/** Sends paid adoptions that are not in the sheet yet, and marks the ones the sheet confirms. */
export async function sendLedgerRows(payload: Payload, config: LedgerConfig | null = ledgerConfig(), fetcher: typeof fetch = fetch, now = new Date()) {
  if (!config) return { sent: 0 }
  const { docs } = await payload.find({ collection: 'panel-adoptions', overrideAccess: true, depth: 0, limit: 20, sort: 'paidAt',
    where: { and: [{ status: { equals: 'paid' } }, { ledgerSentAt: { exists: false } }] } })
  if (!docs.length) return { sent: 0 }
  const adoptions = docs as unknown as PaidAdoption[]
  // Apps Script answers a POST with a redirect to the result, which fetch follows as a GET.
  const response = await fetcher(config.url, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ secret: config.secret, rows: adoptions.map(ledgerRow) }),
  })
  const body = await response.json().catch(() => ({})) as { ok?: boolean; received?: unknown; error?: string }
  if (!response.ok || body.ok !== true || !Array.isArray(body.received)) {
    throw new Error(`The finance sheet answered ${response.status}${body.error ? ': ' + body.error : ''}.`)
  }
  const received = new Set(body.received.map(String))
  let sent = 0
  for (const adoption of adoptions) {
    if (!received.has(adoption.reference)) continue
    await payload.update({ collection: 'panel-adoptions', id: adoption.id, overrideAccess: true, depth: 0, data: { ledgerSentAt: now.toISOString() } })
    sent++
  }
  return { sent }
}
