import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { getPayload, handleEndpoints } from 'payload'
import { PANELS, priceFor } from '../../src/features/adopt/adopt.mjs'
import { giverColor } from '../../src/features/adopt/adopt.mjs'
import { AdoptError, diplomaFor, publicDonors, publicPanels, startCheckout, syncAdoption, type Adoption, type AdoptionStore, type NewAdoption } from '../src/lib/adoptions'
import { cardPaymentsOn, mockVipps, verifyWebhook, vippsClient, vippsConfig, type PaymentInfo, type PaymentMethod, type Vipps } from '../src/lib/vipps'
import { nameFlags } from '../src/lib/name-review'
import { adoptionListFilter, diplomaLink, filtersOnStatus, reviewChoices } from '../src/lib/adoption-admin'

const ids = (count: number, from = 0) => PANELS.slice(from, from + count).map(panel => panel.id)

function memoryStore() {
  const rows: Adoption[] = []
  let next = 1
  const store: AdoptionStore = {
    async holding(now) {
      return rows.filter(row => row.status === 'paid' || row.status === 'authorized' || (row.status === 'pending' && new Date(row.expiresAt) > now))
    },
    async stale(now, limit) {
      return rows.filter(row => row.status === 'pending' && new Date(row.expiresAt) <= now).slice(0, limit)
    },
    async byReference(reference) { return rows.find(row => row.reference === reference) ?? null },
    async create(data: NewAdoption) { const row = { ...data, id: next++ }; rows.push(row); return { ...row } },
    async update(id, data) { const row = rows.find(other => other.id === id)!; Object.assign(row, data); return { ...row } },
  }
  return { store, rows }
}

// A Vipps stand-in whose answers the test controls.
function scriptedVipps(state: PaymentInfo['state']) {
  const calls: string[] = []
  const vipps: Vipps & { state: string; description?: string; method?: PaymentMethod } = {
    state,
    async createPayment({ returnUrl, description, method }) { calls.push('create'); vipps.description = description; vipps.method = method; return { redirectUrl: 'https://vipps.example/pay?return=' + encodeURIComponent(returnUrl) } },
    async getPayment() { calls.push('get'); return { state: vipps.state, authorizedOre: 0, capturedOre: 0 } },
    async capture(_reference, amountOre) { calls.push('capture'); return { state: 'AUTHORIZED', authorizedOre: amountOre, capturedOre: amountOre } },
    async cancel() { calls.push('cancel') },
  }
  return { vipps, calls }
}

const checkout = (store: AdoptionStore, vipps: Vipps, body: unknown, client = 'client-a', now?: Date, cards = true) =>
  startCheckout({ store, vipps, body, client, websiteURL: 'https://nordlysntnu.no', now, cards })

test('Vipps settings: closed without VIPPS_ENV, mock never in production, keys required', () => {
  assert.equal(vippsConfig({}), null)
  assert.deepEqual(vippsConfig({ VIPPS_ENV: 'mock' }), { mode: 'mock' })
  assert.throws(() => vippsConfig({ VIPPS_ENV: 'mock', CMS_ENV: 'production' }), /local testing/)
  assert.throws(() => vippsConfig({ VIPPS_ENV: 'test' }), /VIPPS_CLIENT_ID/)
  assert.throws(() => vippsConfig({ VIPPS_ENV: 'live' }), /test, production or mock/)
  const keys = { VIPPS_CLIENT_ID: 'id', VIPPS_CLIENT_SECRET: 'secret', VIPPS_SUBSCRIPTION_KEY: 'sub', VIPPS_MSN: '123456' }
  assert.equal((vippsConfig({ VIPPS_ENV: 'test', ...keys }) as { baseURL: string }).baseURL, 'https://apitest.vipps.no')
  assert.equal((vippsConfig({ VIPPS_ENV: 'production', ...keys }) as { baseURL: string }).baseURL, 'https://api.vipps.no')
})

test('card payment (#238) is on unless VIPPS_CARD is off, and off in the Vipps test environment', () => {
  const keys = { VIPPS_CLIENT_ID: 'id', VIPPS_CLIENT_SECRET: 'secret', VIPPS_SUBSCRIPTION_KEY: 'sub', VIPPS_MSN: '123456' }
  const production = vippsConfig({ VIPPS_ENV: 'production', ...keys })
  const testEnv = vippsConfig({ VIPPS_ENV: 'test', ...keys })
  assert.equal(cardPaymentsOn(null, {}), false, 'no card while adoption is closed')
  assert.equal(cardPaymentsOn(production, {}), true)
  assert.equal(cardPaymentsOn({ mode: 'mock' }, {}), true)
  for (const off of ['off', 'OFF', 'false', '0', ' off ']) assert.equal(cardPaymentsOn(production, { VIPPS_CARD: off }), false, off)
  assert.equal(cardPaymentsOn(testEnv, {}), false, 'the Vipps test environment has no card page')
  assert.equal(cardPaymentsOn(testEnv, { VIPPS_CARD: 'on' }), true)
})

