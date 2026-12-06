import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile, lstat } from 'node:fs/promises'
import path from 'node:path'
import type { Payload } from 'payload'
import { publicPost } from '../../../src/features/cms/local-posts.mjs'
import { publicPartner, sortPartners } from '../../../src/features/partners/partners.mjs'
import { publicTeamProfile, publicTeamProject } from '../../../src/features/team/team-cms.mjs'
import { postPhotoIDs } from '../lib/blog'
import { PARTNER_LOGO_DIR, PARTNER_LOGO_FORMATS, safeSvg } from '../lib/partner-logos'
import { TEAM_PHOTO_DIR, TEAM_PHOTO_TYPES } from '../lib/team'
import type { Media, PartnerLogo, TeamPhoto } from '../payload-types'
import { TEAM_PHOTO_VERSION, WEB_IMAGE_VERSION, cachedTeamPhoto, cachedWebImage } from './web-images'

export const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
export async function publishedContent(payload: Payload) {
  const posts = (await payload.find({ collection:'posts', where:{ _status:{ equals:'published' } },
    draft:false, depth:0, pagination:false, overrideAccess:true, sort:'id' })).docs
  const ids = [...new Set(posts.flatMap(postPhotoIDs))]
  const media = ids.length ? (await payload.find({ collection:'media', where:{ id:{ in:ids } },
    depth:0, pagination:false, overrideAccess:true })).docs : []
  const map = new Map(media.map(photo=>[photo.id,photo]))
  const mappings = await payload.find({ collection:'legacy-imports', depth:0, pagination:false, overrideAccess:true, sort:'key' })
  const managedLegacyKeys = mappings.docs.map(item=>item.key)
  const photoID = (value: unknown) => {
    const id = typeof value === 'object' && value && 'id' in value ? value.id : value
    if (typeof id!=='number' || !map.has(id)) throw new Error('A published article has an unavailable photo.')
    return id
  }
  const project = (resolve: (photo: Media) => { url:string; alt:string; width:number|null; height:number|null }) => posts.map(post => publicPost(post, {
    postIDs: new Set(posts.map(post => post.id)),
    photo: (value: unknown) => value ? resolve(map.get(photoID(value))!) : null,
  }))
  const logicalPosts = project(photo => ({ url:'media:' + photo.id + ':' + photo.filename + ':' + photo.updatedAt,
    alt:photo.alt, width:photo.width || null, height:photo.height || null }))
  const partners = await publishedPartners(payload)
  const team = await publishedTeam(payload)
  const logicalTeam = team.project(photo => {
    const url = 'team-photo:' + photo.id + ':' + photo.filename + ':' + photo.updatedAt + ':v' + TEAM_PHOTO_VERSION
    return { image:url + ':grid', fullImage:url + ':full' }
  })
  // The image settings are part of the content: changing them rebuilds the website once.
  // Without published partners or team the hash is the same as before they were added to the CMS.
  const contentHash = hash(JSON.stringify({ posts:logicalPosts, managedLegacyKeys, webImages:WEB_IMAGE_VERSION,
    partners:partners.project(logo => 'logo:' + logo.id + ':' + logo.filename + ':' + logo.updatedAt),
    ...(logicalTeam ? { team:logicalTeam } : {}) }))
  return { posts, media, managedLegacyKeys, contentHash, project, partners, team }
}

/**
 * The published team (#174): published projects, newest first, and the published members they list. The website
 * keeps the team from its JSON files until the CMS has a published project, so project() returns undefined until then.
 */
export async function publishedTeam(payload: Payload) {
  const projects = (await payload.find({ collection:'team-projects', where:{ _status:{ equals:'published' } },
    draft:false, depth:0, pagination:false, overrideAccess:true, sort:'-year' })).docs
  const relationID = (value: unknown) => typeof value === 'object' && value && 'id' in value ? (value as { id:number }).id : value as number
  const listed = [...new Set(projects.flatMap(project => (project.members ?? []).map(row => relationID(row.member))).filter(Boolean))]
  const members = listed.length ? (await payload.find({ collection:'team-members', where:{ and:[{ id:{ in:listed } }, { _status:{ equals:'published' } }] },
    draft:false, depth:0, pagination:false, overrideAccess:true, sort:'id' })).docs : []
  const photoIDs = [...new Set(members.map(member => relationID(member.photo)).filter(Boolean))]
  const photos = photoIDs.length ? (await payload.find({ collection:'team-photos', where:{ id:{ in:photoIDs } },
    depth:0, pagination:false, overrideAccess:true })).docs : []
  const map = new Map(photos.map(photo => [photo.id, photo]))
  const published = new Set(members.map(member => member.id))
  const project = (resolve: (photo: TeamPhoto) => { image:string; fullImage:string }) => projects.length ? {
    profiles: members.map(member => {
      const photoID = relationID(member.photo)
      const photo = photoID ? map.get(photoID) : undefined
      if (photoID && !photo) throw new Error('A published team member has an unavailable photo.')
      return publicTeamProfile(member, photo ? resolve(photo) : null)
    }),
    projects: projects.map(doc => publicTeamProject(doc, published)),
  } : undefined
  return { photos, project }
}

/**
 * Published partners that are not hidden, in page order (#175). The website keeps its built-in list until the
 * CMS has published partners, so project() returns undefined while there are none (hidden ones count).
 */
