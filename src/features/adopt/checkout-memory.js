// What the giver chose, kept in this tab during the trip to Vipps: whether to show a name (#236), so the popup
// about name approval is not shown to someone who kept it private, and the amount of a gift without a cell
// (#240), so the page can still thank for the right thing if the payment cannot be confirmed.
const KEY = 'adopt-show-name';

export function rememberCheckout(reference, details) {
    try { sessionStorage.setItem(KEY, JSON.stringify({ reference, ...details })); } catch {}
}

// The details saved for this payment, or null (another tab, another phone, or storage turned off).
export function rememberedCheckout(reference) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
        if (saved?.reference === reference) return saved;
    } catch {}
    return null;
}