test('the Vipps client sends the documented headers and bodies and reuses its token', async () => {
  const requests: { url: string; init: RequestInit }[] = []
  const fakeFetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, init })
    if (url.endsWith('/accesstoken/get')) return new Response(JSON.stringify({ access_token: 'token-1', expires_in: 3600 }))
    if (url.endsWith('/capture')) return new Response(JSON.stringify({ state: 'AUTHORIZED', aggregate: { capturedAmount: { currency: 'NOK', value: 69900 } } }))
    if (init.method === 'GET') return new Response(JSON.stringify({ state: 'AUTHORIZED', aggregate: { authorizedAmount: { currency: 'NOK', value: 69900 }, capturedAmount: { currency: 'NOK', value: 0 } } }))
    return new Response(JSON.stringify({ redirectUrl: 'https://apitest.vipps.no/redirect', reference: 'r' }))
  }) as typeof fetch
  const client = vippsClient({ mode: 'test', baseURL: 'https://apitest.vipps.no', clientId: 'id', clientSecret: 'secret', subscriptionKey: 'sub', msn: '123456' }, fakeFetch)

  const created = await client.createPayment({ reference: 'nordlys-adopt-0123456789abcdef0123', amountOre: 69900, description: 'Adopt 10 solar panels', returnUrl: 'https://nordlysntnu.no/adopt?reference=x' })
  assert.equal(created.redirectUrl, 'https://apitest.vipps.no/redirect')
  assert.deepEqual(await client.getPayment('nordlys-adopt-0123456789abcdef0123'), { state: 'AUTHORIZED', authorizedOre: 69900, capturedOre: 0 })
  assert.equal((await client.capture('nordlys-adopt-0123456789abcdef0123', 69900)).capturedOre, 69900)

  const token = requests.filter(request => request.url.endsWith('/accesstoken/get'))
  assert.equal(token.length, 1, 'the token is reused')
  const tokenHeaders = token[0].init.headers as Record<string, string>
  assert.equal(tokenHeaders.client_id, 'id')
  assert.equal(tokenHeaders.client_secret, 'secret')
  assert.equal(tokenHeaders['Ocp-Apim-Subscription-Key'], 'sub')
  assert.equal(tokenHeaders['Merchant-Serial-Number'], '123456')

  const create = requests.find(request => request.url.endsWith('/epayment/v1/payments'))!
  const createHeaders = create.init.headers as Record<string, string>
  assert.equal(createHeaders.Authorization, 'Bearer token-1')
  assert.equal(createHeaders['Idempotency-Key'], 'create-nordlys-adopt-0123456789abcdef0123')
  assert.deepEqual(JSON.parse(String(create.init.body)), {
    amount: { currency: 'NOK', value: 69900 }, paymentMethod: { type: 'WALLET' },
    reference: 'nordlys-adopt-0123456789abcdef0123', paymentDescription: 'Adopt 10 solar panels',
    returnUrl: 'https://nordlysntnu.no/adopt?reference=x', userFlow: 'WEB_REDIRECT',
  })
  const capture = requests.find(request => request.url.endsWith('/capture'))!
  assert.deepEqual(JSON.parse(String(capture.init.body)), { modificationAmount: { currency: 'NOK', value: 69900 } })

  // Card (#238): the same request with paymentMethod CARD, which sends the buyer to the Vipps card page.
  await client.createPayment({ reference: 'nordlys-adopt-card56789abcdef0123', amountOre: 10000, description: 'Card', returnUrl: 'https://nordlysntnu.no/adopt?reference=y', method: 'CARD' })
  const card = JSON.parse(String(requests.at(-1)!.init.body))
  assert.deepEqual(card.paymentMethod, { type: 'CARD' })
  assert.equal(card.userFlow, 'WEB_REDIRECT')
})

test('webhook signatures are checked against the body, path, host and date', () => {
  const secret = 'webhook-secret'
  const rawBody = JSON.stringify({ reference: 'nordlys-adopt-x', name: 'AUTHORIZED' })
  const date = 'Thu, 13 Nov 2026 10:00:00 GMT'
  const hash = createHash('sha256').update(rawBody).digest('base64')
  const signature = createHmac('sha256', secret).update(`POST\n/api/adopt/webhook\n${date};cms.nordlysntnu.no;${hash}`).digest('base64')
  const headers = new Headers({ 'x-ms-date': date, 'x-ms-content-sha256': hash,
    authorization: `HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature=${signature}` })
  const check = (overrides: Partial<Parameters<typeof verifyWebhook>[0]>) =>
    verifyWebhook({ secret, rawBody, pathAndQuery: '/api/adopt/webhook', host: 'cms.nordlysntnu.no', headers, ...overrides })
  assert.equal(check({}), true)
  assert.equal(check({ rawBody: rawBody.replace('AUTHORIZED', 'CAPTURED') }), false)
  assert.equal(check({ secret: 'other' }), false)
  assert.equal(check({ host: 'evil.example' }), false)
  assert.equal(check({ headers: new Headers() }), false)
})

