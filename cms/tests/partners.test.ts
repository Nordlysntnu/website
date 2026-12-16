import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import type { Partner, User } from '../src/payload-types'
import { partnerList } from '../../src/features/partners/partner-list.mjs'
import { PARTNER_TIERS, partnerSections, validatePartners } from '../../src/features/partners/partners.mjs'
import { safeSvg } from '../src/lib/partner-logos'
import { whiteLogo } from '../src/lib/white-logo'
import { verifyWebsite } from '../src/publishing/releases.mjs'

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const logoDir = fileURLToPath(new URL('../../src/features/partners/sponsor-logos', import.meta.url))
const shown = partnerList.filter(partner => !partner.hidden)
const html = (props: unknown) => '<html><script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: props } }) + '</script></html>'

test('partners (#175): one-time import, publishing through the snapshot, hiding, order and access', async (t) => {
  const dataDir = path.resolve('.local/tests/partners-' + randomUUID())
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  Object.assign(process.env, {
    CMS_ENV: 'local', CMS_URL: 'http://127.0.0.1:3010', NODE_ENV: 'test',
    PAYLOAD_SECRET: randomBytes(48).toString('hex'), CMS_DATA_DIR: dataDir,
    DATABASE_URL: 'file:' + path.join(dataDir, 'cms.db').replaceAll('\\', '/'), CMS_SCHEMA_PUSH: 'false',
  })
  const { default: config } = await import('../src/payload.config')
  const { importPartners } = await import('../src/lib/partner-import')
  const { publishedContent, writePublicSnapshot } = await import('../src/publishing/content')
  const payload: Payload = await getPayload({ config })
  payload.logger.level = 'fatal'
  const uploadDir = path.join(dataDir, 'uploads')
  const member = async (role: 'admin' | 'publisher') => payload.create({ collection: 'users', context: { accountProvisioning: true },
    overrideAccess: true, data: { name: role, email: randomUUID() + '@example.test', password: 'Disposable partner test ' + randomUUID(), role, active: true } as User })
  const named = async (name: string) => (await payload.find({ collection: 'partners', where: { name: { equals: name } }, limit: 1 })).docs[0]
  try {
    await payload.db.migrate()

    await t.test('without published partners the snapshot has none, so the website keeps its built-in list', async () => {
      const content = await publishedContent(payload)
      assert.equal(content.partners.project(() => 'unused'), undefined)
      const { snapshot } = await writePublicSnapshot(content, uploadDir, path.join(dataDir, 'snapshot-before'))
      assert.equal('partners' in snapshot, false)
    })

    await t.test('the import creates every listed partner once, with its logo, and never runs twice', async () => {
      const hidden = partnerList.filter(partner => partner.hidden).length
      assert.deepEqual(await importPartners(payload, partnerList, logoDir), { created: partnerList.length, hidden, skipped: false, total: partnerList.length })
      assert.equal((await payload.count({ collection: 'partners' })).totalDocs, partnerList.length)
      assert.equal((await payload.count({ collection: 'partner-logos' })).totalDocs, partnerList.length)
      assert.equal((await payload.count({ collection: 'partners', where: { _status: { equals: 'published' } } })).totalDocs, partnerList.length)
      assert.deepEqual(await importPartners(payload, partnerList, logoDir), { created: 0, hidden: 0, skipped: true, total: partnerList.length })
      assert.equal((await payload.count({ collection: 'partners' })).totalDocs, partnerList.length)
      const csem = await named('CSEM')
      assert.equal(csem.order, 10)
      assert.equal((await named('AIKO')).order, 20)
      assert.equal((await named('Aneo')).hidden, true)
    })

    let firstHash = ''
    await t.test('the snapshot has the visible partners in the old page order, with the original logo files', async () => {
      const content = await publishedContent(payload)
      firstHash = content.contentHash
      const target = path.join(dataDir, 'snapshot')
      const { snapshot, assets, file } = await writePublicSnapshot(content, uploadDir, target)
      const partners = validatePartners(snapshot.partners)
      assert.deepEqual(partners.map(partner => partner.name), shown.map(partner => partner.name))
      assert.deepEqual(partners.map(({ tier, link, description }) => ({ tier, link, description })),
        shown.map(({ tier, link, description }) => ({ tier, link, description: description || '' })))
      for (const [index, partner] of partners.entries()) {
        const original = await readFile(path.join(logoDir, shown[index].logo))
        const asset = assets.find(item => '/' + item.path === partner.logo)
        assert.ok(asset, partner.name + ' logo is published')
        const published = await readFile(path.join(target, asset.path))
        assert.equal(sha256(published), asset.sha256)
        if (shown[index].logo.endsWith('.webp')) {
          // Payload re-encodes every WebP upload (to keep animations), so only the picture itself is the same.
          const [before, after] = [await sharp(original).metadata(), await sharp(published).metadata()]
          assert.deepEqual([after.format, after.width, after.height], ['webp', before.width, before.height], partner.name + ' logo')
        } else assert.equal(asset.sha256, sha256(original), partner.name + ' logo is the original file')
      }
      assert.deepEqual(partnerSections(partners).map(section => section.title),
        PARTNER_TIERS.filter(tier => shown.some(partner => partner.tier === tier.value)).map(tier => tier.title))
      const json = await readFile(file, 'utf8')
      for (const partner of partnerList.filter(item => item.hidden)) assert.ok(!json.includes(partner.name), partner.name + ' stays hidden')

      // The publisher refuses a build whose partners page did not read the snapshot.
      const out = path.join(dataDir, 'out')
      await mkdir(path.join(out, 'blog'), { recursive: true })
      await cp(path.join(target, 'cms-media'), path.join(out, 'cms-media'), { recursive: true })
      await writeFile(path.join(out, 'index.html'), html({ cmsPosts: [] }))
      await writeFile(path.join(out, 'blog.html'), html({ cmsPosts: [] }))
      await writeFile(path.join(out, 'partners.html'), html({ cmsPartners: null }))
      await assert.rejects(verifyWebsite(out, snapshot, assets), /partners page/)
      await writeFile(path.join(out, 'partners.html'), html({ cmsPartners: partners }))
      assert.equal(await verifyWebsite(out, snapshot, assets), 0)
    })

    await t.test('hiding, moving and draft edits', async () => {
      const [trainor, altium, ims] = [await named('Trainor'), await named('Altium'), await named('IMS')]
      await payload.update({ collection: 'partners', id: trainor.id, data: { hidden: true, _status: 'published' } })
      await payload.update({ collection: 'partners', id: altium.id, data: { order: 5, _status: 'published' } })
      await payload.update({ collection: 'partners', id: ims.id, draft: true, data: { name: 'PRIVATE_DRAFT_NAME', tier: 'platinum', _status: 'draft' } })
      const content = await publishedContent(payload)
      assert.notEqual(content.contentHash, firstHash)
      const partners = content.partners.project(logo => 'logo-' + logo.id)!
      const silver = partners.filter(partner => partner.tier === 'silver').map(partner => partner.name)
      assert.equal(silver[0], 'Altium')
      assert.ok(!silver.includes('Trainor'), 'a hidden partner leaves the website')
      assert.ok(silver.includes('IMS'), 'the published copy stays while a draft is open')
      assert.ok(!JSON.stringify(partners).includes('PRIVATE_DRAFT_NAME'))
      assert.equal((await named('Trainor')).name, 'Trainor', 'hidden partners are kept in the CMS')

      // Publishing the draft moves IMS to Platinum.
      await payload.update({ collection: 'partners', id: ims.id, data: { name: 'IMS', tier: 'platinum', order: 30, _status: 'published' } })
      const after = (await publishedContent(payload)).partners.project(logo => 'logo-' + logo.id)!
      assert.deepEqual(after.filter(partner => partner.tier === 'platinum').map(partner => partner.name), ['CSEM', 'AIKO', 'IMS'])

      // Hiding every partner keeps an empty list (not the built-in one): they are still managed in the CMS.
      await payload.update({ collection: 'partners', where: { id: { exists: true } }, data: { hidden: true, _status: 'published' } })
      assert.deepEqual((await publishedContent(payload)).partners.project(logo => 'logo-' + logo.id), [])
    })

    await t.test('only administrators can see and change partners and their logos', async () => {
      const admin = await member('admin')
      const publisher = await member('publisher')
      const csem = await named('CSEM')
      assert.equal((await payload.find({ collection: 'partners', overrideAccess: false, user: admin, limit: 1 })).totalDocs, partnerList.length)
      await assert.rejects(payload.find({ collection: 'partners', overrideAccess: false, user: publisher }))
      await assert.rejects(payload.find({ collection: 'partners', overrideAccess: false }))
      await assert.rejects(payload.find({ collection: 'partner-logos', overrideAccess: false }))
      await assert.rejects(payload.update({ collection: 'partners', id: csem.id, overrideAccess: false, user: publisher, data: { name: 'Changed' } }))
      await assert.rejects(payload.create({ collection: 'partners', overrideAccess: false, user: publisher,
        data: { name: 'New', tier: 'gold', order: 10, logo: csem.logo as number, _status: 'published' } as Partner }))
      // A logo in use cannot be deleted, so a published partner never loses it.
      await assert.rejects(payload.delete({ collection: 'partner-logos', id: csem.logo as number, overrideAccess: false, user: admin }))
      const link = await payload.update({ collection: 'partners', id: csem.id, overrideAccess: false, user: admin, data: { link: 'https://www.csem.ch/', _status: 'published' } })
      assert.equal(link.link, 'https://www.csem.ch/')
      await assert.rejects(payload.update({ collection: 'partners', id: csem.id, overrideAccess: false, user: admin, data: { link: 'javascript:alert(1)', _status: 'published' } }))
    })

    await t.test('logos must be plain pictures', async () => {
      for (const name of (await readdir(logoDir)).filter(file => file.endsWith('.svg'))) {
        assert.equal(safeSvg(await readFile(path.join(logoDir, name))), true, name)
      }
      const svg = (body: string) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' + body + '</svg>')
      for (const body of ['<script>alert(1)</script>', '<rect onload="alert(1)"/>', '<foreignObject><p>x</p></foreignObject>',
        '<image href="https://tracker.example/x.png"/>', '<a href="javascript:alert(1)"><rect/></a>', '<rect style="fill:url(https://x.example/a)"/>']) {
        assert.equal(safeSvg(svg(body)), false, body)
      }
      assert.equal(safeSvg(svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/>')), true)
      const unsafe = svg('<image href="https://tracker.example/x.png"/>')
      await assert.rejects(payload.create({ collection: 'partner-logos', overrideAccess: true, data: {},
        file: { data: unsafe, mimetype: 'image/svg+xml', name: 'tracker.svg', size: unsafe.length } }))
    })

    await t.test('white logos, which vanish on the light background, are refused (#252)', async () => {
      for (const name of await readdir(logoDir)) {
        assert.equal(await whiteLogo(await readFile(path.join(logoDir, name))), false, name)
      }
      const drawing = (fill: string) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20">'
        + `<rect x="2" y="2" width="36" height="6" fill="${fill}"/><circle cx="10" cy="14" r="4" fill="${fill}"/></svg>`)
      assert.equal(await whiteLogo(drawing('#ffffff')), true, 'white SVG')
      assert.equal(await whiteLogo(drawing('#002773')), false, 'navy SVG')
      const whitePng = await sharp(drawing('#fff')).png().toBuffer()
      assert.equal(await whiteLogo(whitePng), true, 'white PNG on transparent')
      assert.equal(await whiteLogo(await sharp(drawing('#fff')).flatten({ background: '#1d2c58' }).jpeg().toBuffer()), false, 'white on a dark box')
      assert.equal(await whiteLogo(Buffer.from('not a picture')), false)
      await assert.rejects(payload.create({ collection: 'partner-logos', overrideAccess: true, data: {},
        file: { data: whitePng, mimetype: 'image/png', name: 'white.png', size: whitePng.length } }), /logo is white/)
    })
  } finally {
    await payload.destroy()
  }
})
