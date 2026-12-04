import path from 'node:path'
import type { Payload } from 'payload'
import type { Partner } from '../payload-types'
import { partnerOrder } from '../../../src/features/partners/partner-list.mjs'
import { requestPublication } from '../publishing/queue'

type ListedPartner = { name: string; tier: string; link?: string; logo: string; description?: string; hidden?: boolean }

/**
 * Imports the partners that were written into the website, with their logos, as published partners (#175).
 * Runs once: when the CMS already has partners (also deleted-then-recreated or draft ones), it changes nothing,
 * so an import never brings back a partner that an administrator removed.
 */
export async function importPartners(payload: Payload, list: ListedPartner[], logoDir: string) {
  if ((await payload.count({ collection: 'partners', overrideAccess: true })).totalDocs) {
    return { created: 0, hidden: 0, skipped: true, total: list.length }
  }
  const order = partnerOrder(list)
  const context = { skipWebsitePublication: true }
  let created = 0
  for (const [index, partner] of list.entries()) {
    if (partner.logo !== path.basename(partner.logo)) throw new Error('Unsafe partner logo path.')
    const logo = await payload.create({ collection: 'partner-logos', overrideAccess: true, context, data: {},
      filePath: path.join(logoDir, partner.logo) })
    await payload.create({ collection: 'partners', overrideAccess: true, context, data: {
      name: partner.name, tier: partner.tier as Partner['tier'], order: order[index], link: partner.link || null,
      description: partner.description || null, hidden: Boolean(partner.hidden), logo: logo.id, _status: 'published',
    } })
    created++
  }
  await requestPublication(payload)
  return { created, hidden: list.filter(partner => partner.hidden).length, skipped: false, total: list.length }
}
