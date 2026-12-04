// robots.txt and sitemap.xml for search engines (#209). build-adapter.mjs calls writeSearchFiles()
// after every `next build`, so both files are written to out/ next to the exported pages.
import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SITE_URL, articleShare } from '../cms/share.mjs';

/**
 * Pages kept out of search engines. They carry a noindex tag and are left out of the sitemap, but are
 * not blocked in robots.txt: a blocked page is never fetched, so its noindex would never be read.
 */
export const NOT_IN_SEARCH = ['/adopt/diploma', '/cv', '/memberlogin'];

const PAGE_FILE = /\.(js|jsx|ts|tsx)$/;
// Next.js files under src/pages that are not pages of their own.
const NEXT_FILES = new Set(['/_app', '/_document', '/_error', '/404', '/500']);

/** The live address of a page: https://www.nordlysntnu.no/ for the home page, no trailing slash or .html elsewhere. */
export function pageUrl(route) {
    return new URL(route, SITE_URL).href;
}

/** Every file under src/pages (or another folder), relative to it and with / between folders. */
export async function listPageFiles(dir) {
    return (await readdir(dir, { recursive: true })).map((file) => file.split('\\').join('/'));
}

/**
 * The routes of the public pages, home page first, from the file names under src/pages:
 * 'index.js' is '/', 'adopt/diploma.js' is '/adopt/diploma'. A new page is included unless it is in
 * NOT_IN_SEARCH. Dynamic routes ([id].js), API routes and 404/_app/_document are left out.
 */
export function publicPages(files) {
    const routes = files
        .map((file) => file.split('\\').join('/'))
        .filter((file) => PAGE_FILE.test(file))
        .map((file) => '/' + file.replace(PAGE_FILE, '').replace(/(^|\/)index$/, ''))
        .filter((route) => !route.includes('[') && route !== '/api' && !route.startsWith('/api/'))
        .filter((route) => !NEXT_FILES.has(route) && !NOT_IN_SEARCH.includes(route));
    return [...new Set(routes)].sort();
}

/**
 * The published articles in an exported blog.html: the list the page was built with, which
 * src/pages/blog/[id].js also exports one page for. Empty when the build had no CMS snapshot.
 */
export function exportedPosts(blogHtml) {
    const match = /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(blogHtml);
    if (!match) throw new Error('The exported blog page has no Next.js data.');
    const posts = JSON.parse(match[1]).props?.pageProps?.cmsPosts;
    return Array.isArray(posts) ? posts : [];
}

/**
 * The sitemap rows: each public page, then each published article at its canonical address
 * (/blog/<slug>, the same as the article's canonical tag) with its publishing date.
 */
export function sitemapEntries({ pages, posts }) {
    const entries = pages.map((route) => ({ url: pageUrl(route), lastmod: null }));
    for (const post of posts || []) {
        // Old posts not imported into the CMS only know their month, so they get no lastmod rather than a made-up day.
        const date = String(post.id).startsWith('legacy-') ? NaN : Date.parse(post.publishedAt);
        entries.push({ url: articleShare(post).url, lastmod: Number.isFinite(date) ? new Date(date).toISOString() : null });
    }
    const seen = new Set();
    return entries.filter(({ url }) => !seen.has(url) && seen.add(url));
}

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
export const escapeXml = (value) => String(value).replace(/[&<>"']/g, (char) => XML_ENTITIES[char]);

/** The sitemap in the sitemaps.org format. */
export function sitemapXml(entries) {
    const rows = entries.map(({ url, lastmod }) => '  <url>\n    <loc>' + escapeXml(url) + '</loc>\n' +
        (lastmod ? '    <lastmod>' + escapeXml(lastmod) + '</lastmod>\n' : '') + '  </url>\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows.join('') + '</urlset>\n';
}

/** robots.txt: everything may be crawled (hidden pages use noindex, see NOT_IN_SEARCH), and where the sitemap is. */
export function robotsTxt() {
    return ['User-agent: *', 'Allow: /', '', 'Sitemap: ' + pageUrl('/sitemap.xml'), ''].join('\n');
}

const exportedFile = (outDir, url) => path.join(outDir, ...((decodeURIComponent(new URL(url).pathname).slice(1) || 'index') + '.html').split('/'));

/**
 * Writes robots.txt and sitemap.xml to an exported site. Pages come from src/pages in projectDir,
 * articles from the exported blog.html. Fails if an address in the sitemap has no exported page.
 */
export async function writeSearchFiles({ projectDir, outDir }) {
    const pages = publicPages(await listPageFiles(path.join(projectDir, 'src', 'pages')));
    if (!pages.includes('/')) throw new Error('The sitemap found no home page in src/pages.');
    const posts = exportedPosts(await readFile(path.join(outDir, 'blog.html'), 'utf8'));
    const entries = sitemapEntries({ pages, posts });
    for (const { url } of entries) {
        await access(exportedFile(outDir, url)).catch(() => { throw new Error('The sitemap lists ' + url + ', but the build exported no page for it.'); });
    }
    await writeFile(path.join(outDir, 'robots.txt'), robotsTxt());
    await writeFile(path.join(outDir, 'sitemap.xml'), sitemapXml(entries));
    return entries;
}
