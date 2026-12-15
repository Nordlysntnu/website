import type { Access, CollectionConfig } from 'payload'
import { isAdministrator } from '../access'
import { afterPostChange, afterPostDelete } from '../publishing/queue'
import { PARTNER_TIERS, partnerLink } from '../../../src/features/partners/partners.mjs'

const administrators: Access = ({ req }) => isAdministrator(req.user)

/**
 * Sponsors and partners on the website's Partners page (#175). Administrators only for now; the Business group
 * may get its own role later. Published partners reach the website through the same snapshot as blog posts.
 */
export const Partners: CollectionConfig = {
  slug: 'partners',
  labels: { singular: 'Partner', plural: 'Partners' },
  admin: {
    useAsTitle: 'name',
    group: 'Partners',
    defaultColumns: ['name', 'tier', 'order', 'hidden', '_status', 'updatedAt'],
    listSearchableFields: ['name'],
    description: 'The Partners page on the website. Save a draft while you work; the website changes when you publish. Tiers are shown in the order Platinum, Gold, Silver, Bronze, Other, and partners in a tier by position. Tick "Hide from the website" for a past partner instead of deleting it.',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
  },
  defaultSort: 'order',
  access: { read: administrators, create: administrators, update: administrators, delete: administrators, readVersions: administrators },
  versions: { drafts: true, maxPerDoc: 20 },
  hooks: { afterChange: [afterPostChange], afterDelete: [afterPostDelete] },
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Also read aloud for the logo by screen readers.' } },
    { name: 'logo', type: 'upload', relationTo: 'partner-logos', required: true,
      admin: { description: 'SVG, PNG, JPEG, WebP or AVIF. Logos are shown on white, also in dark mode, so use the dark or coloured version, not a white one.' } },
    { name: 'link', type: 'text', label: 'Website',
      validate: (value: string | null | undefined) => !value || partnerLink(value) ? true : 'Write the full address, starting with https://',
      admin: { description: 'The logo links here, for example https://www.example.no/' } },
    { name: 'description', type: 'textarea',
      admin: { description: 'Shown under the logo for Platinum sponsors. Leave an empty line between paragraphs.' } },
    { type: 'row', fields: [
      { name: 'tier', type: 'select', required: true, defaultValue: 'other',
        options: PARTNER_TIERS.map(({ value, title }) => ({ value, label: title })) },
      { name: 'order', type: 'number', label: 'Position in tier', required: true, defaultValue: 100,
        admin: { description: 'Lower numbers come first. The imported partners are numbered 10, 20, 30…, so 15 goes between the first two.' } },
    ] },
    { name: 'hidden', type: 'checkbox', label: 'Hide from the website', defaultValue: false,
      admin: { description: 'For past partners: they stay here with their logo, but leave the website when you publish.' } },
  ],
}
