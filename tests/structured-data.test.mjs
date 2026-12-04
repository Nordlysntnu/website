import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { jsonLd, organizationData } from '../src/features/seo/structured-data.mjs';
import { ORGANIZATION } from '../src/features/ui/organization.mjs';

const logo = '/_next/static/media/Logo.0a1b2c3d.png';

test('the home page describes Nordlys as an organisation for search engines', () => {
    const data = JSON.parse(jsonLd(organizationData(ORGANIZATION, { logo })));
    assert.equal(data['@context'], 'https://schema.org');
    assert.equal(data['@type'], 'Organization');
    assert.equal(data.name, 'Nordlys NTNU');
    assert.equal(data.alternateName, 'Nordlys Solar Racing');
    assert.equal(data.url, 'https://www.nordlysntnu.no/');
    assert.equal(data.logo, `https://www.nordlysntnu.no${logo}`);
    assert.equal(data.taxID, '931575953');
    assert.deepEqual(data.address, { '@type': 'PostalAddress', streetAddress: 'Klæbuveien 153', postalCode: '7031', addressLocality: 'Trondheim', addressCountry: 'NO' });
    assert.ok(data.description.length >= 70);
});

test('sameAs lists the Instagram, Facebook and LinkedIn accounts from the footer', () => {
    const { sameAs } = organizationData(ORGANIZATION, { logo });
    assert.deepEqual(sameAs, [ORGANIZATION.social.instagram, ORGANIZATION.social.linkedin, ORGANIZATION.social.facebook]);
    for (const site of ['instagram.com', 'facebook.com', 'linkedin.com']) {
        assert.ok(sameAs.some((url) => new URL(url).protocol === 'https:' && new URL(url).hostname === `www.${site}`), site);
    }
    const footer = readFileSync(new URL('../src/features/ui/Footer.js', import.meta.url), 'utf8');
    assert.match(footer, /ORGANIZATION\.social\.instagram/);
});

test('no text can close the script tag the JSON sits in', () => {
    const data = { name: '</script><script>alert(1)</script>', note: 'A & B > C', line: 'a\u2028b' };
    const json = jsonLd(data);
    assert.doesNotMatch(json, /[<>&\u2028\u2029]/);
    assert.deepEqual(JSON.parse(json), data);
});

test('only the home page has the organisation data', () => {
    const pages = new URL('../src/pages/', import.meta.url);
    const users = readdirSync(pages, { recursive: true }).map((file) => file.replaceAll('\\', '/'))
        .filter((file) => file.endsWith('.js') && readFileSync(new URL(file, pages), 'utf8').includes('structuredData='));
    assert.deepEqual(users, ['index.js']);
});
