// Shared rules for "Adopt a solar cell", used by the website and the CMS.
// The CMS always recalculates the price itself; the website only shows it.

export const BUNDLES = [
    { panels: 1, price: 100 },
    { panels: 5, price: 400 },
    { panels: 10, price: 700 },
];

export const MAX_PANELS_PER_ORDER = 50;
export const HOLD_MINUTES = 15; // A chosen panel is held this long while the buyer pays.
export const NAME_MAX = 40;
export const EMAIL_MAX = 254;

// A gift of an amount of the giver's own choice, without a cell (#240). Whole kroner. The minimum is
// the price of one cell; bigger gifts than the maximum go through us (a sponsorship or a bank transfer).
export const DONATION = { min: 100, max: 20000, presets: [100, 250, 500, 1000] };

// Checks a chosen amount. Returns null when it is fine, otherwise the problem (in English, for the CMS).
export function donationProblem(amount, limits = DONATION) {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return 'Choose an amount.';
    if (!Number.isInteger(amount)) return 'Give whole kroner.';
    if (amount < limits.min) return `The smallest gift is ${limits.min} kr.`;
    if (amount > limits.max) return `The biggest gift here is ${limits.max} kr. For more, please contact us.`;
    return null;
}

// What the giver typed in the amount field: whole kroner, spaces allowed ("1 000"). NaN when it is not
// a whole number, so the page can say so.
export function parseKroner(text) {
    const plain = String(text ?? '').replace(/[\s  ]/g, '').replace(/(kr|,-|\.-)$/i, '');
    return /^\d{1,9}$/.test(plain) ? Number(plain) : NaN;
}

const single = BUNDLES.find(bundle => bundle.panels === 1).price;

// Cheapest combination of bundles for exactly `count` panels.
export function priceFor(count) {
    if (!Number.isInteger(count) || count < 0 || count > MAX_PANELS_PER_ORDER) {
        throw new RangeError(`Choose between 0 and ${MAX_PANELS_PER_ORDER} panels.`);
    }
    const cost = [0];
    const pick = [null];
    for (let n = 1; n <= count; n++) {
        cost[n] = Infinity;
        for (const bundle of BUNDLES) {
            if (bundle.panels <= n && cost[n - bundle.panels] + bundle.price < cost[n]) {
                cost[n] = cost[n - bundle.panels] + bundle.price;
                pick[n] = bundle;
            }
        }
    }
    const used = new Map();
    for (let n = count; n > 0; n -= pick[n].panels) used.set(pick[n], (used.get(pick[n]) ?? 0) + 1);
    const parts = BUNDLES.filter(bundle => used.has(bundle))
        .sort((a, b) => b.panels - a.panels)
        .map(bundle => ({ ...bundle, times: used.get(bundle) }));
    const total = cost[count];
    return { count, total, parts, saved: count * single - total };
}

// Removes control and invisible characters, squeezes spaces and shortens the name.
export function cleanName(value) {
    return String(value ?? '')
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, NAME_MAX);
}

// The buyer's email is optional and never shown on the page. Returns '' when it is left empty,
// the trimmed address when it looks valid, and null when it does not.
export function cleanEmail(value) {
    const email = String(value ?? '').trim();
    if (!email) return '';
    return email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

// The car seen from above, as in the team's drawing of the solar array: standing up, rear at the top
// and nose at the bottom. Each module is a block of solar cells, and each cell is one panel to adopt.
// A normal cell lies across the car; in modules marked turned (* in the drawing) the cells are turned 90 degrees.
// Panel ids are the module letter and the cell number, for example C17. Keep them stable once panels are adopted.
// Layout of 30 Nov 2026 (#193). Unchanged modules kept their letters; the front 1x5 kept T because T3 was
// already adopted. L, P, Q and R belonged to the first layout and are not used.
const CELL = { across: 38, along: 20 };
const MODULES = [
    // letter, left and top (measured from the rear left corner of the array), rows, columns, turned
    ['A', 0, 0, 12, 4], ['B', 152, 0, 12, 4],
    ['C', 0, 240, 12, 4], ['D', 152, 240, 12, 4],
    ['E', 0, 480, 9, 4], ['F', 152, 480, 9, 4],
    ['G', 0, 660, 1, 5, true], ['H', 204, 660, 1, 5, true],
    ['J', 12, 698, 12, 2], ['K', 214, 698, 9, 2],
    ['M', 34, 951, 2, 3, true], ['N', 210, 951, 2, 3, true],
    ['S', 62, 1031, 1, 9, true],
    ['T', 102, 1071, 1, 5, true],
];

const pad = 10; // Body around the array.
const arrayWidth = 8 * CELL.across;
export const CAR = { width: arrayWidth + 2 * pad, length: 1160 + pad };
export const CANOPY = { cx: pad + arrayWidth / 2, cy: pad + 832, rx: 61, ry: 172 };

function cubic(from, c1, c2, to, steps = 40) {
    return Array.from({ length: steps }, (_, i) => {
        const t = (i + 1) / steps;
        const u = 1 - t;
        return [0, 1].map(k => u ** 3 * from[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * to[k]);
    });
}

function corner(cx, cy, from, radius = 18, steps = 8) {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const angle = from + (Math.PI / 2) * (i / steps);
        return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    });
}

