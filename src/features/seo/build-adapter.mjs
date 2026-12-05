import path from 'node:path';
import { writeSearchFiles } from './sitemap.mjs';

// Next.js build adapter (adapterPath in next.config.js) that adds robots.txt and sitemap.xml to out/ (#209).
// Next.js calls onBuildComplete at the end of every `next build`, after the static export. That covers
// both `npm run build` in GitHub Actions and the CMS publisher, which runs `next build` directly
// (cms/src/publishing/build.mjs), so an npm postbuild script would not run there.
export default {
    name: 'nordlys-search-files',
    async onBuildComplete({ outputs, projectDir }) {
        const home = outputs.staticFiles.find((file) => file.pathname === '/index');
        if (!home) throw new Error('No exported home page to add robots.txt and sitemap.xml to.');
        const entries = await writeSearchFiles({ projectDir, outDir: path.dirname(home.filePath) });
        console.log(`Wrote robots.txt and sitemap.xml with ${entries.length} addresses.`);
    },
};