test('checkout holds the panels, sets the price on the server and captures after approval', async () => {
  const { store, rows } = memoryStore()
  const { vipps, calls } = scriptedVipps('CREATED')
  const result = await checkout(store, vipps, { panels: ids(10), name: '  Ola\u0000 Nordmann ', email: ' ola@example.com ', price: 1 })
  assert.match(result.reference, /^nordlys-adopt-[0-9a-f]{20}$/)
  assert.match(result.redirectUrl, /return=https%3A%2F%2Fnordlysntnu\.no%2Fadopt%3Freference%3Dnordlys-adopt-/)
  assert.equal(rows[0].amount, priceFor(10).total)
  assert.equal(rows[0].amount, 700)
  assert.equal(rows[0].displayName, 'Ola Nordmann')
  assert.equal(rows[0].nameReview, 'pending', 'every name waits for review')
  assert.equal(rows[0].nameFlags, null, 'an ordinary name is not marked')
  assert.equal(rows[0].email, 'ola@example.com')
  assert.equal(vipps.description, 'Gave til Nordlys NTNU – 10 solceller', 'Vipps shows the payment as a gift')

  let taken = await publicPanels(store)
  assert.equal(taken.length, 10)
  assert.ok(taken.every(panel => panel.held && panel.name === null), 'unpaid panels are held without a name')
  assert.ok(taken.every(panel => panel.color === null), 'held panels have no colour yet')
  await assert.rejects(checkout(store, vipps, { panels: [ids(10)[3]], name: 'Kari' }, 'client-b'), (error: AdoptError) => error.status === 409)

  vipps.state = 'AUTHORIZED'
  assert.equal(diplomaFor(rows[0]), null, 'no diploma before the payment is done')
  const paid = await syncAdoption(store, vipps, rows[0])
  assert.deepEqual(diplomaFor(paid), { name: 'Ola Nordmann', cells: ids(10), amount: 700, paidAt: paid.paidAt })
  assert.equal(paid.status, 'paid')
  assert.deepEqual(calls, ['create', 'get', 'capture'])
  taken = await publicPanels(store)
  assert.ok(taken.every(panel => !panel.held && panel.name === null), 'a paid adoption shows no name before review')
  assert.ok(taken.every(panel => panel.color === giverColor(rows[0].id)), 'every cell of a paid adoption has the colour of its giver (#221)')
  await store.update(rows[0].id, { nameReview: 'hidden' })
  assert.ok((await publicPanels(store)).every(panel => panel.name === null), 'a hidden name stays off the page')
  await store.update(rows[0].id, { nameReview: 'approved' })
  taken = await publicPanels(store)
  assert.ok(taken.every(panel => !panel.held && panel.name === 'Ola Nordmann'))
  assert.ok(!JSON.stringify(taken).includes('ola@example.com'), 'the email is never public')
  assert.equal(await syncAdoption(store, vipps, paid).then(row => row.status), 'paid', 'a paid adoption is final')
  assert.equal(calls.length, 3)
})

test('names that look like a company, a link or a rude word are marked for the reviewer', async () => {
  for (const name of ['Ola Nordmann', 'Kari Thoresen', 'Nazir Ahmed', 'Familien Ås', 'Faggruppen elkraft', 'Åse og Jon', 'Klasse 3B']) {
    assert.deepEqual(nameFlags(name), [], name)
  }
  assert.deepEqual(nameFlags('Org 931575953'), ['Company?', 'Link or contact details'], 'an organisation number')
  for (const name of ['Nordmann Bygg AS', 'Equinor ASA', 'Acme Ltd', 'Hansen Holding', 'Brand™']) {
    assert.deepEqual(nameFlags(name), ['Company?'], name)
  }
  for (const name of ['www.example.no', 'Ola Nordmann.com', 'ola@example.com', 'Ring 987 65 432']) {
    assert.deepEqual(nameFlags(name), ['Link or contact details'], name)
  }
  for (const name of ['F4en heller', 'shit happens', 'Jævla bil', 'Kiss my ass']) {
    assert.deepEqual(nameFlags(name), ['Rude word?'], name)
  }
  assert.deepEqual(nameFlags('Faen AS'), ['Company?', 'Rude word?'])

  const { store, rows } = memoryStore()
  const { vipps } = scriptedVipps('CREATED')
  await checkout(store, vipps, { panels: ids(1), name: 'Faen AS', showName: false })
  await checkout(store, vipps, { panels: ids(1, 1), name: 'Bygg AS' }, 'client-b')
  assert.deepEqual([rows[0].displayName, rows[0].showName, rows[0].nameReview, rows[0].nameFlags], ['Faen AS', false, 'none', null],
    'a name kept off the car is stored for the accounts but has nothing to review')
  assert.deepEqual([rows[1].showName, rows[1].nameReview, rows[1].nameFlags], [true, 'pending', 'Company?'])

  // Even if someone approves it by mistake, a name the giver kept off the car stays off the page.
  await store.update(rows[0].id, { status: 'paid', nameReview: 'approved' })
  assert.ok((await publicPanels(store)).filter(panel => panel.id === ids(1)[0]).every(panel => panel.name === null))
})

test('a gift shows the recipient on the car and the diploma, and keeps the giver in the accounts (#204)', async () => {
  const { ledgerRow } = await import('../src/lib/adoption-ledger')
  const { store, rows } = memoryStore()
  const { vipps } = scriptedVipps('CREATED')
  await checkout(store, vipps, { panels: ids(2), name: 'Kari Nordmann', giftTo: '  Ola\u0000  Bygg AS ', email: 'kari@example.com' })
  assert.deepEqual([rows[0].displayName, rows[0].giftTo, rows[0].nameReview, rows[0].nameFlags], ['Kari Nordmann', 'Ola Bygg AS', 'pending', 'Company?'],
    'the review and its flags are for the recipient, whose name is the one shown')

  vipps.state = 'AUTHORIZED'
  const paid = await syncAdoption(store, vipps, rows[0])
  assert.deepEqual(diplomaFor(paid), { name: 'Ola Bygg AS', from: 'Kari Nordmann', cells: ids(2), amount: 200, paidAt: paid.paidAt })
  assert.ok((await publicPanels(store)).every(panel => panel.name === null), 'the recipient waits for review too')
  await store.update(rows[0].id, { giftTo: 'Ola Nordmann', nameReview: 'approved' })
  assert.ok((await publicPanels(store)).every(panel => panel.name === 'Ola Nordmann'), 'the car shows the recipient')
  const row = ledgerRow(rows[0])
  assert.equal(row.name, 'Kari Nordmann', 'the finance sheet gets the giver who paid')
  assert.ok(!JSON.stringify(row).includes('Ola'), 'and not the recipient')

  // Without giftTo it is an ordinary adoption; a gift kept off the car has nothing to review.
  await checkout(store, vipps, { panels: ids(1, 5), name: 'Kari' }, 'client-b')
  assert.equal(rows[1].giftTo, null)
  assert.equal(diplomaFor({ ...rows[1], status: 'paid' })!.name, 'Kari')
  assert.ok(!('from' in diplomaFor({ ...rows[1], status: 'paid' })!))
  await checkout(store, vipps, { panels: ids(1, 6), name: 'Kari', giftTo: 'Ola', showName: false }, 'client-c')
  assert.deepEqual([rows[2].giftTo, rows[2].nameReview, rows[2].nameFlags], ['Ola', 'none', null])
  for (const giftTo of ['', '  ', ' \u0000 ']) {
    await assert.rejects(checkout(store, vipps, { panels: ids(1, 7), name: 'Kari', giftTo }, 'client-d'),
      (error: AdoptError) => error.status === 400 && /gift is for/.test(error.message), JSON.stringify(giftTo))
  }
})

