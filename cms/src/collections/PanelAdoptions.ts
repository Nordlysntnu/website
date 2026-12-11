import type { CollectionConfig, FieldAccess } from 'payload'
import { isAdministrator } from '../access'
import { adoptionListFilter } from '../lib/adoption-admin'
import { adoptWebsiteURL } from '../lib/adoptions'
import { NAME_REVIEW_OPTIONS, nameFlagText } from '../lib/name-review'

const serverOnly: { update: FieldAccess; create: FieldAccess } = { update: () => false, create: () => false }

/** "Adopt a solar cell" orders. Created and updated by the adoption endpoints and Vipps. */
export const PanelAdoptions: CollectionConfig = {
  slug: 'panel-adoptions',
  labels: { singular: 'Cell adoption', plural: 'Cell adoptions' },
  admin: {
    useAsTitle: 'reference',
    defaultColumns: ['displayName', 'giftTo', 'nameReview', 'nameFlags', 'status', 'kind', 'panelCount', 'amount', 'paymentMethod', 'createdAt'],
    description: 'Solar cells adopted on the website. Vipps updates the status automatically. Every giver writes a name, which goes to the finance sheet with the payment. When the cells are a gift, "Gift for" holds the recipient: that name is shown on the car and the diploma, and the giver\'s name stays in the accounts. The name is shown on the website only if the giver ticked "Show name on the car" and you set "Name review" to Approved. Choose Hidden for names that are rude, a company or an ad; the cells stay adopted without a name. The terms (/terms, section 2) promise the money back when we refuse a name: refund the payment in the Vipps business portal. The dashboard links to the names waiting for review. Use Approve and Hide in the list, or tick several and use Edit. The list shows paid adoptions; "Show all attempts" shows unpaid, cancelled and failed ones too. "What" says whether the giver chose cells or gave an amount without a cell; those gifts have no cells and no diploma, and an approved name is shown in the thank-you list under "Supporters without a cell".',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
    // Paid adoptions unless the reviewer filters on status (#248). Every Vipps attempt is a row, so the rest is noise.
    baseFilter: ({ req }) => adoptionListFilter(req.query),
    components: { beforeList: ['/components/AdoptionAdmin#AdoptionListNote'] },
  },
  hooks: {
    // Keep the flags right when an administrator corrects a name. They are for the name shown on the car:
    // the recipient's for a gift (#204), otherwise the giver's.
    beforeChange: [({ data, originalDoc }) => {
      if (!data) return data
      const value = (field: 'displayName' | 'giftTo') => (field in data ? data[field] : originalDoc?.[field])
      if (value('displayName') !== originalDoc?.displayName || value('giftTo') !== originalDoc?.giftTo) {
        data.nameFlags = nameFlagText(value('giftTo') || value('displayName'))
      }
      return data
    }],
  },
  access: {
    read: ({ req }) => isAdministrator(req.user),
    update: ({ req }) => isAdministrator(req.user),
    create: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'reference', type: 'text', required: true, unique: true, index: true, access: serverOnly, admin: { readOnly: true } },
    { name: 'status', type: 'select', required: true, defaultValue: 'pending', index: true, access: serverOnly, admin: { readOnly: true },
      options: [
        { label: 'Waiting for payment', value: 'pending' },
        { label: 'Authorized, not captured', value: 'authorized' },
        { label: 'Paid', value: 'paid' },
        { label: 'Cancelled', value: 'cancelled' },
        { label: 'Failed', value: 'failed' },
      ] },
    // How the giver paid (#238). Every adoption before card payment was through the Vipps app.
    { name: 'paymentMethod', label: 'Paid with', type: 'select', defaultValue: 'wallet', access: serverOnly,
      options: [
        { label: 'Vipps app', value: 'wallet' },
        { label: 'Card', value: 'card' },
      ],
      admin: { readOnly: true, description: 'Card: the giver had no Vipps app and paid with Visa or Mastercard on the Vipps card page. Both kinds are refunded in the Vipps business portal.' } },
    // Cells, or an amount of the giver's own choice without a cell (#240). Adoptions before #240 are all cells.
    { name: 'kind', label: 'What', type: 'select', defaultValue: 'cells', access: serverOnly,
      options: [
        { label: 'Cells', value: 'cells' },
        { label: 'Amount without a cell', value: 'donation' },
      ],
      admin: { readOnly: true, description: 'Amount without a cell: the giver chose the amount and has no cells or diploma. Refund it like the others.' } },
    // Empty for a gift without a cell (#240); Payload's own check for a required JSON field refuses [].
    { name: 'panels', label: 'Cells', type: 'json', required: true, access: serverOnly, admin: { readOnly: true },
      validate: (value: unknown) => Array.isArray(value) || 'Cells must be a list.' },
    { name: 'panelCount', label: 'Number of cells', type: 'number', required: true, access: serverOnly, admin: { readOnly: true } },
    { name: 'amount', type: 'number', required: true, access: serverOnly, admin: { readOnly: true, description: 'Whole kroner.' } },
    { name: 'displayName', type: 'text', maxLength: 40, admin: { description: 'The giver\'s name (the person who paid), for the accounts. You may correct the spelling.' } },
    // Empty cells in the list stay empty instead of Payload's "<No Gift for>" (#248).
    // Set when the giver ticked "This is a gift" (#204). Not sent to the finance sheet.
    { name: 'giftTo', label: 'Gift for', type: 'text', maxLength: 40,
      admin: { description: 'The recipient, when the cells are a gift. Shown on the car and the diploma instead of the giver\'s name. You may correct the spelling.',
        components: { Cell: '/components/AdoptionAdmin#BlankCell' } } },
    { name: 'nameReview', label: 'Name review', type: 'select', required: true, defaultValue: 'pending', index: true, options: NAME_REVIEW_OPTIONS,
      admin: { description: 'Only Approved names are shown on the website.',
        components: { Field: '/components/AdoptionAdmin#NameReviewField', Cell: '/components/AdoptionAdmin#NameReviewCell' } } },
    { name: 'nameFlags', label: 'Check', type: 'text', access: serverOnly,
      admin: { readOnly: true, description: 'Why the name may need a careful look (company, link, rude word). Empty for ordinary names.',
        components: { Cell: '/components/AdoptionAdmin#BlankCell' } } },
    // The giver's own choice on the adopt page (#195).
    { name: 'showName', label: 'Show name on the car', type: 'checkbox', defaultValue: true, access: serverOnly,
      admin: { readOnly: true, description: 'The giver chose this. For an amount without a cell it means the thank-you list. Unticked: the name is only for the accounts and is never shown.' } },
    { name: 'email', type: 'email', admin: { description: 'Optional. Goes to the finance sheet, and is used to thank the giver and send news about the car; never shown on the website. Clear it if the giver asks.',
      components: { Cell: '/components/AdoptionAdmin#BlankCell' } } },
    // A link to the giver's diploma, for paid adoptions with cells (#248).
    { name: 'openDiploma', type: 'ui', admin: { position: 'sidebar', components: { Field: {
      path: '/components/AdoptionAdmin#OpenDiploma', clientProps: { websiteURL: adoptWebsiteURL() } } } } },
    { name: 'vippsState', type: 'text', access: serverOnly, admin: { readOnly: true } },
    { name: 'expiresAt', type: 'date', required: true, index: true, access: serverOnly,
      admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'The cells are held until this time while the giver pays.' } },
    { name: 'paidAt', type: 'date', access: serverOnly, admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
    // Set when the finance sheet confirmed this payment (#182). Empty paid adoptions are sent again.
    { name: 'ledgerSentAt', label: 'Sent to finance', type: 'date', access: serverOnly,
      admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'When this payment was added to the finance sheet. Bookkeeping uses the Vipps settlement report.' } },
    // Set when the giver was emailed the diploma link (#217). Empty paid adoptions with an email are sent again.
    { name: 'diplomaSentAt', label: 'Diploma emailed', type: 'date', access: serverOnly,
      admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'When the giver was emailed the link to the diploma. Empty when the giver left no email, or paid before 1 Dec 2026 when these emails started.' } },
    // Hashed IP address, used to limit how many panels one person can hold at a time.
    { name: 'client', type: 'text', index: true, access: { read: () => false, ...serverOnly }, admin: { hidden: true } },
  ],
}
