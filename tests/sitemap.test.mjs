import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { articleShare } from '../src/features/cms/share.mjs';
import adapter from '../src/features/seo/build-adapter.mjs';
import { NOT_IN_SEARCH, escapeXml, exportedPosts, listPageFiles, pageUrl, publicPages, robotsTxt, sitemapEntries, sitemapXml, writeSearchFiles } from '../src/features/seo/sitemap.mjs';

const legacy = { id: 'legacy-0123456789abcdef0123', slug: 'legacy-0123456789abcdef0123', title: 'Old', publishedAt: '2025-04-01T00:00:00.000Z' };
const imported = { id: 7, slug: 'legacy-bbcacfcd17380541660e', title: 'Concept review', publishedAt: '2026-10-20T10:00:00.000Z' };
const article = { id: 12, slug: '12', title: 'New', publishedAt: '2026-11-15T08:30:00.000Z' };
const nextData = (pageProps) => `<html><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></body></html>`;

test('page addresses use www, a slash only for the home page and no .html', () => {
    assert.equal(pageUrl('/'), 'https://www.nordlysntnu.no/');
    assert.equal(pageUrl('/about'), 'https://www.nordlysntnu.no/about');
    assert.equal(pageUrl('/sitemap.xml'), 'https://www.nordlysntnu.no/sitemap.xml');
});

test('public pages come from the page files, without Next.js files, dynamic routes or hidden pages', () => {
    const files = ['index.js', 'about.js', 'adopt.js', 'adopt/diploma.js', 'adopt', 'blog.js', 'blog/[id].js', '[group].js', 'cv.js',
        'memberlogin.js', '404.js', '500.tsx', '_app.js', '_document.js', 'api/hello.js', 'news/index.tsx', 'events\\summer.jsx', 'styles.module.css', 'notes.md'];
    assert.deepEqual(publicPages(files), ['/', '/about', '/adopt', '/blog', '/events/summer', '/news']);
});

test('the site\'s public pages are the ones in src/pages that are not kept out of search', async () => {
    const pages = publicPages(await listPageFiles(fileURLToPath(new URL('../src/pages', import.meta.url))));
    // A new page in src/pages lands in the sitemap. If it should stay out of search, add it to NOT_IN_SEARCH in src/features/seo/sitemap.mjs.
    assert.deepEqual(pages, ['/', '/about', '/adopt', '/blog', '/join', '/partners', '/team', '/terms']);
    for (const route of NOT_IN_SEARCH) assert.ok(!pages.includes(route), route);
});

test('articles are listed once at their canonical slug address with their date', () => {
    const entries = sitemapEntries({ pages: ['/', '/blog'], posts: [article, imported, legacy, { ...article }] });
    assert.deepEqual(entries.map((entry) => entry.url), [
        'https://www.nordlysntnu.no/',
        'https://www.nordlysntnu.no/blog',
        'https://www.nordlysntnu.no/blog/12',
        'https://www.nordlysntnu.no/blog/legacy-bbcacfcd17380541660e',
        'https://www.nordlysntnu.no/blog/legacy-0123456789abcdef0123',
    ]);
    assert.ok(!entries.some((entry) => entry.url.endsWith('/blog/7')), 'not the number of an imported article');
    for (const post of [article, imported, legacy]) assert.ok(entries.some((entry) => entry.url === articleShare(post).url), 'same address as the canonical tag');
    assert.equal(entries[3].lastmod, '2026-10-20T10:00:00.000Z');
    assert.equal(entries[0].lastmod, null);
    assert.equal(entries.find((entry) => entry.url.endsWith(legacy.slug)).lastmod, null, 'no made-up day for month-only legacy posts');
    assert.equal(sitemapEntries({ pages: [], posts: [{ ...article, publishedAt: 'soon' }] })[0].lastmod, null, 'no date when it is not known');
    assert.deepEqual(sitemapEntries({ pages: ['/'], posts: null }).map((entry) => entry.url), ['https://www.nordlysntnu.no/']);
});

