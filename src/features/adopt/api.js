// Talks to the CMS, which keeps the adopted panels and starts Vipps payments.
// Requests are "simple" (GET, or POST with text/plain) so browsers send them without a preflight.
const local = process.env.NEXT_PUBLIC_LOCAL_PREVIEW === 'true';

// Live (#176): the page asks the CMS. While the CMS has no Vipps keys (VIPPS_ENV empty) it answers
// open: false and the page says "Adoption opens soon". Set this back to true to show the old preview
// again: then the page does not call the CMS, has a Preview banner and is hidden from search engines.
export const PREVIEW = false;
export const CMS_URL = local ? 'http://127.0.0.1:3010' : 'https://cms.nordlysntnu.no';

async function call(path, options) {
    const response = await fetch(`${CMS_URL}/api/adopt/${path}`, { cache: 'no-store', ...options });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        // The page shows its own text for the status, in the visitor's language.
        const error = new Error(body.error || 'The adoption service is not available right now.');
        error.status = response.status;
        throw error;
    }
    return body;
}

// { open, gifts, card, donations, taken: [{ id, name, held, color }], donors: [{ name }] }; color is the giver's colour (#221), null while held; gifts is true when the CMS stores a gift's recipient (#204); card is true when the page may offer card payment (#238).
// donations is { min, max } when the CMS takes an amount without a cell (#240), and donors has one entry per paid one, named only once approved. A CMS from before #240 sends neither.
export const loadPanels = () => call('panels');

// { reference, redirectUrl }. giftTo only for a gift (#204). method is 'wallet' (the Vipps app) or 'card' (#238).
export const startCheckout = ({ panels, name, showName, email, giftTo, method = 'wallet' }) => call('checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ panels, name, showName, email, giftTo, method }),
});

// An amount of the giver's own choice without a cell (#240), in whole kroner. { reference, redirectUrl }.
export const startDonation = ({ amount, name, showName, email, method = 'wallet' }) => call('checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ kind: 'donation', amount, name, showName, email, method }),
});

// { status: 'pending' | 'paid' | 'cancelled' | 'failed', panels, giftTo?, donation? }; donation is the amount of a gift without a cell (#240).
export const checkStatus = reference => call(`status?reference=${encodeURIComponent(reference)}`);

// { name, cells, amount, paidAt, from? } for a paid adoption (#200); from is the giver of a gift (#204). 404 otherwise.
export const loadDiploma = reference => call(`diploma?reference=${encodeURIComponent(reference)}`);
