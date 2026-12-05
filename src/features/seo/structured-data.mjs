// Details about Nordlys for search engines (schema.org JSON-LD), shown on the home page (#212).
// Google uses them for the panel next to the search results. Check with Google's Rich Results Test after a deploy.
import { SITE_URL } from '../cms/share.mjs';
import { PAGES } from './pages.mjs';

/** The organisation, from ORGANIZATION in ui/organization.js. `logo` is the logo's path on the site. */
export function organizationData(organization, { logo }) {
    const [street, place] = organization.address;
    const [, postalCode, locality] = /^(\d{4}) (.+)$/.exec(place) || [];
    return {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: organization.name,
        alternateName: organization.alternateName,
        url: `${SITE_URL}/`,
        logo: new URL(logo, SITE_URL).href,
        description: PAGES['/'].description,
        // The org. no. from Brønnøysundregistrene, which is also the tax number.
        taxID: organization.orgNumber.replace(/\s/g, ''),
        address: { '@type': 'PostalAddress', streetAddress: street, postalCode, addressLocality: locality, addressCountry: 'NO' },
        sameAs: Object.values(organization.social),
    };
}

/** JSON for a <script type="application/ld+json">. Escapes < > & so no text can end the script early. */
export function jsonLd(data) {
    return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}
