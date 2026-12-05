import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'
import sharp from 'sharp'
import type { Post } from '../src/payload-types'

const galleryMigration = '20261204_080654_gallery_upload_many'
const content = { root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, children: [
  { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'Photos from the workshop.', detail: 0, format: 0, mode: 'normal', style: '' }] },
] } } as unknown as Post['content']

// #181: the gallery moves from array rows (posts_gallery, _posts_v_version_gallery) to an upload field
// with hasMany (posts_rels, _posts_v_rels). Both directions must keep every photo in its order.
test('gallery migration keeps photos, order, drafts, versions and the published output', async (t) => {
  const dataDir = path.resolve('.local/tests/gallery-' + randomUUID())
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  Object.assign(process.env, {
    CMS_ENV: 'local', CMS_URL: 'http://127.0.0.1:3010', NODE_ENV: 'test',
    PAYLOAD_SECRET: randomBytes(48).toString('hex'), CMS_DATA_DIR: dataDir,
    DATABASE_URL: 'file:' + path.join(dataDir, 'cms.db').replaceAll('\\', '/'), CMS_SCHEMA_PUSH: 'false',
  })
  const { default: config } = await import('../src/payload.config')
  const { migrations } = await import('../src/migrations')
  const { publishedContent } = await import('../src/publishing/content')
  const payload: Payload = await getPayload({ config })
  payload.logger.level = 'fatal'
  const db = payload.db.drizzle
  const context = { skipWebsitePublication: true }
  try {
    // Two batches, so rolling back the last batch undoes only the gallery migration.
    await payload.db.migrate({ migrations: migrations.filter(({ name }) => name !== galleryMigration).map((migration) => ({
      ...migration,
      up: (args: unknown) => migration.up(args as MigrateUpArgs),
      down: (args: unknown) => migration.down(args as MigrateDownArgs),
    })) })
    await payload.db.migrate()

    const photos: number[] = []
    for (let index = 0; index < 13; index++) {
      const data = await sharp({ create: { width: 30 + index, height: 20, channels: 3, background: { r: index * 19, g: 90, b: 200 - index * 9 } } }).png().toBuffer()
      photos.push((await payload.create({ collection: 'media', overrideAccess: true, context, data: { alt: 'Photo ' + (index + 1) },
        file: { data, mimetype: 'image/png', name: `gallery-${index + 1}.png`, size: data.length } })).id)
    }
    const pick = (numbers: number[]) => numbers.map((n) => photos[n - 1])
    const create = (title: string, gallery: number[], status: 'published' | 'draft') => payload.create({ collection: 'posts', overrideAccess: true, context,
      draft: status === 'draft', data: { title, content, gallery, publishedAt: '2026-11-01T12:00:00.000Z', imageFit: 'contain', review: 'writing', _status: status } })
    const reordered = await create('Reordered, then a private draft', pick([3, 1, 5, 2]), 'published')
    await payload.update({ collection: 'posts', id: reordered.id, overrideAccess: true, context, data: { gallery: pick([5, 3, 1, 2, 4]), _status: 'published' } })
    await payload.update({ collection: 'posts', id: reordered.id, overrideAccess: true, context, draft: true, data: { gallery: pick([2, 4, 6]), _status: 'draft' } })
    const full = await create('Twelve photos', pick([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), 'published')
    await create('Never published', pick([7, 1, 9]), 'draft')
    await create('No gallery', [], 'published')

    const ids = (gallery: unknown) => (Array.isArray(gallery) ? gallery : []).map((photo) => typeof photo === 'object' && photo ? photo.id : photo)
    const state = async () => {
      const find = (draft: boolean) => payload.find({ collection: 'posts', draft, depth: 0, pagination: false, overrideAccess: true, sort: 'id' })
      const versions = await payload.findVersions({ collection: 'posts', depth: 0, pagination: false, overrideAccess: true, sort: 'id' })
      const published = await publishedContent(payload)
      return {
        posts: (await find(false)).docs.map((post) => [post.id, ids(post.gallery)]),
        drafts: (await find(true)).docs.map((post) => [post.id, ids(post.gallery)]),
        versions: versions.docs.map((version) => [version.id, ids(version.version.gallery)]),
        contentHash: published.contentHash,
        website: published.project((photo) => ({ url: 'photo:' + photo.id, alt: photo.alt, width: null, height: null })),
      }
    }
    const before = await state()
    assert.deepEqual(before.posts.find(([id]) => id === reordered.id)?.[1], pick([5, 3, 1, 2, 4]))
    assert.deepEqual(before.drafts.find(([id]) => id === reordered.id)?.[1], pick([2, 4, 6]))
    assert.equal(before.versions.length, 6)
    assert.deepEqual(before.website.find((post) => post.id === full.id)?.gallery.map((photo: { url: string } | null) => photo?.url), pick([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]).map((id) => 'photo:' + id))
    const rows = async (table: string, parent: string, order: string, photo: string) => {
      const grouped = new Map<number, number[]>()
      const result = await db.all<{ parent: number; photo: number }>(sql.raw(`SELECT "${parent}" AS parent, "${photo}" AS photo FROM "${table}" ORDER BY "${parent}", "${order}"`))
      for (const row of result) grouped.set(row.parent, [...grouped.get(row.parent) ?? [], row.photo])
      return [...grouped].filter(([, list]) => list.length)
    }
    const expected = (list: unknown[][]) => list.filter(([, gallery]) => (gallery as unknown[]).length)

    await t.test('the new field stores the gallery as ordered photo relations', async () => {
      assert.deepEqual(await rows('posts_rels', 'parent_id', 'order', 'media_id'), expected(before.posts))
      assert.deepEqual(await rows('_posts_v_rels', 'parent_id', 'order', 'media_id'), expected(before.versions))
      assert.deepEqual(await db.all(sql`SELECT DISTINCT "path" FROM "_posts_v_rels"`), [{ path: 'version.gallery' }])
    })

    await t.test('down moves every photo back into the array rows, in order', async () => {
      await payload.db.migrateDown()
      assert.deepEqual(await rows('posts_gallery', '_parent_id', '_order', 'image_id'), expected(before.posts))
      assert.deepEqual(await rows('_posts_v_version_gallery', '_parent_id', '_order', 'image_id'), expected(before.versions))
      const tables = await db.all<{ name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('posts_rels', '_posts_v_rels')`)
      assert.deepEqual(tables, [])
      const ids = await db.all<{ id: string }>(sql`SELECT id FROM posts_gallery`)
      assert.ok(ids.every(({ id }) => /^[0-9a-f]{24}$/.test(id)), 'array rows get ids like the ones Payload makes')
    })

    await t.test('up keeps the order of old rows, even when the rows were stored out of order', async () => {
      // Old data as it can be in production: rows written in another order than _order, and a row
      // whose photo was deleted (image_id set to null), which the website never showed.
      await db.run(sql`CREATE TEMP TABLE reversed AS SELECT * FROM posts_gallery WHERE _parent_id = ${full.id}`)
      await db.run(sql`DELETE FROM posts_gallery WHERE _parent_id = ${full.id}`)
      await db.run(sql`INSERT INTO posts_gallery SELECT * FROM reversed ORDER BY _order DESC`)
      await db.run(sql`DROP TABLE reversed`)
      await db.run(sql`UPDATE posts_gallery SET _order = _order * 10 WHERE _parent_id = ${reordered.id}`)
      await db.run(sql`INSERT INTO posts_gallery (_order, _parent_id, id, image_id) VALUES (25, ${reordered.id}, 'deleted-photo-row', NULL)`)
      await db.run(sql`INSERT INTO _posts_v_version_gallery (_order, _parent_id, image_id, _uuid)
        SELECT 2, MAX(id), NULL, 'deleted-photo-row' FROM _posts_v WHERE parent_id = ${reordered.id}`)
      await payload.db.migrate()
      const after = await state()
      assert.deepEqual(after, before)
      const gaps = await db.all(sql`SELECT parent_id FROM posts_rels GROUP BY parent_id HAVING MIN("order") <> 1 OR MAX("order") <> COUNT(*)
        UNION ALL SELECT parent_id FROM _posts_v_rels GROUP BY parent_id HAVING MIN("order") <> 1 OR MAX("order") <> COUNT(*)`)
      assert.deepEqual(gaps, [], 'the order is numbered 1, 2, 3 … in every gallery')
    })

    await t.test('writers can add many photos at once, up to 12', async () => {
      const many = await create('Many at once', pick([1, 2, 3, 4, 5, 6, 7, 8]), 'draft')
      assert.deepEqual(ids(many.gallery), pick([1, 2, 3, 4, 5, 6, 7, 8]))
      // Drafts are saved without validation, as before; the limit stops publishing.
      await assert.rejects(create('Too many', pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), 'published'), /Photos|gallery/i)
    })
  } finally {
    await payload.destroy?.()
    await rm(dataDir, { recursive: true, force: true }).catch(() => {})
  }
})
