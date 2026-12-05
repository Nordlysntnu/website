import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import type { Media, Post, User } from '../src/payload-types'
import { descriptionProblem, legacyPhotoAlt, legacyPhotoAltURL, photoSize, photoUsage, usageText } from '../src/lib/photos'

const content = (children: unknown[] = []) => ({ root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, children: [
  { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'The car drove on its own power.', detail: 0, format: 0, mode: 'normal', style: '' }] },
  ...children,
] } }) as unknown as Post['content']
const photoBlock = (image: number) => ({ type: 'block', version: 2, format: '', fields: { id: randomUUID(), blockName: '', blockType: 'photo', image, layout: 'normal' } })

test('photo descriptions that do not help a screen reader user are flagged', () => {
  assert.equal(descriptionProblem(legacyPhotoAlt, 16), 'Imported text: describe the photo')
  assert.equal(descriptionProblem('  nordlys TEAM photo '), 'Imported text: describe the photo')
  assert.equal(descriptionProblem(''), 'No description')
  assert.equal(descriptionProblem('IMG_2041.jpg'), 'Looks like a file name')
  assert.equal(descriptionProblem('DSC 0042'), 'Looks like a file name')
  assert.equal(descriptionProblem('Photo of the team'), 'Too general')
  assert.equal(descriptionProblem('The solar car'), 'Too general')
  assert.equal(descriptionProblem('Three members lift the solar panel onto the car', 2), 'Same text as 2 other photos')
  assert.equal(descriptionProblem('Three members lift the solar panel onto the car', 1), 'Same text as 1 other photo')
  assert.equal(descriptionProblem('Three members lift the solar panel onto the car'), '')
  assert.equal(legacyPhotoAltURL, '/admin/collections/media?where[alt][equals]=Nordlys%20team%20photo')
})

test('the Size column shows file size and dimensions', () => {
  assert.equal(photoSize({ filesize: 1_468_006, width: 1600, height: 1200 }), '1.4 MB · 1600 × 1200')
  assert.equal(photoSize({ filesize: 52_000, width: null, height: null }), '51 kB')
  assert.equal(photoSize({ filesize: 10 }), '1 kB')
  assert.equal(photoSize({}), '')
})

test('the Used in column counts cover, gallery and body photos once per article', () => {
  const posts = [
    { id: 1, title: 'Belgium', coverImage: 4, gallery: [{ image: 5 }, { image: { id: 4 } as Media }], content: content([photoBlock(6)]) },
    { id: 2, title: '  ', coverImage: null, gallery: [{ image: 5 }], content: content() },
    // The published copy of post 1 still has a photo its latest draft removed.
    { id: 1, title: 'Belgium (old title)', coverImage: 7, gallery: [], content: content() },
  ] as Pick<Post, 'id' | 'title' | 'coverImage' | 'gallery' | 'content'>[]
  const usage = photoUsage(posts)
  assert.deepEqual(usage.get(4), ['Belgium'])
  assert.deepEqual(usage.get(5), ['Belgium', 'Untitled article'])
  assert.deepEqual(usage.get(6), ['Belgium'])
  assert.deepEqual(usage.get(7), ['Belgium'])
  assert.equal(usageText(usage.get(5)), 'Belgium; Untitled article')
  assert.equal(usageText(usage.get(99)), 'Not used in an article')
})

