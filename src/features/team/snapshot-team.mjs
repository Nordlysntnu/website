import { readFile } from 'node:fs/promises';
import { validateTeam } from './team-cms.mjs';

// Build-time only: the team page calls this from getStaticProps, so node:fs never reaches the browser bundle.
/**
 * The team from the CMS snapshot, or null when the page should use the JSON files in data/: no snapshot
 * (local builds), or a snapshot from before the CMS managed the team.
 */
export async function readWebsiteTeam({ env = process.env } = {}) {
    if (!env.NORDLYS_CMS_SNAPSHOT) return null;
    const snapshot = JSON.parse(await readFile(env.NORDLYS_CMS_SNAPSHOT, 'utf8'));
    return snapshot?.team === undefined ? null : validateTeam(snapshot.team);
}
