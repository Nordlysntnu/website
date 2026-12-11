import type { Payload } from 'payload'
import { diplomaURL } from './adoption-admin'
import { adoptWebsiteURL } from './adoptions'
import { cmsRuntime } from './runtime'

// A giver who wrote an email address gets a thank-you with the link to the diploma (#217, part of #182).
// The website publisher service calls sendDiplomaEmails every few seconds, as it does for the finance
// sheet, so the email goes out moments after the payment and a failed send is tried again later.
// Norwegian first, then English: the adopt page has both, and we do not store which one the giver used.
// Payments made before the emails started are left out (see DIPLOMA_EMAILS_SINCE).

type PaidAdoption = {
  id: number | string; reference: string; email?: string | null; displayName?: string | null
  giftTo?: string | null; panelCount: number
}

export type DiplomaEmail = { to: string; subject: string; text: string; html: string }

// Names come from the adopt form; keep them on one line and safe inside HTML.
const oneLine = (value: string | null | undefined) => (value || '').replace(/[\r\n\t]+/g, ' ').trim()
const escapeHTML = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

export function diplomaEmail(adoption: PaidAdoption, websiteURL = adoptWebsiteURL()): DiplomaEmail {
  const name = oneLine(adoption.displayName)
  const recipient = oneLine(adoption.giftTo)
  const count = adoption.panelCount
  const link = diplomaURL(websiteURL, adoption.reference)
  const nb = {
    hello: name ? `Hei ${name},` : 'Hei,',
    thanks: recipient
      ? `Tusen takk for at du ga ${count} solcelle${count === 1 ? '' : 'r'} på Lumholtz i gave til ${recipient}!`
      : `Tusen takk for at du adopterte ${count} solcelle${count === 1 ? '' : 'r'} på Lumholtz!`,
    diploma: recipient
      ? 'Her er gavediplomet. Du kan skrive det ut, lagre det som PDF eller sende lenken videre:'
      : 'Her er diplomet ditt. Du kan skrive det ut eller lagre det som PDF:',
    purpose: 'Gaven bringer oss nærmere drømmen om å kjøre Bridgestone World Solar Challenge i Australia i 2027.',
    reply: 'Har du spørsmål, kan du svare på denne e-posten.',
    from: 'Hilsen alle oss i Nordlys NTNU',
  }
  const en = {
    hello: name ? `Hi ${name},` : 'Hi,',
    thanks: recipient
      ? `Thank you for giving ${count} solar cell${count === 1 ? '' : 's'} on Lumholtz to ${recipient}!`
      : `Thank you for adopting ${count} solar cell${count === 1 ? '' : 's'} on Lumholtz!`,
    diploma: recipient
      ? 'Here is the gift diploma. You can print it, save it as a PDF or pass the link on:'
      : 'Here is your diploma. You can print it or save it as a PDF:',
    purpose: 'Your gift brings us closer to our dream of racing in the Bridgestone World Solar Challenge in Australia in 2027.',
    reply: 'If you have any questions, just reply to this email.',
    from: 'From all of us at Nordlys NTNU',
  }
  const subject = recipient
    ? `Gavediplomet til ${recipient} · The gift diploma for ${recipient}`
    : 'Diplomet ditt fra Nordlys NTNU · Your diploma from Nordlys NTNU'
  const textPart = (t: typeof nb) => [t.hello, '', t.thanks, '', t.diploma, link, '', t.purpose, '', t.reply, '', t.from].join('\n')
  const htmlPart = (t: typeof nb, lang: string) => `<div lang="${lang}">
<p>${escapeHTML(t.hello)}</p>
<p>${escapeHTML(t.thanks)}</p>
<p>${escapeHTML(t.diploma)}<br><a href="${escapeHTML(link)}">${escapeHTML(link)}</a></p>
<p>${escapeHTML(t.purpose)}</p>
<p>${escapeHTML(t.reply)}</p>
<p>${escapeHTML(t.from)}</p>
</div>`
  return {
    to: oneLine(adoption.email),
    subject,
    text: `${textPart(nb)}\n\n---\n\n${textPart(en)}\n`,
    html: `<!doctype html><html><body style="font-family:Georgia,serif;color:#152242;line-height:1.5;max-width:560px">
${htmlPart(nb, 'nb')}
<hr style="border:0;border-top:1px solid #c9cfdc;margin:24px 0">
${htmlPart(en, 'en')}
</body></html>`,
  }
}

// Payments before this are not emailed: T3 was the only one, paid on 30 Nov as a test.
export const DIPLOMA_EMAILS_SINCE = '2026-12-01T00:00:00.000Z'

/** Emails the diploma link for paid adoptions with an address that have not had it yet. */
export async function sendDiplomaEmails(payload: Payload, env: Record<string, string | undefined> = process.env, now = new Date()) {
  // In manual mode the CMS sends no mail; leave the adoptions unmarked so they get it once SMTP is on.
  if (cmsRuntime(env).emailMode === 'manual') return { sent: 0 }
  // A gift without a cell (#240) has no diploma, so it gets no diploma email.
  const { docs } = await payload.find({ collection: 'panel-adoptions', overrideAccess: true, depth: 0, limit: 10, sort: 'paidAt',
    where: { and: [{ status: { equals: 'paid' } }, { paidAt: { greater_than_equal: DIPLOMA_EMAILS_SINCE } },
      { or: [{ kind: { equals: 'cells' } }, { kind: { exists: false } }] },
      { email: { exists: true } }, { email: { not_equals: '' } }, { diplomaSentAt: { exists: false } }] } })
  let sent = 0
  for (const adoption of docs as unknown as PaidAdoption[]) {
    const message = diplomaEmail(adoption, adoptWebsiteURL(env))
    if (!message.to) continue
    // One at a time, marked straight after, so a failure part way never sends an email twice.
    await payload.sendEmail({ ...message, ...(env.SMTP_FROM ? { from: `"Nordlys NTNU" <${env.SMTP_FROM}>` } : {}) })
    await payload.update({ collection: 'panel-adoptions', id: adoption.id, overrideAccess: true, depth: 0, data: { diplomaSentAt: now.toISOString() } })
    sent++
  }
  return { sent }
}
