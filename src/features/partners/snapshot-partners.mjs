import { readFile } from 'node:fs/promises';
import { validatePartners } from './partners.mjs';

// Build-time only: the page calls this from getStaticProps, so node:fs never reaches the browser bundle.
/**
 * The partners from the CMS snapshot, or null when the page should use its built-in list: no snapshot
 * (local builds), or a snapshot from before the CMS managed partners.
 */
export async function readWebsitePartners({ env = process.env } = {}) {
    if (!env.NORDLYS_CMS_SNAPSHOT) return null;
    const snapshot = JSON.parse(await readFile(env.NORDLYS_CMS_SNAPSHOT, 'utf8'));
    return snapshot?.partners === undefined ? null : validatePartners(snapshot.partners);
}
