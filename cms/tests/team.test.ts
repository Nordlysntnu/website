import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import type { TeamProject, User } from '../src/payload-types'
import { buildProjects } from '../../src/features/team/teamData.mjs'
import { TEAM_PHOTO_PLACEHOLDER, teamLink, validateTeam } from '../../src/features/team/team-cms.mjs'
import { verifyWebsite } from '../src/publishing/releases.mjs'

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const data = new URL('../../src/features/team/data/', import.meta.url)
const read = (name: string) => JSON.parse(readFileSync(new URL(name, data), 'utf8'))
const profiles = read('members.json')
const definitions = readdirSync(new URL('projects/', data)).filter(name => /^\d{4}\.json$/.test(name)).sort().map(name => read('projects/' + name))
const publicDir = fileURLToPath(new URL('../../public', import.meta.url))
const html = (props: unknown) => '<html><script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: props } }) + '</script></html>'
// What a visitor sees for each year: groups, and per member the name, role, groups and contact details, in page order.
type Built = { year: number; name: string; groups: string[]; members: Record<string, unknown>[] }
const visible = (projects: Built[]) => projects.map(project => ({
  year: project.year, name: project.name, groups: project.groups,
  members: project.members.map((m: Record<string, unknown>) => ({ name: m.name, title: m.title || '', group: (m.group as string[]).filter(g => g !== 'All active members'),
    email: m.email || null, phone: m.phone || null, linkedin: teamLink(m.linkedin) || null, credit: m.imageCredit || null,
    placeholder: m.image === TEAM_PHOTO_PLACEHOLDER })),
}))

