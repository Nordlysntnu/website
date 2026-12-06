import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Payload } from 'payload'
import { requestPublication } from '../publishing/queue'
import { TEAM_PHOTO_PLACEHOLDER } from '../../../src/features/team/team-cms.mjs'
import { teamPhoto } from '../publishing/web-images'

type Profile = { id: number; name: string; image?: string; fullImage?: string; email?: string; linkedin?: string; phone?: string; imageCredit?: string; imageSource?: string }
type Definition = { year: number; name: string; groups: string[]; members: { id: number; title?: string; group: string[]; phone?: string | null }[] }

const MARKERS = new Set(['All active members'])

/**
 * Imports the team from the website's JSON files as published members and projects (#174). Photos are stored as
 * web versions (a JPEG of at most 1600 px, upright, without metadata); members who share a photo share one upload.
 * Runs once: when the CMS already has team members or projects, it changes nothing, so an import never brings
 * back a person an administrator removed.
 */
export async function importTeam(payload: Payload, profiles: Profile[], definitions: Definition[], publicDir: string) {
  const existing = (await payload.count({ collection: 'team-members', overrideAccess: true })).totalDocs
    + (await payload.count({ collection: 'team-projects', overrideAccess: true })).totalDocs
  if (existing) return { members: 0, projects: 0, photos: 0, skipped: true }
  const context = { skipWebsitePublication: true }
  const photos = new Map<string, number>()
  const ids = new Map<number, number>()
  for (const profile of profiles) {
    const file = profile.fullImage || profile.image
    let photo: number | null = null
    if (file && file !== TEAM_PHOTO_PLACEHOLDER && /\.(jpe?g|png|webp)$/i.test(file)) {
      if (!photos.has(file)) {
        const source = path.resolve(publicDir, '.' + file)
        if (!source.startsWith(path.resolve(publicDir) + path.sep)) throw new Error('Unsafe team photo path.')
        const mimeType = /\.png$/i.test(file) ? 'image/png' : /\.webp$/i.test(file) ? 'image/webp' : 'image/jpeg'
        const web = await teamPhoto(await readFile(source), mimeType, 'full')
        const name = path.basename(file).replace(/\.\w+$/, '') + '.jpg'
        const created = await payload.create({ collection: 'team-photos', overrideAccess: true, context, data: {},
          file: { data: web.data, mimetype: 'image/jpeg', name, size: web.data.length } })
        photos.set(file, created.id)
      }
      photo = photos.get(file)!
    }
    const member = await payload.create({ collection: 'team-members', overrideAccess: true, context, data: {
      name: profile.name, photo, email: profile.email || null, phone: profile.phone || null, linkedin: profile.linkedin || null,
      photoCredit: profile.imageCredit || null, photoSource: profile.imageSource || null, _status: 'published',
    } })
    ids.set(profile.id, member.id)
  }
  for (const definition of definitions) {
    await payload.create({ collection: 'team-projects', overrideAccess: true, context, data: {
      year: definition.year, name: definition.name, groups: definition.groups.map(name => ({ name })),
      members: definition.members.map(membership => {
        const member = ids.get(membership.id)
        if (!member) throw new Error(`Unknown member ${membership.id} in Project ${definition.year}`)
        return { member, title: membership.title || null, groups: membership.group.filter(group => !MARKERS.has(group)),
          hidePhone: 'phone' in membership && membership.phone === null }
      }),
      _status: 'published',
    } })
  }
  await requestPublication(payload)
  return { members: ids.size, projects: definitions.length, photos: photos.size, skipped: false }
}