test('cancelled, expired and failed payments free the panels again', async () => {
  const { store, rows } = memoryStore()
  const { vipps } = scriptedVipps('ABORTED')
  await checkout(store, vipps, { panels: ids(2), name: 'Ola' })
  assert.equal((await syncAdoption(store, vipps, rows[0])).status, 'cancelled')
  assert.equal((await publicPanels(store)).length, 0)

  // Still CREATED after the hold ran out: cancelled at Vipps and freed.
  const start = new Date('2026-11-13T10:00:00Z')
  vipps.state = 'CREATED'
  await checkout(store, vipps, { panels: ids(2), name: 'Ola' }, 'client-a', start)
  const later = new Date(start.getTime() + 16 * 60_000)
  assert.equal((await publicPanels(store, later)).length, 0, 'the hold runs out after 15 minutes')
  assert.equal((await syncAdoption(store, vipps, rows[1], later)).status, 'cancelled')

  // Vipps refuses to start the payment.
  const broken = { ...mockVipps(), createPayment: async () => { throw new Error('down') } }
  await assert.rejects(checkout(store, broken, { panels: ids(1), name: 'Ola' }), (error: AdoptError) => error.status === 502)
  assert.equal(rows[2].status, 'failed')
  assert.equal((await publicPanels(store)).length, 0)
})

test('checkout takes the Vipps app or a card, nothing else, and stores which (#238)', async () => {
  const { store, rows } = memoryStore()
  const { vipps } = scriptedVipps('CREATED')
  await checkout(store, vipps, { panels: ids(1), name: 'Ola' })
  assert.equal(vipps.method, 'WALLET', 'no method means the Vipps app')
  assert.equal(rows[0].paymentMethod, 'wallet')
  await checkout(store, vipps, { panels: ids(1, 1), name: 'Ola', method: 'wallet' })
  assert.equal(vipps.method, 'WALLET')
  await checkout(store, vipps, { panels: ids(1, 2), name: 'Ola', method: 'card' })
  assert.equal(vipps.method, 'CARD')
  assert.equal(rows[2].paymentMethod, 'card')

  for (const method of ['CARD', 'WALLET', 'vipps', 'paypal', '', 1, true, {}, ['card']]) {
    await assert.rejects(checkout(store, vipps, { panels: ids(1, 10), name: 'Ola', method }, 'client-b'),
      (error: AdoptError) => error.status === 400, JSON.stringify(method))
  }
  await assert.rejects(checkout(store, vipps, { panels: ids(1, 10), name: 'Ola', method: 'card' }, 'client-b', undefined, false),
    (error: AdoptError) => error.status === 403, 'card is refused while VIPPS_CARD is off')
  assert.equal(rows.length, 3, 'a refused method holds no cells')
})

test('checkout rejects bad input and limits how many panels one person can hold', async () => {
  const { store } = memoryStore()
  const vipps = mockVipps()
  const name = 'Ola'
  for (const body of [{}, { panels: [], name }, { panels: ['Z99'], name }, { panels: [ids(1)[0], ids(1)[0]], name }, { panels: ids(51), name },
    { panels: ids(1), name, email: 'ola@example' }, { panels: ids(1) }, { panels: ids(1), name: ' \u0000 ' }, null]) {
    await assert.rejects(checkout(store, vipps, body), (error: AdoptError) => error.status === 400, JSON.stringify(body))
  }
  await checkout(store, vipps, { panels: ids(50), name })
  await assert.rejects(checkout(store, vipps, { panels: ids(1, 60), name }), (error: AdoptError) => error.status === 429)
  await checkout(store, vipps, { panels: ids(1, 60), name }, 'client-b')
})

