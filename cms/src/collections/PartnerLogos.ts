import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { APIError, type Access, type CollectionConfig, type PayloadRequest } from 'payload'
import { isAdministrator } from '../access'
import { PARTNER_LOGO_DIR, PARTNER_LOGO_FORMATS, safeSvg } from '../lib/partner-logos'
import { cmsRuntime } from '../lib/runtime'
import { whiteLogo } from '../lib/white-logo'
import { publicationConfig } from '../publishing/config'
import { requestPublication } from '../publishing/queue'

const administrators: Access = ({ req }) => isAdministrator(req.user)
async function usedLogoIDs(req: PayloadRequest) {
  const partners = await req.payload.find({ collection: 'partners', depth: 0, pagination: false, overrideAccess: true, req })
  return [...new Set(partners.docs.map(partner => typeof partner.logo === 'object' ? partner.logo?.id : partner.logo).filter(Boolean))] as number[]
}

/** Logos for the Partners page (#175). Administrators only, like the partners themselves. */
export const PartnerLogos: CollectionConfig = {
  slug: 'partner-logos',
  labels: { singular: 'Partner logo', plural: 'Partner logos' },
  admin: {
    useAsTitle: 'filename', group: 'Partners',
    description: 'Uploaded from a partner. Use the dark or coloured version of the logo: logos are shown on a light background, also in dark mode, so a white logo is refused. A logo in use by a partner cannot be deleted.',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
  },
  access: {
    read: administrators, create: administrators, update: administrators,
    // Keep logos that partners still point to, so a published partner never loses its logo.
    delete: async ({ req }) => isAdministrator(req.user) ? { id: { not_in: await usedLogoIDs(req) } } : false,
  },
  hooks: {
    beforeValidate: [async ({ req, data }) => {
      const file = req.file
      if (!file) return data
      const bytes = file.data?.length ? file.data : file.tempFilePath ? await readFile(file.tempFilePath) : Buffer.alloc(0)
      if ((file.mimetype === 'image/svg+xml' || /\.svg$/i.test(file.name)) && !safeSvg(bytes)) {
        throw new APIError('This SVG has scripts, links or embedded files. Export the logo again as a plain SVG or PNG.', 400)
      }
      // A white logo cannot be seen on the light background (#252).
      if (await whiteLogo(bytes)) {
        throw new APIError('This logo is white, so it cannot be seen: logos are shown on a light background, also in dark mode. '
          + 'Upload the dark or coloured version of the logo.', 400)
      }
      return data
    }],
    afterChange: [async ({ doc, req }) => {
      if (publicationConfig().enabled && !req.context.skipWebsitePublication && (await usedLogoIDs(req)).includes(doc.id)) {
        try { await requestPublication(req.payload, req) } catch (error) { req.payload.logger.error({ err: error, msg: 'Logo publication will be reconciled by the worker.' }) }
      }
      return doc
    }],
  },
  upload: {
    staticDir: path.join(cmsRuntime().dataDir, 'uploads', PARTNER_LOGO_DIR),
    mimeTypes: Object.keys(PARTNER_LOGO_FORMATS),
    // An uploaded SVG is opened from the CMS address only as a picture, never as a page.
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox")
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  fields: [],
}
