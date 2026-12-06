// The team as the CMS publishes it (#174). The CMS and the website both use these, so the snapshot has one shape.
import { buildProjects } from './teamData.mjs';

/**
 * @typedef {{ id: number, name: string, image: string, fullImage: string, email?: string, linkedin?: string, phone?: string, imageCredit?: string, imageSource?: string }} TeamProfile
 * @typedef {{ id: number, title: string, group: string[], phone?: null }} TeamMembership
 * @typedef {{ year: number, name: string, groups: string[], members: TeamMembership[] }} TeamProjectDefinition
 */

/** Shown for members without a photo: a neutral silhouette with the text "Photo coming soon". */
export const TEAM_PHOTO_PLACEHOLDER = '/members/2027/photo-coming-soon.svg';

// Published photos have content-hashed names, like the blog photos and partner logos.
const photoURL = (value) => value === TEAM_PHOTO_PLACEHOLDER
    || (typeof value === 'string' && /^\/cms-media\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(value));
const text = (value) => typeof value === 'string' ? value.trim() : '';

/** A web address as https://…, also when written without https:// (www.linkedin.com/in/…), or null. */
export function teamLink(value) {
    const written = text(value);
    if (!written) return null;
    try {
        const url = new URL(/^https?:\/\//i.test(written) ? written : 'https://' + written);
        return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.hostname.includes('.') ? url.href : null;
    } catch { return null; }
}
export const teamEmail = (value) => /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[a-z]{2,}$/i.test(text(value)) ? text(value) : null;
export const teamPhone = (value) => /^\+?[0-9][0-9 ]{4,18}[0-9]$/.test(text(value)) ? text(value).replace(/ /g, '') : null;

/** What the website gets for a published member: name, photos and contact details, nothing else. @returns {TeamProfile} */
export function publicTeamProfile(doc, photo) {
    if (doc?._status !== 'published' || !Number.isSafeInteger(doc.id) || doc.id <= 0) throw new Error('Expected a published team member.');
    const profile = { id: doc.id, name: text(doc.name), image: photo?.image ?? TEAM_PHOTO_PLACEHOLDER, fullImage: photo?.fullImage ?? TEAM_PHOTO_PLACEHOLDER };
    const optional = { email: teamEmail(doc.email), linkedin: teamLink(doc.linkedin), phone: teamPhone(doc.phone),
        imageCredit: text(doc.photoCredit) || null, imageSource: text(doc.photoCredit) ? teamLink(doc.photoSource) : null };
    for (const [key, value] of Object.entries(optional)) if (value) profile[key] = value;
    return profile;
}

/**
 * A published project with its groups in menu order and its members in list order. Members that have
 * not been published yet are left out until they are.
 * @returns {TeamProjectDefinition}
 */
export function publicTeamProject(doc, publishedMemberIDs) {
    if (doc?._status !== 'published' || !Number.isSafeInteger(doc.year)) throw new Error('Expected a published team project.');
    const groups = (doc.groups ?? []).map((group) => text(group?.name)).filter(Boolean);
    const id = (value) => typeof value === 'object' && value ? value.id : value;
    const members = (doc.members ?? []).filter((membership) => publishedMemberIDs.has(id(membership.member))).map((membership) => ({
        id: id(membership.member), title: text(membership.title),
        group: (membership.groups ?? []).map(text).filter((group) => groups.includes(group)),
        ...(membership.hidePhone ? { phone: null } : {}),
    }));
    return { year: doc.year, name: text(doc.name) || 'Project ' + doc.year, groups, members };
}

/** Checks the team in a website snapshot and keeps only the public fields. @returns {{ profiles: TeamProfile[], projects: TeamProjectDefinition[] }} */
export function validateTeam(value) {
    if (!value || !Array.isArray(value.profiles) || !Array.isArray(value.projects) || !value.projects.length) throw new Error('Invalid snapshot team.');
    const profiles = value.profiles.map((p) => {
        if (!Number.isSafeInteger(p?.id) || p.id <= 0 || !text(p.name) || !photoURL(p.image) || !photoURL(p.fullImage)
            || (p.email != null && teamEmail(p.email) !== p.email) || (p.linkedin != null && teamLink(p.linkedin) !== p.linkedin)
            || (p.phone != null && teamPhone(p.phone) !== p.phone) || (p.imageSource != null && teamLink(p.imageSource) !== p.imageSource)
            || (p.imageCredit != null && !text(p.imageCredit))) throw new Error('Invalid snapshot team member.');
        const profile = { id: p.id, name: p.name, image: p.image, fullImage: p.fullImage };
        for (const key of ['email', 'linkedin', 'phone', 'imageCredit', 'imageSource']) if (p[key] != null) profile[key] = p[key];
        return profile;
    });
    const projects = value.projects.map((p) => ({
        year: p?.year, name: text(p?.name), groups: Array.isArray(p?.groups) ? p.groups : null,
        members: Array.isArray(p?.members) ? p.members.map((m) => ({ id: m?.id, title: typeof m?.title === 'string' ? m.title : '',
            group: m?.group, ...(m?.phone === null ? { phone: null } : {}) })) : null,
    }));
    if (projects.some((p) => !p.name || !p.groups || !p.members)) throw new Error('Invalid snapshot team project.');
    buildProjects(profiles, projects); // Throws for duplicate IDs or years, unknown members and undeclared groups.
    return { profiles, projects };
}
