import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildProjects } from '../src/features/team/teamData.mjs';
import { TEAM_PHOTO_PLACEHOLDER, publicTeamProfile, publicTeamProject, teamLink, validateTeam } from '../src/features/team/team-cms.mjs';
import { readWebsiteTeam } from '../src/features/team/snapshot-team.mjs';

const photo = (n, ext = 'webp') => '/cms-media/' + String(n).padStart(64, 'a') + '.' + ext;
const snapshotFile = (value) => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'nordlys-team-')), 'snapshot.json');
    writeFileSync(file, JSON.stringify(value));
    return file;
};
const team = {
    profiles: [
        { id: 7, name: 'Leader', image: photo(1), fullImage: photo(2, 'jpg'), email: 'leader@nordlysntnu.no', phone: '+4712345678', private: 'x' },
        { id: 9, name: 'Advisor', image: TEAM_PHOTO_PLACEHOLDER, fullImage: TEAM_PHOTO_PLACEHOLDER, imageCredit: 'NTNU', imageSource: 'https://www.ntnu.no/ansatte/x' },
    ],
    projects: [{ year: 2028, name: 'Project 2028', groups: ['Board', 'Technical advisors'], members: [
        { id: 7, title: 'Project Leader', group: ['Board'], phone: null }, { id: 9, title: 'Advisor', group: ['Technical advisors'] }] }],
};

test('the team page reads the team from the CMS snapshot, and keeps its JSON files without one (#174)', async () => {
    assert.equal(await readWebsiteTeam({ env: {} }), null);
    assert.equal(await readWebsiteTeam({ env: { NORDLYS_CMS_SNAPSHOT: snapshotFile({ schema: 1, posts: [], managedLegacyKeys: [] }) } }), null);
    const read = await readWebsiteTeam({ env: { NORDLYS_CMS_SNAPSHOT: snapshotFile({ schema: 1, posts: [], managedLegacyKeys: [], team }) } });
    assert.equal('private' in read.profiles[0], false);
    const [project] = buildProjects(read.profiles, read.projects);
    assert.deepEqual(project.members.map((m) => [m.name, m.title, m.phone ?? null]), [['Leader', 'Project Leader', null], ['Advisor', 'Advisor', null]]);
    assert.equal(project.members[1].imageCredit, 'NTNU');
});

test('a snapshot team with foreign photos, unsafe links or broken memberships is refused', () => {
    assert.equal(validateTeam(team).profiles.length, 2);
    const profile = (change) => ({ ...team, profiles: [{ ...team.profiles[0], ...change }, team.profiles[1]] });
    for (const change of [{ image: 'https://tracker.example/x.webp' }, { fullImage: '/cms-media/../x.jpg' }, { linkedin: 'javascript:alert(1)' },
        { email: 'x" onmouseover="y@z.no' }, { phone: 'tel:1' }, { imageSource: 'data:text/html,x' }, { id: 0 }, { name: ' ' }]) {
        assert.throws(() => validateTeam(profile(change)), /Invalid snapshot team member/, JSON.stringify(change));
    }
    const project = (change) => ({ ...team, projects: [{ ...team.projects[0], ...change }] });
    assert.throws(() => validateTeam(project({ members: [{ id: 8, title: '', group: ['Board'] }] })), /Unknown member/);
    assert.throws(() => validateTeam(project({ members: [{ id: 7, title: '', group: ['Elsewhere'] }] })), /Unknown group/);
    assert.throws(() => validateTeam({ profiles: [], projects: [] }), /Invalid snapshot team/);
});

test('the CMS publishes only public fields, and members only once they are published', () => {
    const doc = { id: 3, _status: 'published', name: ' Name ', email: 'a@b.no', linkedin: 'www.linkedin.com/in/a', phone: '+47 123 45 678',
        photoCredit: '', photoSource: 'https://x.no/', createdAt: 'x', updatedAt: 'y' };
    assert.deepEqual(publicTeamProfile(doc, null), { id: 3, name: 'Name', image: TEAM_PHOTO_PLACEHOLDER, fullImage: TEAM_PHOTO_PLACEHOLDER,
        email: 'a@b.no', linkedin: 'https://www.linkedin.com/in/a', phone: '+4712345678' });
    assert.throws(() => publicTeamProfile({ ...doc, _status: 'draft' }, null));
    const year = { year: 2028, _status: 'published', name: '', groups: [{ name: 'Board' }],
        members: [{ member: 3, title: 'Leader', groups: ['Board', 'Gone'], hidePhone: true }, { member: { id: 4 }, title: 'Draft only', groups: ['Board'] }] };
    assert.deepEqual(publicTeamProject(year, new Set([3])),
        { year: 2028, name: 'Project 2028', groups: ['Board'], members: [{ id: 3, title: 'Leader', group: ['Board'], phone: null }] });
    assert.equal(teamLink('https://www.linkedin.com/in/x'), 'https://www.linkedin.com/in/x');
    assert.equal(teamLink('localhost'), null);
});

test('the team page asks for the snapshot and passes the team on', () => {
    const page = readFileSync(new URL('../src/pages/team.js', import.meta.url), 'utf8');
    assert.match(page, /readWebsiteTeam\(\)/);
    assert.match(page, /<TeamOverview projects=\{projects\} \/>/);
});