// Outline of the body as points, clockwise from the rear left corner: straight sides, then the nose.
const middle = CAR.width / 2;
const noseStart = pad + 760;
const tip = [middle, CAR.length];
export const BODY_POINTS = [
    ...corner(18, 18, Math.PI),
    ...corner(CAR.width - 18, 18, 1.5 * Math.PI),
    [CAR.width, noseStart],
    ...cubic([CAR.width, noseStart], [CAR.width, pad + 1040], [middle + 92, pad + 1138], tip),
    ...cubic(tip, [middle - 92, pad + 1138], [0, pad + 1040], [0, noseStart]),
];
export const BODY_PATH = `M${BODY_POINTS.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;

export const MODULE_FRAMES = [];
export const PANELS = [];
for (const [letter, left, top, rows, columns, turned = false] of MODULES) {
    const w = turned ? CELL.along : CELL.across;
    const h = turned ? CELL.across : CELL.along;
    MODULE_FRAMES.push({ id: letter, x: pad + left, y: pad + top, w: columns * w, h: rows * h });
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const id = `${letter}${row * columns + column + 1}`;
            PANELS.push({ id, module: letter, x: pad + left + column * w, y: pad + top + row * h, w, h });
        }
    }
}

const panelIds = new Set(PANELS.map(panel => panel.id));
export const isPanelId = id => typeof id === 'string' && panelIds.has(id);

// Checks a list of panel ids from a buyer: known ids, no repeats, within the limit.
export function validPanelSelection(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return 'Choose at least one cell.';
    if (ids.length > MAX_PANELS_PER_ORDER) return `You can adopt up to ${MAX_PANELS_PER_ORDER} cells at a time.`;
    if (new Set(ids).size !== ids.length) return 'A cell was chosen twice.';
    if (!ids.every(isPanelId)) return 'Unknown cell.';
    return null;
}

// "Pick 5 for me": cells that lie next to each other (#198). Keeps the cells already chosen and adds the free
// cells nearest to the group, one at a time. With nothing chosen it starts from several random free cells and
// keeps the tightest group. A cell in another module counts as further away, so a group stays in one module
// when it fits there.
const panelById = new Map(PANELS.map(panel => [panel.id, panel]));
const centreOf = panel => [panel.x + panel.w / 2, panel.y + panel.h / 2];
const OTHER_MODULE = 40; // Extra distance for a cell outside the group's modules (about two cell lengths).

function growGroup(start, count, free) {
    const group = [...start];
    const left = new Set(free.filter(id => !group.includes(id)));
    let spread = 0;
    while (group.length < count && left.size) {
        const cells = group.map(id => panelById.get(id));
        const cx = cells.reduce((sum, cell) => sum + centreOf(cell)[0], 0) / cells.length;
        const cy = cells.reduce((sum, cell) => sum + centreOf(cell)[1], 0) / cells.length;
        const modules = new Set(cells.map(cell => cell.module));
        let best = null;
        let bestScore = Infinity;
        for (const id of left) {
            const cell = panelById.get(id);
            const [x, y] = centreOf(cell);
            const score = Math.hypot(x - cx, y - cy) + (modules.has(cell.module) ? 0 : OTHER_MODULE);
            if (score < bestScore) { best = id; bestScore = score; }
        }
        group.push(best);
        left.delete(best);
        spread += bestScore;
    }
    return { group, spread };
}

export function pickNearby(count, chosen = [], taken = new Set(), random = Math.random) {
    const kept = chosen.filter(id => panelById.has(id) && !taken.has(id)).slice(0, count);
    const free = PANELS.map(panel => panel.id).filter(id => !taken.has(id) && !kept.includes(id));
    if (kept.length >= count || !free.length) return kept;
    if (kept.length) return growGroup(kept, count, free).group;
    const seeds = [...free];
    for (let i = seeds.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
    }
    let best = null;
    for (const seed of seeds.slice(0, 24)) {
        const tried = growGroup([seed], count, free);
        if (!best || tried.spread < best.spread) best = tried;
    }
    return best.group;
}

// Where on Lumholtz a group of cells sits, for the diploma (#200): the area most of the cells are in.
// The car is drawn with the rear at the top, so A–D are the rear deck and S and T the nose.
const AREAS = { A: 'rear', B: 'rear', C: 'rear', D: 'rear', E: 'middle', F: 'middle', G: 'cockpit', H: 'cockpit', J: 'cockpit', K: 'cockpit', M: 'cockpit', N: 'cockpit', S: 'front', T: 'front' };
export function cellArea(ids) {
    const counts = {};
    for (const id of ids ?? []) {
        const area = AREAS[panelById.get(id)?.module];
        if (area) counts[area] = (counts[area] ?? 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'middle';
}

// The bundle a number of cells belongs to, for its name ("Pådriver" for 5 or more, #202).
export function tierFor(count) {
    return [...BUNDLES].reverse().find(bundle => count >= bundle.panels)?.panels ?? BUNDLES[0].panels;
}

// Every giver's own colour on the car (#221, Sander's idea): the cells of one adoption share a colour, so
// someone who adopts many cells can draw with them. Worked out from the adoption's id, so it needs no
// database column and never changes. The hue steps by the golden angle, so givers who follow each other get
// clearly different colours. The colours are muted Nordlys tones, green to violet (#250): a full rainbow
// looked messy, and this range stays clear of the pink of a chosen cell. The lightness keeps every colour
// well apart from the dark navy of a free cell.
const GOLDEN_ANGLE = 137.508;
export const GIVER_HUES = { from: 150, to: 280 };
export const GIVER_TONE = { saturation: 42, lightness: 60 };

export function giverColor(key) {
    const text = String(key ?? '');
    let n = /^\d+$/.test(text) ? Number(text) : 0;
    if (!/^\d+$/.test(text)) for (const char of text) n = (n * 31 + char.codePointAt(0)) >>> 0;
    const hue = GIVER_HUES.from + ((n * GOLDEN_ANGLE) % 360) * ((GIVER_HUES.to - GIVER_HUES.from) / 360);
    return `hsl(${Math.round(hue)}, ${GIVER_TONE.saturation}%, ${GIVER_TONE.lightness}%)`;
}

// The thank-you list (#202), from the taken cells the page already has: paid cells with an approved
// name are grouped by name, biggest gifts first; the others are only counted. Each name keeps the colour
// of its first cell (#221), so the list shows whose cells are whose.
export function giversFrom(taken) {
    const paid = (taken ?? []).filter(cell => !cell.held);
    const byName = new Map();
    for (const cell of paid) {
        if (!cell.name) continue;
        const giver = byName.get(cell.name) ?? { name: cell.name, cells: 0, color: cell.color ?? null };
        giver.cells += 1;
        byName.set(cell.name, giver);
    }
    const givers = [...byName.values()].sort((a, b) => b.cells - a.cells || a.name.localeCompare(b.name, 'nb'));
    return { adopted: paid.length, givers, unnamed: paid.filter(cell => !cell.name).length };
}

// Gifts without a cell (#240) have their own part of the thank-you list. The CMS sends one entry per paid
// gift, with the name only when it is approved and shown; the amounts are not public. Each name once,
// in alphabetical order; every gift is counted.
export function supportersFrom(donors) {
    const list = donors ?? [];
    const names = [...new Set(list.map(donor => donor.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb'));
    return { count: list.length, names, unnamed: list.filter(donor => !donor.name).length };
}