test('a gift of an amount without a cell is checked on the server and holds no cells (#240)', async () => {
  const { store, rows } = memoryStore()
  const { vipps, calls } = scriptedVipps('CREATED')
  const donate = (body: Record<string, unknown>, client = 'client-a', cards = true) => checkout(store, vipps, { kind: 'donation', name: 'Ola', ...body }, client, undefined, cards)

  // Whole kroner from 100 to 20 000, sent as a number. Anything else is refused before Vipps is asked.
  for (const amount of [99, 0, -100, 20001, 1e9, 150.5, 100.0001, '250', '', null, undefined, NaN, Infinity, [250], { amount: 250 }]) {
    await assert.rejects(donate({ amount }), (error: AdoptError) => error.status === 400, String(amount))
  }
  for (const kind of ['gift', 'DONATION', 1, true]) {
    await assert.rejects(checkout(store, vipps, { kind, amount: 250, name: 'Ola' }), (error: AdoptError) => error.status === 400, `kind ${kind}`)
  }
  await assert.rejects(donate({ amount: 250, name: ' ' }), (error: AdoptError) => error.status === 400, 'the name is required')
  await assert.rejects(donate({ amount: 250, method: 'card' }, 'client-a', false), (error: AdoptError) => error.status === 403, 'card follows VIPPS_CARD')
  assert.equal(rows.length, 0)
  assert.deepEqual(calls, [])

  const result = await donate({ amount: 250, email: ' ola@example.com ', panels: ids(5), price: 1, giftTo: 'Kari' })
  assert.match(result.reference, /^nordlys-adopt-[0-9a-f]{20}$/)
  assert.equal(vipps.description, 'Gave til Nordlys NTNU', 'Vipps shows a gift without cells')
  assert.deepEqual([rows[0].kind, rows[0].panels, rows[0].panelCount, rows[0].amount], ['donation', [], 0, 250], 'the amount is the giver\'s, cells sent along are ignored')
  assert.equal(rows[0].giftTo, null, 'a gift without a cell has no recipient')
  assert.deepEqual([rows[0].displayName, rows[0].email, rows[0].nameReview, rows[0].paymentMethod], ['Ola', 'ola@example.com', 'pending', 'wallet'])
  await donate({ amount: 100 })
  await donate({ amount: 20000, method: 'card', showName: false })
  assert.deepEqual(rows.slice(1).map(row => [row.amount, row.paymentMethod, row.nameReview]), [[100, 'wallet', 'pending'], [20000, 'card', 'none']])

  // Many gifts from one person are fine: nothing is held, so the cell limit does not apply.
  await checkout(store, vipps, { panels: ids(50), name: 'Ola' })
  await donate({ amount: 500 })
  assert.deepEqual(await publicPanels(store).then(taken => taken.length), 50, 'gifts without a cell add nothing to the car')

  vipps.state = 'AUTHORIZED'
  const paid = await syncAdoption(store, vipps, rows[0])
  assert.equal(paid.status, 'paid')
  assert.equal(diplomaFor(paid), null, 'no diploma for a gift without a cell')
  assert.deepEqual(await publicDonors(store), [{ name: null }], 'counted, without a name before review')
  await store.update(rows[0].id, { nameReview: 'approved' })
  await syncAdoption(store, vipps, rows[2])
  assert.deepEqual(await publicDonors(store), [{ name: 'Ola' }, { name: null }], 'a name kept private is never shown, even if approved')
  await store.update(rows[2].id, { nameReview: 'approved' })
  assert.deepEqual(await publicDonors(store), [{ name: 'Ola' }, { name: null }])
  assert.ok(!JSON.stringify(await publicDonors(store)).match(/250|20000|example/), 'amounts and emails stay private')
})

