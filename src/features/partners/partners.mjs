// The tiers on the partners page, in page order. The CMS uses the same values (#175).
export const PARTNER_TIERS = [
    { value: 'platinum', title: 'Platinum Sponsors' },
    { value: 'gold', title: 'Gold Sponsors' },
    { value: 'silver', title: 'Silver Sponsors' },
    { value: 'bronze', title: 'Bronze Sponsors' },
    { value: 'other', title: 'Other Collaboration Partners' },
];
const tierIndex = (tier) => PARTNER_TIERS.findIndex((item) => item.value === tier);

// Logos are published under content-hashed names, like the blog photos.
const logoURL = (value) => typeof value === 'string' && /^\/cms-media\/[a-f0-9]{64}\.(svg|png|jpg|webp|avif)$/.test(value);
/** A web address for a partner's logo to link to, written as the editor wrote it, or null. */
export function partnerLink(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
        const url = new URL(value.trim());
        return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? value.trim() : null;
    } catch { return null; }
}

/** Platinum first, then by the position in the tier, then by name. */
export function sortPartners(partners) {
    return [...partners].sort((a, b) => tierIndex(a.tier) - tierIndex(b.tier) || (a.order ?? 0) - (b.order ?? 0)
        || a.name.localeCompare(b.name) || (a.id ?? 0) - (b.id ?? 0));
}

/** The sections of the page: one per tier with at least one partner. */
export function partnerSections(partners) {
    const sorted = sortPartners(partners);
    return PARTNER_TIERS.map(({ value, title }) => ({ tier: value, title, partners: sorted.filter((partner) => partner.tier === value) }))
        .filter((section) => section.partners.length);
}

/** What the website gets for a published partner. Hidden (past) partners are left out by the caller. */
export function publicPartner(doc, logo) {
    if (doc?._status !== 'published' || !Number.isSafeInteger(doc.id) || doc.id <= 0) throw new Error('Expected a published partner.');
    if (tierIndex(doc.tier) < 0) throw new Error('Unknown partner tier.');
    return { id: doc.id, name: String(doc.name || ''), tier: doc.tier, order: Number(doc.order) || 0,
        link: partnerLink(doc.link), description: String(doc.description || ''), logo };
}

/** Checks the partners in a website snapshot and keeps only the public fields. */
export function validatePartners(value) {
    if (!Array.isArray(value)) throw new Error('Invalid snapshot partners.');
    const ids = new Set();
    return sortPartners(value.map((p) => {
        if (!Number.isSafeInteger(p?.id) || p.id <= 0 || ids.has(p.id) || tierIndex(p.tier) < 0 || !logoURL(p.logo)
            || typeof p.name !== 'string' || !p.name.trim() || (p.link != null && partnerLink(p.link) !== p.link)) throw new Error('Invalid snapshot partner.');
        ids.add(p.id);
        return { id: p.id, name: p.name, tier: p.tier, order: Number.isFinite(p.order) ? p.order : 0,
            link: p.link ?? null, description: String(p.description || ''), logo: p.logo };
    }));
}