test('the sitemap is sitemaps.org XML with every value escaped', () => {
    assert.equal(escapeXml(`a&b<c>"d'`), 'a&amp;b&lt;c&gt;&quot;d&apos;');
    const xml = sitemapXml([{ url: 'https://www.nordlysntnu.no/?a=1&b=<2>', lastmod: null }, { url: 'https://www.nordlysntnu.no/blog/12', lastmod: '2026-11-15T08:30:00.000Z' }]);
    assert.equal(xml, [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        '    <loc>https://www.nordlysntnu.no/?a=1&amp;b=&lt;2&gt;</loc>',
        '  </url>',
        '  <url>',
        '    <loc>https://www.nordlysntnu.no/blog/12</loc>',
        '    <lastmod>2026-11-15T08:30:00.000Z</lastmod>',
        '  </url>',
        '</urlset>',
        '',
    ].join('\n'));
});

test('robots.txt allows everything, so the noindex tags can be read, and names the sitemap', () => {
    assert.equal(robotsTxt(), 'User-agent: *\nAllow: /\n\nSitemap: https://www.nordlysntnu.no/sitemap.xml\n');
    assert.deepEqual(NOT_IN_SEARCH, ['/adopt/diploma', '/cv', '/memberlogin']);
});

test('the articles are read from the exported blog page', () => {
    assert.deepEqual(exportedPosts(nextData({ cmsPosts: [article], cmsError: null })), [article]);
    assert.deepEqual(exportedPosts(nextData({})), [], 'a build without the CMS has no article pages');
    assert.throws(() => exportedPosts('<html></html>'), /no Next.js data/);
});

async function exportedSite(posts) {
    const root = await mkdtemp(path.join(tmpdir(), 'nordlys-sitemap-'));
    const pages = path.join(root, 'src', 'pages');
    const out = path.join(root, 'out');
    await mkdir(path.join(pages, 'blog'), { recursive: true });
    await mkdir(path.join(out, 'blog'), { recursive: true });
    for (const file of ['index.js', 'about.js', 'blog.js', 'cv.js', '404.js', 'blog/[id].js']) await writeFile(path.join(pages, file), '');
    for (const file of ['index.html', 'about.html', 'cv.html', '404.html', 'blog/12.html', 'blog/7.html', 'blog/legacy-bbcacfcd17380541660e.html']) await writeFile(path.join(out, file), '');
    await writeFile(path.join(out, 'blog.html'), nextData({ cmsPosts: posts, cmsError: null }));
    return { root, out };
}

test('the build writes robots.txt and a sitemap of exported pages only', async () => {
    const { root, out } = await exportedSite([article, imported]);
    try {
        const entries = await writeSearchFiles({ projectDir: root, outDir: out });
        assert.equal(entries.length, 5);
        assert.equal(await readFile(path.join(out, 'robots.txt'), 'utf8'), robotsTxt());
        const xml = await readFile(path.join(out, 'sitemap.xml'), 'utf8');
        assert.equal(xml, sitemapXml(entries));
        assert.match(xml, /<loc>https:\/\/www\.nordlysntnu\.no\/blog\/legacy-bbcacfcd17380541660e<\/loc>/);
        assert.doesNotMatch(xml, /\/cv<|\/404|\/blog\/7<|\.html|\[id\]/);

        await writeFile(path.join(out, 'blog.html'), nextData({ cmsPosts: [{ ...article, id: 99, slug: '99' }], cmsError: null }));
        await assert.rejects(writeSearchFiles({ projectDir: root, outDir: out }), /blog\/99, but the build exported no page/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('next.config.js runs the build adapter, which writes the files next to the exported home page', async () => {
    const config = createRequire(import.meta.url)('../next.config.js')('phase-production-build');
    assert.equal(path.resolve(config.adapterPath), path.resolve(fileURLToPath(new URL('../src/features/seo/build-adapter.mjs', import.meta.url))));
    assert.equal(typeof adapter.onBuildComplete, 'function');
    const { root, out } = await exportedSite([]);
    try {
        await adapter.onBuildComplete({ projectDir: root, outputs: { staticFiles: [{ pathname: '/about', filePath: path.join(out, 'about.html') }, { pathname: '/index', filePath: path.join(out, 'index.html') }] } });
        assert.equal(await readFile(path.join(out, 'robots.txt'), 'utf8'), robotsTxt());
        assert.match(await readFile(path.join(out, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/www\.nordlysntnu\.no\/about<\/loc>/);
        await assert.rejects(adapter.onBuildComplete({ projectDir: root, outputs: { staticFiles: [] } }), /No exported home page/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