test('team (#174): one-time import, publishing through the snapshot, drafts, checks and access', async (t) => {
  const dataDir = path.resolve('.local/tests/team-' + randomUUID())
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  Object.assign(process.env, {
    CMS_ENV: 'local', CMS_URL: 'http://127.0.0.1:3010', NODE_ENV: 'test',
    PAYLOAD_SECRET: randomBytes(48).toString('hex'), CMS_DATA_DIR: dataDir,
    DATABASE_URL: 'file:' + path.join(dataDir, 'cms.db').replaceAll('\\', '/'), CMS_SCHEMA_PUSH: 'false',
  })
  const { default: config } = await import('../src/payload.config')
  const { importTeam } = await import('../src/lib/team-import')
  const { publishedContent, writePublicSnapshot } = await import('../src/publishing/content')
  const payload: Payload = await getPayload({ config })
  payload.logger.level = 'fatal'
  const uploadDir = path.join(dataDir, 'uploads')
  const account = async (role: 'admin' | 'publisher') => payload.create({ collection: 'users', context: { accountProvisioning: true },
    overrideAccess: true, data: { name: role, email: randomUUID() + '@example.test', password: 'Disposable team test ' + randomUUID(), role, active: true } as User })
  const person = async (name: string) => (await payload.find({ collection: 'team-members', where: { name: { equals: name } }, limit: 1 })).docs[0]
  const year = async (value: number) => (await payload.find({ collection: 'team-projects', where: { year: { equals: value } }, depth: 0, limit: 1 })).docs[0]
  const team = async () => (await publishedContent(payload)).team.project(photo => ({ image: '/cms-media/' + sha256(Buffer.from('g' + photo.id)) + '.webp',
    fullImage: '/cms-media/' + sha256(Buffer.from('f' + photo.id)) + '.jpg' }))!
  try {
    await payload.db.migrate()

    await t.test('without a published project the snapshot has no team, so the page keeps its JSON files', async () => {
      const content = await publishedContent(payload)
      assert.equal(content.team.project(() => ({ image: '', fullImage: '' })), undefined)
      const { snapshot } = await writePublicSnapshot(content, uploadDir, path.join(dataDir, 'snapshot-before'))
      assert.equal('team' in snapshot, false)
    })

    const photoFiles = new Set(profiles.map((p: { fullImage: string }) => p.fullImage).filter((file: string) => file !== TEAM_PHOTO_PLACEHOLDER))
    await t.test('the import creates every member, project and photo once, and never runs twice', async () => {
      assert.deepEqual(await importTeam(payload, profiles, definitions, publicDir),
        { members: profiles.length, projects: definitions.length, photos: photoFiles.size, skipped: false })
      assert.equal((await payload.count({ collection: 'team-members', where: { _status: { equals: 'published' } } })).totalDocs, 142)
      assert.equal((await payload.count({ collection: 'team-projects', where: { _status: { equals: 'published' } } })).totalDocs, 3)
      assert.equal((await payload.count({ collection: 'team-photos' })).totalDocs, photoFiles.size)
      assert.deepEqual(await importTeam(payload, profiles, definitions, publicDir), { members: 0, projects: 0, photos: 0, skipped: true })
      assert.equal((await payload.count({ collection: 'team-members' })).totalDocs, 142)
    })

    let firstHash = ''
    await t.test('the snapshot shows the same team as the JSON files, with web versions of the photos', async () => {
      const content = await publishedContent(payload)
      firstHash = content.contentHash
      const target = path.join(dataDir, 'snapshot')
      const { snapshot, assets } = await writePublicSnapshot(content, uploadDir, target)
      const published = validateTeam(snapshot.team)
      assert.deepEqual(visible(buildProjects(published.profiles, published.projects)), visible(buildProjects(profiles, definitions)))
      for (const profile of published.profiles) {
        if (profile.image === TEAM_PHOTO_PLACEHOLDER) { assert.equal(profile.fullImage, TEAM_PHOTO_PLACEHOLDER); continue }
        const [grid, full] = await Promise.all([profile.image, profile.fullImage].map(async url => {
          const asset = assets.find(item => '/' + item.path === url)
          assert.ok(asset, profile.name + ' photo is published')
          const bytes = await readFile(path.join(target, asset.path))
          assert.equal(sha256(bytes), asset.sha256)
          return sharp(bytes).metadata()
        }))
        assert.ok(grid.format === 'webp' && grid.width! <= 480 && grid.height! <= 600 && !grid.exif, profile.name + ' grid photo')
        assert.ok(full.format === 'jpeg' && full.width! <= 1600 && full.height! <= 1600 && !full.exif, profile.name + ' full photo')
      }

      // The publisher refuses a build whose team page did not read the snapshot.
      const out = path.join(dataDir, 'out')
      await mkdir(path.join(out, 'blog'), { recursive: true })
      await cp(path.join(target, 'cms-media'), path.join(out, 'cms-media'), { recursive: true })
      await writeFile(path.join(out, 'index.html'), html({ cmsPosts: [] }))
      await writeFile(path.join(out, 'blog.html'), html({ cmsPosts: [] }))
      await writeFile(path.join(out, 'team.html'), html({ cmsTeam: null }))
      await assert.rejects(verifyWebsite(out, snapshot, assets), /team page/)
      const reordered = { ...published, projects: published.projects.map((p, i) => i ? p : { ...p, members: [...p.members].reverse() }) }
      await writeFile(path.join(out, 'team.html'), html({ cmsTeam: reordered }))
      await assert.rejects(verifyWebsite(out, snapshot, assets), /team page/)
      await writeFile(path.join(out, 'team.html'), html({ cmsTeam: published }))
      assert.equal(await verifyWebsite(out, snapshot, assets), 0)
    })

    await t.test('drafts stay private until published; removing someone from a year takes them off that year', async () => {
      const leader = (await year(2027)).members![0]
      const leaderID = leader.member as number
      const before = (await payload.findByID({ collection: 'team-members', id: leaderID })).name
      await payload.update({ collection: 'team-members', id: leaderID, draft: true, data: { name: 'PRIVATE_DRAFT_NAME', _status: 'draft' } })
      const project = await year(2027)
      await payload.update({ collection: 'team-projects', id: project.id, draft: true,
        data: { members: project.members!.slice(1), _status: 'draft' } })
      assert.equal((await publishedContent(payload)).contentHash, firstHash, 'drafts change nothing on the website')
      assert.ok(!JSON.stringify(await team()).includes('PRIVATE_DRAFT_NAME'))

      await payload.update({ collection: 'team-members', id: leaderID, data: { name: before + ' Renamed', _status: 'published' } })
      const renamed = await team()
      assert.equal(renamed.profiles.find(p => p.id === leaderID)!.name, before + ' Renamed')
      assert.equal(renamed.projects[0].members[0].id, leaderID, 'the published 2027 list is unchanged while its draft is open')

      await payload.update({ collection: 'team-projects', id: project.id, data: { members: project.members!.slice(1), _status: 'published' } })
      const after = await team()
      assert.notEqual(after.projects[0].members[0].id, leaderID)
      const elsewhere = after.projects.some(p => p.members.some(m => m.id === leaderID))
      assert.equal(after.profiles.some(p => p.id === leaderID), elsewhere, 'a profile is published only when a year lists it')

      // Hiding the phone for a year: the profile keeps the number, that year shows none.
      const withPhone = (await payload.find({ collection: 'team-members', where: { phone: { exists: true } }, limit: 1 })).docs[0]
      const listed = (await payload.find({ collection: 'team-projects', depth: 0, limit: 3 })).docs.find(p => p.members!.some(m => m.member === withPhone.id))!
      const rows = listed.members!.map(m => m.member === withPhone.id ? { ...m, hidePhone: true } : m)
      await payload.update({ collection: 'team-projects', id: listed.id, data: { members: rows, _status: 'published' } })
      const hidden = (await team()).projects.find(p => p.year === listed.year)!.members.find(m => m.id === withPhone.id)!
      assert.equal(hidden.phone, null)
    })

    await t.test('a year is checked before it is saved', async () => {
      const project = await year(2026)
      const first = project.members![0]
      const save = (data: Partial<TeamProject>) => payload.update({ collection: 'team-projects', id: project.id, data: { ...data, _status: 'published' } })
      await assert.rejects(save({ members: [{ ...first, groups: ['Nonexistent'] }] }), /not one of this project's groups/)
      await assert.rejects(save({ members: [first, { ...first, id: undefined }] }), /already in this project/)
      await assert.rejects(save({ groups: [...project.groups!, { name: 'board' }] }), /same name/)
      await assert.rejects(save({ groups: [...project.groups!, { name: 'All members' }] }), /added by the website/)
      await assert.rejects(payload.create({ collection: 'team-projects', data: { year: 2026, name: 'Again', _status: 'published' } }))
      const next = await payload.create({ collection: 'team-projects', data: { year: 2028, name: 'Project 2028', groups: [{ name: 'Board' }],
        members: [{ member: first.member, title: 'Project Leader', groups: ['Board'] }], _status: 'published' } })
      assert.equal((await team()).projects[0].year, 2028, 'the newest year comes first')
      await payload.delete({ collection: 'team-projects', id: next.id })
    })

    await t.test('only administrators can see and change the team, and nothing in use can be deleted', async () => {
      const admin = await account('admin')
      const publisher = await account('publisher')
      const someone = (await payload.find({ collection: 'team-members', where: { photo: { exists: true } }, limit: 1 })).docs[0]
      assert.equal((await payload.find({ collection: 'team-members', overrideAccess: false, user: admin, limit: 1 })).totalDocs, 142)
      for (const collection of ['team-members', 'team-projects', 'team-photos'] as const) {
        await assert.rejects(payload.find({ collection, overrideAccess: false, user: publisher }), collection)
        await assert.rejects(payload.find({ collection, overrideAccess: false }), collection)
      }
      await assert.rejects(payload.update({ collection: 'team-members', id: someone.id, overrideAccess: false, user: publisher, data: { name: 'Changed' } }))
      await assert.rejects(payload.create({ collection: 'team-members', overrideAccess: false, user: publisher, data: { name: 'New', _status: 'published' } }))
      await assert.rejects(payload.delete({ collection: 'team-photos', id: someone.photo as number, overrideAccess: false, user: admin }))
      await assert.rejects(payload.delete({ collection: 'team-members', id: someone.id, overrideAccess: false, user: admin }))
      for (const change of [{ linkedin: 'javascript:alert(1)' }, { email: 'not an address' }, { phone: 'call me' }, { photoCredit: 'X', photoSource: 'ftp://x' }]) {
        await assert.rejects(payload.update({ collection: 'team-members', id: someone.id, overrideAccess: false, user: admin, data: { ...change, _status: 'published' } }), JSON.stringify(change))
      }
      const linked = await payload.update({ collection: 'team-members', id: someone.id, overrideAccess: false, user: admin,
        data: { linkedin: 'www.linkedin.com/in/example', _status: 'published' } })
      assert.equal(linked.linkedin, 'www.linkedin.com/in/example')
      assert.equal((await team()).profiles.find(p => p.id === someone.id)!.linkedin, 'https://www.linkedin.com/in/example')
      // A person no year lists can be deleted.
      const loose = await payload.create({ collection: 'team-members', overrideAccess: false, user: admin, data: { name: 'Loose', _status: 'published' } })
      await payload.delete({ collection: 'team-members', id: loose.id, overrideAccess: false, user: admin })
    })
  } finally {
    await payload.destroy()
  }
})
