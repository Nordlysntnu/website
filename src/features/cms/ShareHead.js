import Head from 'next/head';
import { shareTags } from './share.mjs';

// Description, canonical address and the preview card for links shared on LinkedIn, Slack and Facebook.
// Pages kept out of search engines have no address, so they get no canonical link.
export function ShareHead({ share }) {
    return <Head>
        {share.url && <link rel="canonical" href={share.url} key="canonical" />}
        {shareTags(share).map(([attribute, key, content]) => <meta key={key} {...{ [attribute]: key }} content={content} />)}
    </Head>;
}
