import path from 'node:path'
import type { Access, CollectionConfig } from 'payload'
import { isAdministrator } from '../access'
import { cmsRuntime } from '../lib/runtime'
import { TEAM_PHOTO_DIR, TEAM_PHOTO_TYPES, usedTeamPhotoIDs } from '../lib/team'
import { publicationConfig } from '../publishing/config'
import { requestPublication } from '../publishing/queue'

const administrators: Access = ({ req }) => isAdministrator(req.user)

/** Portraits for the team page (#174). Administrators only, like the team itself. */
export const TeamPhotos: CollectionConfig = {
  slug: 'team-photos',
  labels: { singular: 'Team photo', plural: 'Team photos' },
  admin: {
    useAsTitle: 'filename', group: 'Team',
    description: 'Portraits for the team page. JPEG, PNG or WebP up to 8 MB; the website gets a photo of at most 1600 px and a grid version of 480 x 600 px. A photo that a member uses cannot be deleted.',
    hidden: ({ user }) => !isAdministrator(user as Parameters<typeof isAdministrator>[0]),
  },
  access: {
    read: administrators, create: administrators, update: administrators,
    // Keep photos that members still point to, so a published member never loses their photo.
    delete: async ({ req }) => isAdministrator(req.user) ? { id: { not_in: await usedTeamPhotoIDs(req) } } : false,
  },
  hooks: {
    afterChange: [async ({ doc, req }) => {
      if (publicationConfig().enabled && !req.context.skipWebsitePublication && (await usedTeamPhotoIDs(req)).includes(doc.id)) {
        try { await requestPublication(req.payload, req) } catch (error) { req.payload.logger.error({ err: error, msg: 'Team photo publication will be reconciled by the worker.' }) }
      }
      return doc
    }],
  },
  upload: {
    staticDir: path.join(cmsRuntime().dataDir, 'uploads', TEAM_PHOTO_DIR),
    mimeTypes: TEAM_PHOTO_TYPES,
  },
  fields: [],
}