test('the adoption endpoints work end to end with the mock Vipps and real Payload', async () => {
  const dataDir = path.resolve('.local/tests/adopt-' + randomUUID())
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  Object.assign(process.env, {
    CMS_ENV: 'local', CMS_URL: 'http://127.0.0.1:3010', NODE_ENV: 'test', VIPPS_ENV: 'mock',
    ADOPT_WEBSITE_URL: 'https://nordlysntnu.no', PAYLOAD_SECRET: randomBytes(48).toString('hex'), CMS_DATA_DIR: dataDir,
    DATABASE_URL: 'file:' + path.join(dataDir, 'cms.db').replaceAll('\\', '/'), CMS_SCHEMA_PUSH: 'false',
  })
  const { default: config } = await import('../src/payload.config')
  const payload = await getPayload({ config })
  payload.logger.level = 'fatal'
  await payload.db.migrate()
  const base = 'http://127.0.0.1:3010'
  const call = (url: string, init: RequestInit = {}, origin = 'https://nordlysntnu.no') =>
    handleEndpoints({ config, path: new URL(url, base).pathname, request: new Request(base + url, { ...init, headers: { Origin: origin, ...init.headers } }) })

  let response = await call('/api/adopt/panels')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://nordlysntnu.no')
  assert.deepEqual(await response.json(), { open: true, gifts: true, card: true, donations: { min: 100, max: 20000 }, taken: [], donors: [] })
  response = await call('/api/adopt/panels', {}, 'https://evil.example')
  assert.equal(response.headers.get('access-control-allow-origin'), null, 'other sites get no CORS access')

  response = await call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels: ids(5), name: 'Kari', email: 'kari@example.com' }) })
  assert.equal(response.status, 201, await response.clone().text())
  const { reference, redirectUrl } = await response.json()
  assert.equal(redirectUrl, `https://nordlysntnu.no/adopt?reference=${reference}`)

  response = await call('/api/adopt/status?reference=' + reference)
  assert.deepEqual(await response.json(), { status: 'paid', panels: ids(5) })
  response = await call('/api/adopt/panels')
  let { taken } = await response.json()
  assert.deepEqual(taken.map((panel: { id: string }) => panel.id), ids(5))
  assert.ok(taken.every((panel: { name: string | null; held: boolean }) => panel.name === null && !panel.held), 'the name waits for review')

  const [order] = (await payload.find({ collection: 'panel-adoptions', overrideAccess: true })).docs
  assert.equal(order.nameReview, 'pending')
  const renamed = await payload.update({ collection: 'panel-adoptions', id: order.id, data: { displayName: 'Kari Bygg AS' }, overrideAccess: true })
  assert.equal(renamed.nameFlags, 'Company?', 'the flags follow an edited name')
  await payload.update({ collection: 'panel-adoptions', id: order.id, data: { displayName: 'Kari', nameReview: 'approved' }, overrideAccess: true })
  ;({ taken } = await (await call('/api/adopt/panels')).json())
  assert.ok(taken.every((panel: { name: string; held: boolean }) => panel.name === 'Kari' && !panel.held))

  const stored = await payload.find({ collection: 'panel-adoptions', overrideAccess: true })
  assert.equal(stored.docs[0].nameFlags, null)
  assert.equal(stored.docs[0].amount, 400)
  assert.equal(stored.docs[0].status, 'paid')
  assert.equal(stored.docs[0].email, 'kari@example.com')

  // The diploma (#200) answers for a paid adoption, and only with what the diploma shows.
  response = await call('/api/adopt/diploma?reference=' + reference)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { name: 'Kari', cells: ids(5), amount: 400, paidAt: stored.docs[0].paidAt })
  response = await call('/api/adopt/diploma?reference=nordlys-adopt-' + '0'.repeat(20))
  assert.equal(response.status, 404, 'an unknown reference has no diploma')
  response = await call('/api/adopt/diploma?reference=x')
  assert.equal(response.status, 404)

  response = await call('/api/panel-adoptions')
  assert.notEqual(response.status, 200, 'anonymous visitors cannot list adoptions')
  response = await call('/api/adopt/status?reference=nordlys-adopt-' + '0'.repeat(20))
  assert.equal(response.status, 404)
  response = await call('/api/adopt/webhook', { method: 'POST', body: '{}' })
  assert.equal(response.status, 404, 'the webhook is off in mock mode')

  // The finance sheet (#182) gets the payment once, with the giver's name and email (#195).
  const { sendLedgerRows } = await import('../src/lib/adoption-ledger')
  const ledger = { url: 'https://script.google.com/macros/s/test-deployment/exec', secret: 'x'.repeat(32) }
  const sentBodies: string[] = []
  const sheet = (answer: unknown, status = 200) => (async (_url: string, init: RequestInit) => {
    sentBodies.push(String(init.body))
    return new Response(JSON.stringify(answer), { status })
  }) as typeof fetch
  await assert.rejects(sendLedgerRows(payload, ledger, sheet({ ok: false, error: 'Forbidden' })), /Forbidden/)
  assert.equal((await payload.findByID({ collection: 'panel-adoptions', id: order.id, overrideAccess: true })).ledgerSentAt ?? null, null, 'a refused send is tried again')
  assert.deepEqual(await sendLedgerRows(payload, ledger, sheet({ ok: true, received: [reference] })), { sent: 1 })
  const sent = JSON.parse(sentBodies.at(-1)!)
  assert.equal(sent.secret, ledger.secret)
  assert.deepEqual(sent.rows, [{ reference, paidAt: stored.docs[0].paidAt, name: 'Kari', email: 'kari@example.com', amount: 400, panelCount: 5, panels: ids(5).join(', '), method: 'wallet', kind: 'cells' }])
  assert.ok((await payload.findByID({ collection: 'panel-adoptions', id: order.id, overrideAccess: true })).ledgerSentAt)
  const before = sentBodies.length
  assert.deepEqual(await sendLedgerRows(payload, ledger, sheet({ ok: true, received: [] })), { sent: 0 })
  assert.equal(sentBodies.length, before, 'nothing is sent again once the sheet has it')

  // A gift (#204): stored with both names, the diploma and the thank-you box name the recipient, and the
  // finance sheet gets the giver who paid.
  response = await call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels: ids(1, 20), name: 'Kari', giftTo: 'Ola Nordmann', showName: true }) })
  assert.equal(response.status, 201, await response.clone().text())
  const gift = (await response.json()).reference
  response = await call('/api/adopt/status?reference=' + gift)
  assert.deepEqual(await response.json(), { status: 'paid', panels: ids(1, 20), giftTo: 'Ola Nordmann' })
  const [giftOrder] = (await payload.find({ collection: 'panel-adoptions', overrideAccess: true, where: { reference: { equals: gift } } })).docs
  assert.deepEqual([giftOrder.displayName, giftOrder.giftTo, giftOrder.nameReview], ['Kari', 'Ola Nordmann', 'pending'])
  response = await call('/api/adopt/diploma?reference=' + gift)
  assert.deepEqual(await response.json(), { name: 'Ola Nordmann', from: 'Kari', cells: ids(1, 20), amount: 100, paidAt: giftOrder.paidAt })
  const flagged = await payload.update({ collection: 'panel-adoptions', id: giftOrder.id, data: { giftTo: 'www.ola.no' }, overrideAccess: true })
  assert.equal(flagged.nameFlags, 'Link or contact details', 'the flags follow an edited recipient')
  await payload.update({ collection: 'panel-adoptions', id: giftOrder.id, data: { giftTo: 'Ola Nordmann', nameReview: 'approved' }, overrideAccess: true })
  ;({ taken } = await (await call('/api/adopt/panels')).json())
  assert.equal(taken.find((panel: { id: string }) => panel.id === ids(1, 20)[0]).name, 'Ola Nordmann')
  assert.deepEqual(await sendLedgerRows(payload, ledger, sheet({ ok: true, received: [gift] })), { sent: 1 })
  assert.deepEqual(JSON.parse(sentBodies.at(-1)!).rows.map((row: { name: string }) => row.name), ['Kari'])

  // Card (#238): the same flow with the mock, stored as card and sent to the finance sheet as card.
  response = await call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels: ids(2, 30), name: 'Kari', method: 'card' }) })
  assert.equal(response.status, 201, await response.clone().text())
  const card = (await response.json()).reference
  response = await call('/api/adopt/status?reference=' + card)
  assert.deepEqual(await response.json(), { status: 'paid', panels: ids(2, 30) })
  const [cardOrder] = (await payload.find({ collection: 'panel-adoptions', overrideAccess: true, where: { reference: { equals: card } } })).docs
  assert.equal(cardOrder.paymentMethod, 'card')
  assert.equal(order.paymentMethod, 'wallet')
  assert.deepEqual(await sendLedgerRows(payload, ledger, sheet({ ok: true, received: [card] })), { sent: 1 })
  assert.deepEqual(JSON.parse(sentBodies.at(-1)!).rows.map((row: { method: string }) => row.method), ['card'])
  response = await call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels: ids(1, 40), name: 'Kari', method: 'paypal' }) })
  assert.equal(response.status, 400)

  // A gift without a cell (#240): the same checkout and status, no cells on the car, no diploma, its own
  // part of the thank-you list, and a finance row with 0 cells. The amount is checked here too.
  // From another address, so these checkouts do not use up the attempts the card checks below need.
  const donate = (body: Record<string, unknown>) => call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Forwarded-For': '192.0.2.40' },
    body: JSON.stringify({ kind: 'donation', name: 'Per', ...body }) })
  for (const amount of [99, 20001, 250.5, '250']) assert.equal((await donate({ amount })).status, 400, String(amount))
  const takenBefore = (await (await call('/api/adopt/panels')).json()).taken
  response = await donate({ amount: 250, email: 'per@example.com', method: 'card' })
  assert.equal(response.status, 201, await response.clone().text())
  const donation = (await response.json()).reference
  response = await call('/api/adopt/status?reference=' + donation)
  assert.deepEqual(await response.json(), { status: 'paid', panels: [], donation: 250 })
  response = await call('/api/adopt/diploma?reference=' + donation)
  assert.equal(response.status, 404, 'a gift without a cell has no diploma')
  const [donationOrder] = (await payload.find({ collection: 'panel-adoptions', overrideAccess: true, where: { reference: { equals: donation } } })).docs
  assert.deepEqual([donationOrder.kind, donationOrder.panels, donationOrder.panelCount, donationOrder.amount, donationOrder.paymentMethod, donationOrder.nameReview],
    ['donation', [], 0, 250, 'card', 'pending'])
  assert.equal(order.kind, 'cells')
  let panels = await (await call('/api/adopt/panels')).json()
  assert.deepEqual(panels.taken, takenBefore, 'the car and its cell count are unchanged')
  assert.deepEqual(panels.donors, [{ name: null }], 'counted, without a name before review')
  // The administrator approves the name like any other; an empty cell list must not stop the save.
  await payload.update({ collection: 'panel-adoptions', id: donationOrder.id, data: { nameReview: 'approved' }, overrideAccess: true })
  panels = await (await call('/api/adopt/panels')).json()
  assert.deepEqual(panels.donors, [{ name: 'Per' }])
  assert.deepEqual(panels.taken, takenBefore)
  assert.deepEqual(await sendLedgerRows(payload, ledger, sheet({ ok: true, received: [donation] })), { sent: 1 })
  assert.deepEqual(JSON.parse(sentBodies.at(-1)!).rows, [{ reference: donation, paidAt: donationOrder.paidAt, name: 'Per', email: 'per@example.com', amount: 250, panelCount: 0, panels: '', method: 'card', kind: 'donation' }])
  response = await donate({ amount: 100, showName: false })
  const hidden = (await response.json()).reference
  assert.deepEqual(await (await call('/api/adopt/status?reference=' + hidden)).json(), { status: 'paid', panels: [], donation: 100 })
  assert.deepEqual((await (await call('/api/adopt/panels')).json()).donors, [{ name: 'Per' }, { name: null }])

  process.env.VIPPS_CARD = 'off'
  assert.equal((await (await call('/api/adopt/panels')).json()).card, false, 'VIPPS_CARD=off hides the card button')
  response = await call('/api/adopt/checkout', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels: ids(1, 40), name: 'Kari', method: 'card' }) })
  assert.equal(response.status, 403)
  delete process.env.VIPPS_CARD

  // The diploma email (#217): sent once to a giver who wrote an address, never in manual mode, and not for
  // payments from before the emails started. The local CMS writes mail to its private outbox.
  const { sendDiplomaEmails } = await import('../src/lib/adoption-email')
  const outbox = path.join(dataDir, 'outbox')
  const mails = async () => Promise.all((await readdir(outbox).catch(() => [])).map(async file => JSON.parse(await readFile(path.join(outbox, file), 'utf8'))))
  await payload.update({ collection: 'panel-adoptions', id: giftOrder.id, overrideAccess: true,
    data: { email: 'kari.gift@example.com', paidAt: '2026-11-30T12:00:00.000Z' } })
  assert.deepEqual(await sendDiplomaEmails(payload, { ...process.env, CMS_EMAIL_MODE: 'manual' }), { sent: 0 })
  assert.equal((await mails()).length, 0, 'manual mode sends nothing')
  assert.deepEqual(await sendDiplomaEmails(payload), { sent: 1 }, 'only the payment from after the start, with an address, and not the gift without a cell')
  const [mail] = await mails()
  assert.equal(mail.to, 'kari@example.com')
  assert.equal(mail.subject, 'Diplomet ditt fra Nordlys NTNU · Your diploma from Nordlys NTNU')
  assert.ok(mail.text.includes(`https://nordlysntnu.no/adopt/diploma?reference=${reference}`))
  assert.ok(mail.text.includes('Tusen takk for at du adopterte 5 solceller på Lumholtz!'))
  assert.ok((await payload.findByID({ collection: 'panel-adoptions', id: order.id, overrideAccess: true })).diplomaSentAt)
  assert.deepEqual(await sendDiplomaEmails(payload), { sent: 0 }, 'nothing is sent twice')
  assert.equal((await mails()).length, 1)
  assert.ok(!(await mails()).some(sentMail => sentMail.to === 'per@example.com'), 'no diploma email for a gift without a cell (#240)')
  assert.equal((await payload.findByID({ collection: 'panel-adoptions', id: donationOrder.id, overrideAccess: true })).diplomaSentAt ?? null, null)
  await payload.destroy?.()
})