export async function publishedPartners(payload: Payload) {
  const docs = (await payload.find({ collection:'partners', where:{ _status:{ equals:'published' } },
    draft:false, depth:0, pagination:false, overrideAccess:true, sort:'id' })).docs
  const shown = docs.filter(partner => !partner.hidden)
  const logoID = (value: unknown) => typeof value === 'object' && value && 'id' in value ? value.id : value
  const ids = [...new Set(shown.map(partner => logoID(partner.logo)))]
  const logos = ids.length ? (await payload.find({ collection:'partner-logos', where:{ id:{ in:ids } },
    depth:0, pagination:false, overrideAccess:true })).docs : []
  const map = new Map(logos.map(logo => [logo.id, logo]))
  const project = (resolve: (logo: PartnerLogo) => string) => docs.length ? sortPartners(shown.map(partner => {
    const logo = map.get(logoID(partner.logo) as number)
    if (!logo) throw new Error('A published partner has an unavailable logo.')
    return publicPartner(partner, resolve(logo))
  })) : undefined
  return { logos, project }
}
export type PublicPhoto = { url:string; alt:string; width:number|null; height:number|null; small?:string; focalX?:number; focalY?:number }
const focal = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value * 10) / 10 : undefined

/** Writes the public snapshot. Photos are web versions of the private originals (see web-images.ts). */
export async function writePublicSnapshot(content: Awaited<ReturnType<typeof publishedContent>>, uploadDir: string, target: string, imageCacheDir?: string) {
  await mkdir(path.join(target,'cms-media'),{recursive:true})
  const photos = new Map<number,PublicPhoto>()
  const assets: {path:string;sha256:string;bytes:number}[] = []
  const publish = async (data: Buffer, format: string) => {
    const digest = hash(data)
    const relative = 'cms-media/' + digest + '.' + format
    if (!assets.some(a=>a.path===relative)) {
      await writeFile(path.join(target,relative),data,{mode:0o600})
      assets.push({path:relative,sha256:digest,bytes:data.length})
    }
    return '/' + relative
  }
  for (const photo of content.media) {
    const filename = photo.filename
    if (!filename || filename !== path.basename(filename) || /[\\/\x00]/.test(filename)) throw new Error('Invalid published image filename.')
    const source = path.join(uploadDir,filename)
    if ((await lstat(source)).isSymbolicLink()) throw new Error('Published images cannot be symlinks.')
    const data = await readFile(source)
    const large = await cachedWebImage(data, photo.mimeType || '', 'large', imageCacheDir)
    const small = await cachedWebImage(data, photo.mimeType || '', 'small', imageCacheDir)
    const url = await publish(large.data, large.format)
    const smallURL = await publish(small.data, small.format)
    photos.set(photo.id,{url,alt:photo.alt,width:large.width,height:large.height,
      ...(smallURL !== url ? { small:smallURL } : {}),
      ...(focal(photo.focalX) !== undefined && focal(photo.focalY) !== undefined ? { focalX:focal(photo.focalX), focalY:focal(photo.focalY) } : {})})
  }
  // Logos are published as stored, without web versions: they are small, and an SVG cannot be re-encoded.
  const logos = new Map<number,string>()
  for (const logo of content.partners.logos) {
    const filename = logo.filename
    const format = PARTNER_LOGO_FORMATS[logo.mimeType || '']
    if (!filename || filename !== path.basename(filename) || /[\\/\x00]/.test(filename) || !format) throw new Error('Invalid published partner logo.')
    const source = path.join(uploadDir,PARTNER_LOGO_DIR,filename)
    if ((await lstat(source)).isSymbolicLink()) throw new Error('Published logos cannot be symlinks.')
    const data = await readFile(source)
    if (format === 'svg' && !safeSvg(data)) throw new Error('A partner logo is not a plain SVG.')
    logos.set(logo.id, await publish(data, format))
  }
  const partners = content.partners.project(logo=>logos.get(logo.id)!)
  // Team photos get web versions like the blog photos: a JPEG to open and a WebP for the grid (#174).
  const teamPhotos = new Map<number,{ image:string; fullImage:string }>()
  for (const photo of content.team.photos) {
    const filename = photo.filename
    if (!filename || filename !== path.basename(filename) || /[\\/\x00]/.test(filename) || !TEAM_PHOTO_TYPES.includes(photo.mimeType || '')) throw new Error('Invalid published team photo.')
    const source = path.join(uploadDir,TEAM_PHOTO_DIR,filename)
    if ((await lstat(source)).isSymbolicLink()) throw new Error('Published team photos cannot be symlinks.')
    const data = await readFile(source)
    const full = await cachedTeamPhoto(data, photo.mimeType!, 'full', imageCacheDir)
    const grid = await cachedTeamPhoto(data, photo.mimeType!, 'grid', imageCacheDir)
    teamPhotos.set(photo.id, { image:await publish(grid.data, grid.format), fullImage:await publish(full.data, full.format) })
  }
  const team = content.team.project(photo=>teamPhotos.get(photo.id)!)
  const snapshot = { schema:1, posts:content.project(photo=>photos.get(photo.id)!), managedLegacyKeys:content.managedLegacyKeys,
    ...(partners ? { partners } : {}), ...(team ? { team } : {}) }
  const file = path.join(target,'snapshot.json')
  await writeFile(file,JSON.stringify(snapshot),{mode:0o600})
  return { snapshot, file, assets }
}
