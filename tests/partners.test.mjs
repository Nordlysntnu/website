import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { partnerList, partnerOrder } from '../src/features/partners/partner-list.mjs';
import { PARTNER_TIERS, partnerLink, partnerSections, validatePartners } from '../src/features/partners/partners.mjs';
import { readWebsitePartners } from '../src/features/partners/snapshot-partners.mjs';

const logo = (n) => '/cms-media/' + String(n).padStart(64, 'a') + '.svg';
const snapshotFile = (value) => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'nordlys-partners-')), 'snapshot.json');
    writeFileSync(file, JSON.stringify(value));
    return file;
};

test('the built-in partner list has the 9 current sponsors, 31 earlier partners and a logo file for each (#175, #254)', () => {
    assert.equal(partnerList.length, 40);
    assert.equal(partnerList.filter((partner) => !partner.hidden).length, 9);
    assert.equal(new Set(partnerList.map((partner) => partner.name)).size, partnerList.length);
    for (const partner of partnerList) {
        assert.ok(existsSync(new URL('../src/features/partners/sponsor-logos/' + partner.logo, import.meta.url)), partner.logo);
        assert.ok(PARTNER_TIERS.some((tier) => tier.value === partner.tier), partner.name);
        assert.equal(partnerLink(partner.link), partner.link, partner.name);
    }
    assert.deepEqual(partnerOrder([{ tier: 'gold' }, { tier: 'silver' }, { tier: 'gold' }]), [10, 10, 20]);
});

test('the page shows the tiers in order, and partners by position, then name', () => {
    const sections = partnerSections([
        { id: 1, name: 'B', tier: 'other', order: 10 }, { id: 2, name: 'A', tier: 'other', order: 10 },
        { id: 3, name: 'C', tier: 'platinum', order: 20 }, { id: 4, name: 'D', tier: 'platinum', order: 5 },
    ]);
    assert.deepEqual(sections.map((section) => section.title), ['Platinum Sponsors', 'Other Collaboration Partners']);
    assert.deepEqual(sections.map((section) => section.partners.map((partner) => partner.name)), [['D', 'C'], ['A', 'B']]);
});

test('the website reads partners from the CMS snapshot, and keeps its built-in list without one', async () => {
    assert.equal(await readWebsitePartners({ env: {} }), null);
    assert.equal(await readWebsitePartners({ env: { NORDLYS_CMS_SNAPSHOT: snapshotFile({ schema: 1, posts: [], managedLegacyKeys: [] }) } }), null);
    const partners = [
        { id: 2, name: 'Second', tier: 'gold', order: 10, link: null, description: '', logo: logo(2), private: 'x' },
        { id: 1, name: 'First', tier: 'platinum', order: 20, link: 'https://example.no/', description: 'One\n\nTwo', logo: logo(1) },
    ];
    const read = await readWebsitePartners({ env: { NORDLYS_CMS_SNAPSHOT: snapshotFile({ schema: 1, posts: [], managedLegacyKeys: [], partners }) } });
    assert.deepEqual(read.map((partner) => partner.name), ['First', 'Second']);
    assert.equal('private' in read[1], false);
    assert.deepEqual(await readWebsitePartners({ env: { NORDLYS_CMS_SNAPSHOT: snapshotFile({ schema: 1, posts: [], managedLegacyKeys: [], partners: [] }) } }), []);
});

test('a snapshot partner with an unsafe link, a foreign logo or an unknown tier is refused', () => {
    const valid = { id: 1, name: 'Partner', tier: 'gold', order: 10, link: 'https://example.no/', description: '', logo: logo(1) };
    assert.equal(validatePartners([valid]).length, 1);
    for (const change of [{ link: 'javascript:alert(1)' }, { logo: 'https://tracker.example/logo.png' }, { logo: '/cms-media/../x.svg' },
        { tier: 'diamond' }, { id: 0 }, { name: ' ' }]) {
        assert.throws(() => validatePartners([{ ...valid, ...change }]), /Invalid snapshot partner/, JSON.stringify(change));
    }
    assert.throws(() => validatePartners([valid, valid]), /Invalid snapshot partner/);
});