test('the diploma email thanks the giver, names a gift\'s recipient and keeps names safe', async () => {
  const { diplomaEmail } = await import('../src/lib/adoption-email')
  const reference = 'nordlys-adopt-' + 'a'.repeat(20)
  const plain = diplomaEmail({ id: 1, reference, email: 'ola@example.com', displayName: 'Ola', panelCount: 1 }, 'https://nordlysntnu.no')
  assert.equal(plain.to, 'ola@example.com')
  assert.ok(plain.text.startsWith('Hei Ola,\n\nTusen takk for at du adopterte 1 solcelle på Lumholtz!'))
  assert.ok(plain.text.includes('Thank you for adopting 1 solar cell on Lumholtz!'))
  assert.ok(plain.html.includes(`href="https://nordlysntnu.no/adopt/diploma?reference=${reference}"`))

  const gift = diplomaEmail({ id: 2, reference, email: 'kari@example.com', displayName: 'Kari', giftTo: '<b>Ola</b>\r\nBcc: x@y.z', panelCount: 5 })
  assert.equal(gift.subject, 'Gavediplomet til <b>Ola</b> Bcc: x@y.z · The gift diploma for <b>Ola</b> Bcc: x@y.z', 'one line, whatever the name')
  assert.ok(gift.text.includes('ga 5 solceller på Lumholtz i gave til <b>Ola</b> Bcc: x@y.z!'))
  assert.ok(gift.text.includes('Thank you for giving 5 solar cells on Lumholtz to'))
  assert.ok(!gift.html.includes('<b>Ola</b>') && gift.html.includes('&lt;b&gt;Ola&lt;/b&gt;'), 'names are escaped in HTML')
})

