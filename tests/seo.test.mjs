import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { TEXT } from '../src/features/adopt/text.mjs';
import { pageShare, shareTags, SITE_URL } from '../src/features/cms/share.mjs';
import { DEFAULT_IMAGE, PAGES } from '../src/features/seo/pages.mjs';

const pagesDir = new URL('../src/pages/', import.meta.url);
const pageFiles = readdirSync(pagesDir, { recursive: true }).map((file) => file.replaceAll('\\', '/')).filter((file) => file.endsWith('.js'));
// Every route the site exports. Blog stories get their wording from the CMS (articleShare).
const routes = pageFiles.filter((file) => !/^_|^blog\/\[id\]/.test(file))
    .map((file) => '/' + file.replace(/\.js$/, '').replace(/(^|\/)index$/, ''));
const HIDDEN = ['/adopt/diploma', '/cv', '/memberlogin', '/[group]', '/404'];
const tagsOf = (share) => Object.fromEntries(shareTags(share).map(([, key, content]) => [key, content]));

test('every page has a title and description in seo/pages.mjs', () => {
    assert.deepEqual(Object.keys(PAGES).sort(), routes.sort());
});

test('pages set their title through PageHead, never a bare <title>', () => {
    for (const file of pageFiles) {
        assert.doesNotMatch(readFileSync(new URL(file, pagesDir), 'utf8'), /<title/, file);
    }
});

test('titles are unique and say Nordlys NTNU', () => {
    const titles = Object.values(PAGES).map((page) => page.title).filter(Boolean);
    assert.equal(new Set(titles).size, titles.length, 'no two pages share a title');
    for (const title of titles) assert.match(title, /Nordlys NTNU/);
    assert.match(PAGES['/'].title, /^Nordlys NTNU – /);
    for (const [path, page] of Object.entries(PAGES)) {
        if (!page.title) assert.equal(path, '/adopt/diploma', 'only the diploma makes its own title');
    }
});

test('descriptions are unique, 70-160 characters and use Norwegian search words', () => {
    const descriptions = Object.values(PAGES).map((page) => page.description);
    assert.equal(new Set(descriptions).size, descriptions.length);
    for (const [path, { description }] of Object.entries(PAGES)) {
        assert.ok(description.length >= 70 && description.length <= 160, `${path}: ${description.length} characters`);
        assert.equal(description, description.trim().replace(/\s+/g, ' '), `${path}: one line without extra spaces`);
    }
    assert.match(PAGES['/'].description, /solcellebil-lag/);
    assert.match(PAGES['/'].description, /Trondheim/);
});

test('canonical addresses use www, without a trailing slash or .html', () => {
    assert.equal(SITE_URL, 'https://www.nordlysntnu.no');
    assert.equal(pageShare('/').url, 'https://www.nordlysntnu.no/');
    for (const path of routes.filter((route) => !HIDDEN.includes(route))) {
        const { url } = pageShare(path);
        assert.equal(url, path === '/' ? `${SITE_URL}/` : SITE_URL + path);
        assert.doesNotMatch(url.slice(SITE_URL.length + 1), /\/$|\.html$/, url);
    }
    assert.equal(pageShare('/about').url, 'https://www.nordlysntnu.no/about');
    assert.throws(() => pageShare('/missing'), /seo\/pages\.mjs/);
});

test('ordinary pages get a share card with a picture', () => {
    const tags = tagsOf(pageShare('/about'));
    assert.equal(tags.description, PAGES['/about'].description);
    assert.equal(tags['og:title'], 'About us · Nordlys NTNU');
    assert.equal(tags['og:description'], tags.description);
    assert.equal(tags['og:url'], 'https://www.nordlysntnu.no/about');
    assert.equal(tags['og:type'], 'website');
    assert.equal(tags['og:image'], `${SITE_URL}${DEFAULT_IMAGE.url}`);
    assert.equal(tags['og:image:width'], '2048');
    assert.equal(tags['og:image:height'], '1365');
    assert.equal(tags['twitter:card'], 'summary_large_image');
    assert.equal(tags.robots, undefined);
    assert.equal(tagsOf(pageShare('/team'))['og:image'], `${SITE_URL}/members/group-photos/compressed/P2026_Group.jpg`);
});

test('the share pictures exist and have the sizes the tags give', async () => {
    const images = [DEFAULT_IMAGE, ...Object.values(PAGES).map((page) => page.image).filter(Boolean)];
    for (const image of new Set(images)) {
        const { width, height } = await sharp(fileURLToPath(new URL(`../public${image.url}`, import.meta.url))).metadata();
        assert.deepEqual({ width, height }, { width: image.width, height: image.height }, image.url);
        assert.ok(width >= 1200, `${image.url} is wide enough for a large card`);
        assert.ok(image.alt, `${image.url} has a description`);
    }
});

test('the diploma, CV portal, member login, group page and 404 are kept out of search engines', () => {
    assert.deepEqual(Object.keys(PAGES).filter((path) => PAGES[path].robots).sort(), [...HIDDEN].sort());
    for (const path of HIDDEN) {
        const share = pageShare(path);
        assert.equal(share.url, null, `${path} has no canonical address`);
        const tags = tagsOf(share);
        assert.match(tags.robots, /^noindex/);
        assert.equal(tags.description, PAGES[path].description);
        assert.deepEqual(Object.keys(tags).sort(), ['description', 'robots'], `${path} has no share card`);
    }
});

test('the adopt page title matches its English text, which the page shows first', () => {
    assert.equal(PAGES['/adopt'].title, TEXT.en.page.title);
    assert.match(TEXT.nb.page.title, /· Nordlys NTNU$/);
});