test('Photos list: previews, useful columns and private usage details', async (t) => {
  const dataDir = path.resolve('.local/tests/photos-' + randomUUID())
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  Object.assign(process.env, {
    CMS_ENV: 'local', CMS_URL: 'http://127.0.0.1:3010', NODE_ENV: 'test', CMS_REQUIRE_2FA: 'true',
    PAYLOAD_SECRET: randomBytes(48).toString('hex'), CMS_DATA_DIR: dataDir,
    DATABASE_URL: 'file:' + path.join(dataDir, 'cms.db').replaceAll('\\', '/'), CMS_SCHEMA_PUSH: 'false',
  })
  const { default: config } = await import('../src/payload.config')
  const payload: Payload = await getPayload({ config })
  payload.logger.level = 'fatal'
  try {
    await payload.db.migrate()
    const member = async (role: 'publisher' | 'marketing', name: string) => {
      const user = await payload.create({ collection: 'users', context: { accountProvisioning: true }, overrideAccess: true,
        data: { name, email: randomUUID() + '@example.test', password: 'Disposable photos test ' + randomUUID(), role, active: true } as User })
      const sid = randomUUID()
      await payload.update({ collection: 'users', id: user.id, overrideAccess: true,
        data: { totpEnabledAt: new Date().toISOString(), mfaSessionIds: [sid] } as Partial<User> })
      return { ...(await payload.findByID({ collection: 'users', id: user.id, overrideAccess: true })), _sid: sid, collection: 'users' } as User & { _sid: string }
    }
    const publisher = await member('publisher', 'Pia Publisher')
    const writer = await member('marketing', 'Wilma Writer')
    const otherWriter = await member('marketing', 'Otto Other')
    const image = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#14283c' } }).png().toBuffer()
    const upload = (alt: string, user?: User) => payload.create({ collection: 'media', user, overrideAccess: !user, data: { alt },
      context: { skipWebsitePublication: true }, file: { data: image, mimetype: 'image/png', name: randomUUID() + '.png', size: image.length } })
    const imported = [await upload(legacyPhotoAlt), await upload(legacyPhotoAlt), await upload(legacyPhotoAlt)]
    const own = await upload('Wilma fits the steering wheel', writer)
    const unused = await upload('A spare wheel on the workshop floor', publisher)
    await payload.create({ collection: 'posts', user: publisher, overrideAccess: false, context: { skipWebsitePublication: true },
      data: { title: 'Public story', content: content([photoBlock(imported[1].id)]), coverImage: imported[0].id, _status: 'published' } as Post })
    await payload.create({ collection: 'posts', user: writer, overrideAccess: false, draft: true,
      data: { title: 'Secret draft', content: content(), coverImage: own.id, gallery: [{ image: imported[0].id }] } as Post })
    const list = async (user?: User) => new Map((await payload.find({ collection: 'media', user, overrideAccess: false, depth: 0, pagination: false })).docs
      .map((photo) => [photo.id, photo]))

    await t.test('the list shows a preview first, then description, size, usage and date; Owner Id is not offered', () => {
      const media = payload.collections.media.config
      assert.deepEqual(media.admin.defaultColumns, ['filename', 'alt', 'size', 'usedIn', 'updatedAt'])
      assert.equal(media.upload && media.upload.adminThumbnail, 'thumbnail')
      const field = (name: string) => media.fields.find((item) => 'name' in item && item.name === name) as { virtual?: boolean; admin?: Record<string, unknown> }
      assert.equal(field('ownerId').admin?.disableListColumn, true)
      assert.equal(field('ownerId').admin?.disableListFilter, true)
      for (const name of ['usedIn', 'uploadedBy', 'size', 'descriptionCheck']) {
        assert.equal(field(name).virtual, true, `${name} is computed, not stored`)
        assert.equal(field(name).admin?.disableListFilter, true, `${name} cannot be used as a filter`)
      }
    })

    await t.test('publishers see where every photo is used, who uploaded it and which descriptions need work', async () => {
      const photos = await list(publisher)
      assert.equal(photos.get(imported[0].id)?.usedIn, 'Public story; Secret draft')
      assert.equal(photos.get(imported[1].id)?.usedIn, 'Public story')
      assert.equal(photos.get(imported[2].id)?.usedIn, 'Not used in an article')
      assert.equal(photos.get(unused.id)?.usedIn, 'Not used in an article')
      assert.equal(photos.get(imported[0].id)?.descriptionCheck, 'Imported text: describe the photo')
      assert.equal(photos.get(own.id)?.descriptionCheck, '')
      assert.equal(photos.get(own.id)?.uploadedBy, 'Wilma Writer')
      assert.equal(photos.get(imported[0].id)?.uploadedBy, 'Not recorded')
      assert.equal(photos.get(own.id)?.size, `1 kB · 40 × 30`)
      assert.equal(photos.get(own.id)?.ownerId, writer.id)
    })

    await t.test("another writer does not learn the titles of someone else's drafts", async () => {
      const photos = await list(otherWriter)
      assert.equal(photos.get(imported[0].id)?.usedIn, 'Public story', 'published articles, not the private draft')
      assert.equal(photos.has(own.id), false, 'private photos stay private')
      const writersOwn = await list(writer)
      assert.equal(writersOwn.get(own.id)?.usedIn, 'Secret draft')
      assert.equal(writersOwn.get(imported[0].id)?.usedIn, 'Public story; Secret draft')
    })

    await t.test('anonymous readers and photos inside an article get no computed fields', async () => {
      const photo = (await list()).get(imported[1].id)
      assert.ok(photo, 'published photos stay public')
      for (const name of ['usedIn', 'uploadedBy', 'size', 'descriptionCheck', 'ownerId']) assert.equal(name in photo!, false, name)
      const post = (await payload.find({ collection: 'posts', user: publisher, overrideAccess: false, depth: 1, where: { title: { equals: 'Public story' } } })).docs[0]
      const cover = post.coverImage as Media
      assert.equal(cover.id, imported[0].id)
      assert.equal(cover.usedIn, undefined, 'no extra queries for every photo in an article')
    })

    await t.test('fixing a description clears the check and nothing computed is stored', async () => {
      const fixed = await payload.update({ collection: 'media', id: imported[2].id, user: publisher, overrideAccess: false, context: { skipWebsitePublication: true },
        data: { alt: 'Two members polish the car before the race', usedIn: 'Forged', size: 'Forged' } as Partial<Media> })
      assert.equal(fixed.alt, 'Two members polish the car before the race')
      assert.equal(fixed.descriptionCheck, '')
      assert.equal(fixed.usedIn, 'Not used in an article')
      assert.equal(fixed.size, '1 kB · 40 × 30')
      const counted = await list(publisher)
      assert.equal(counted.get(imported[0].id)?.descriptionCheck, 'Imported text: describe the photo')
      assert.equal(await payload.count({ collection: 'media', overrideAccess: true, where: { alt: { equals: legacyPhotoAlt } } }).then((result) => result.totalDocs), 2)
    })
  } finally {
    await payload.destroy?.()
    await rm(dataDir, { recursive: true, force: true }).catch(() => {})
  }
})
