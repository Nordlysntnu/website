import Head from 'next/head';
import { ShareHead } from '@features/cms/ShareHead';
import { pageShare } from '@features/cms/share.mjs';

// The <title> of a page with its description, canonical address and share card (#208, #211, #212).
// Give `path` for an ordinary page (the wording is in pages.mjs) or a ready `share`, as the blog does.
// `title` replaces the share title in the browser tab, and `structuredData` is JSON from structured-data.mjs.
export default function PageHead({ path, share = pageShare(path), title = share.title, structuredData = null }) {
    return <>
        <Head>
            <title key="title">{title}</title>
            <link rel="icon" href="/favicon.ico" key="icon" />
            {structuredData && <script type="application/ld+json" key="structured-data" dangerouslySetInnerHTML={{ __html: structuredData }} />}
        </Head>
        <ShareHead share={share} />
    </>;
}