test('the finance sheet settings are both set or both empty, and point at an Apps Script web app', async () => {
  const { ledgerConfig } = await import('../src/lib/adoption-ledger')
  const url = 'https://script.google.com/macros/s/AKfycbx-abc_123/exec'
  assert.equal(ledgerConfig({}), null)
  assert.deepEqual(ledgerConfig({ ADOPT_LEDGER_URL: url, ADOPT_LEDGER_SECRET: 's'.repeat(24) }), { url, secret: 's'.repeat(24) })
  assert.throws(() => ledgerConfig({ ADOPT_LEDGER_URL: url }), /both/)
  assert.throws(() => ledgerConfig({ ADOPT_LEDGER_URL: 'https://evil.example/exec', ADOPT_LEDGER_SECRET: 's'.repeat(24) }), /Apps Script/)
  assert.throws(() => ledgerConfig({ ADOPT_LEDGER_URL: url, ADOPT_LEDGER_SECRET: 'short' }), /24/)
})

test('the admin list shows paid adoptions, offers Approve and Hide, and links the diploma (#248)', () => {
  const paid = { status: { equals: 'paid' } }
  assert.deepEqual(adoptionListFilter(undefined), paid)
  assert.deepEqual(adoptionListFilter({}), paid)
  assert.deepEqual(adoptionListFilter({ where: { nameReview: { equals: 'pending' } } }), paid)
  assert.equal(adoptionListFilter({ where: { status: { exists: 'true' } } }), null)
  assert.equal(adoptionListFilter({ where: { or: [{ and: [{ status: { equals: 'cancelled' } }] }] } }), null)

  assert.equal(filtersOnStatus('?where%5Bstatus%5D%5Bexists%5D=true'), true)
  assert.equal(filtersOnStatus('?where[and][0][status][equals]=paid&where[and][1][nameReview][equals]=pending'), true)
  assert.equal(filtersOnStatus('?where[nameReview][equals]=pending'), false)
  assert.equal(filtersOnStatus('?search=status&page=2'), false)

  assert.deepEqual(reviewChoices({ status: 'paid', nameReview: 'pending' }), ['approved', 'hidden'])
  assert.deepEqual(reviewChoices({ status: 'paid', nameReview: 'approved' }), ['hidden'])
  assert.deepEqual(reviewChoices({ status: 'paid', nameReview: 'hidden' }), ['approved'])
  assert.deepEqual(reviewChoices({ status: 'paid', nameReview: 'none' }), [], 'the giver chose to show no name')
  assert.deepEqual(reviewChoices({ status: 'pending', nameReview: 'pending' }), [], 'not paid')

  const site = 'https://www.nordlysntnu.no/'
  assert.equal(diplomaLink(site, { reference: 'AB 12', status: 'paid', kind: 'cells' }), 'https://www.nordlysntnu.no/adopt/diploma?reference=AB%2012')
  assert.equal(diplomaLink(site, { reference: 'AB12', status: 'paid' }), 'https://www.nordlysntnu.no/adopt/diploma?reference=AB12', 'adoptions from before #240 have no kind')
  assert.equal(diplomaLink(site, { reference: 'AB12', status: 'paid', kind: 'donation' }), null, 'an amount without a cell has no diploma')
  assert.equal(diplomaLink(site, { reference: 'AB12', status: 'cancelled', kind: 'cells' }), null)
})
