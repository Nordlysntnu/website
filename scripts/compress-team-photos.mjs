// Makes web versions of the team photos and points members.json at them.
// For each member it takes the largest photo of `image` and `fullImage` and writes
//   <folder>/<name>.jpg              full photo, opened from the profile (at most 1600 px)
//   <folder>/compressed/<name>.webp  grid photo on the team page (at most 480 x 600 px)
// turned upright and without metadata. Members whose photos are already web-sized are skipped,
// so the script can be run again after adding new photos.
// Run from the repo root: node scripts/compress-team-photos.mjs
// Add --remove-originals to delete the originals it replaced, if nothing mentions them anymore.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dataFile = 'src/features/team/data/members.json';
const FULL_MAX = 1600; // long side of the opened profile photo
// Grid cards show the photo about 145 x 180 CSS px (up to about 260 px wide on phones),
// so 480 x 600 stays sharp on high-density screens.
const GRID = { width: 480, height: 600 };
const QUALITY = 80;
// Folders that may mention a photo path; an original is only removed if none of them does.
const searchDirs = ['src', 'cms', 'scripts', 'tests', 'docs'];
const skipDirs = new Set(['node_modules', '.next', '.next-local', 'out', '.local', '.checks']);

// Without this, sharp keeps the files it has read open, and Windows then refuses to overwrite them.
sharp.cache(false);

const removeOriginals = process.argv.includes('--remove-originals');
const raw = readFileSync(dataFile, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const members = JSON.parse(raw);
const file = publicPath => path.join('public', publicPath);
const isPhoto = publicPath => /\.(jpe?g|png|webp)$/i.test(publicPath ?? '');

async function info(publicPath) {
    const meta = await sharp(file(publicPath)).metadata();
    const upright = (meta.orientation ?? 1) <= 1;
    const width = upright || meta.orientation < 5 ? meta.width : meta.height;
    const height = upright || meta.orientation < 5 ? meta.height : meta.width;
    const bare = !meta.exif && !meta.xmp && !meta.iptc;
    return { format: meta.format, width, height, upright, bare, bytes: statSync(file(publicPath)).size };
}

function outputs(source) {
    const parsed = path.posix.parse(source);
    const folder = path.posix.basename(parsed.dir) === 'compressed' ? path.posix.dirname(parsed.dir) : parsed.dir;
    return { full: `${folder}/${parsed.name}.jpg`, grid: `${folder}/compressed/${parsed.name}.webp` };
}

const fits = (photo, width, height) => photo.width <= width && photo.height <= height;
const isWebReady = (full, grid) =>
    full.format === 'jpeg' && full.upright && full.bare && fits(full, FULL_MAX, FULL_MAX)
    && grid.format === 'webp' && grid.upright && grid.bare && fits(grid, GRID.width, GRID.height);

// Work out the source and the two output paths for every member with a photo.
const plans = new Map(); // source path -> { full, grid, members }
const claimed = new Map(); // output path -> source path
for (const member of members) {
    const candidates = [member.image, member.fullImage].filter(isPhoto);
    if (candidates.length === 0) continue;
    for (const candidate of candidates) {
        if (!existsSync(file(candidate))) throw new Error(`Missing photo for member ${member.id}: ${candidate}`);
    }
    const sized = await Promise.all(candidates.map(async candidate => ({ candidate, ...(await info(candidate)) })));
    // On a tie the full photo wins, so a re-run does not encode the grid photo again.
    const source = sized.reduce((best, next) => next.width * next.height >= best.width * best.height ? next : best).candidate;
    const plan = plans.get(source) ?? { ...outputs(source), members: [] };
    for (const output of [plan.full, plan.grid]) {
        if (claimed.has(output) && claimed.get(output) !== source) {
            throw new Error(`${claimed.get(output)} and ${source} would both become ${output}`);
        }
        claimed.set(output, source);
    }
    plan.members.push(member);
    plans.set(source, plan);
}

let converted = 0;
const replaced = new Set();
for (const [source, plan] of plans) {
    const done = plan.members.every(member => member.image === plan.grid && member.fullImage === plan.full)
        && source === plan.full && existsSync(file(plan.grid))
        && isWebReady(await info(plan.full), await info(plan.grid));
    if (done) continue;

    const original = readFileSync(file(source));
    const before = await info(source);
    const upright = () => sharp(original).rotate();

    let full = await upright()
        .resize({ width: FULL_MAX, height: FULL_MAX, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: QUALITY, mozjpeg: true })
        .toBuffer();
    // A small, clean JPEG that hardly shrinks is kept as it is, so it is not encoded twice for nothing.
    const clean = before.format === 'jpeg' && before.upright && before.bare && fits(before, FULL_MAX, FULL_MAX);
    if (clean && full.length > original.length * 0.9) full = original;
    const grid = await upright()
        .resize({ ...GRID, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toBuffer();

    mkdirSync(path.dirname(file(plan.grid)), { recursive: true });
    writeFileSync(file(plan.full), full);
    writeFileSync(file(plan.grid), grid);

    for (const member of plan.members) {
        for (const old of [member.image, member.fullImage]) {
            if (isPhoto(old) && old !== plan.full && old !== plan.grid) replaced.add(old);
        }
        // Keep the key order: fullImage follows image.
        const updated = {};
        for (const [key, value] of Object.entries(member)) {
            if (key === 'fullImage') continue;
            updated[key] = value;
            if (key === 'image') {
                updated.image = plan.grid;
                updated.fullImage = plan.full;
            }
        }
        for (const key of Object.keys(member)) delete member[key];
        Object.assign(member, updated);
    }
    converted++;
    console.log(`${source} (${Math.round(before.bytes / 1024)} KB) -> ${plan.full} (${Math.round(full.length / 1024)} KB), ${plan.grid} (${Math.round(grid.length / 1024)} KB)`);
}

writeFileSync(dataFile, JSON.stringify(members, null, 2).replace(/\n/g, eol) + eol);
console.log(`Converted ${converted} photo${converted === 1 ? '' : 's'}; ${plans.size - converted} already web-sized.`);

// Originals that were replaced and that no member, page, script or test mentions anymore.
const stillUsed = new Set(members.flatMap(member => [member.image, member.fullImage]));
const texts = [];
const readTexts = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (skipDirs.has(entry.name)) continue;
        const entryPath = path.join(dir, entry.name);
        if (entry.isDirectory()) readTexts(entryPath);
        else if (/\.(m?[jt]sx?|json|md|css|html|ya?ml|sh)$/.test(entry.name)) texts.push(readFileSync(entryPath, 'utf8'));
    }
};
for (const dir of searchDirs) if (existsSync(dir)) readTexts(dir);
const unused = [...replaced].filter(old =>
    !stillUsed.has(old) && existsSync(file(old)) && !texts.some(text => text.includes(old.slice(1)))
);
for (const old of unused) {
    if (removeOriginals) rmSync(file(old));
    console.log(`${removeOriginals ? 'Removed' : 'Unused'}: ${old}`);
}
if (unused.length && !removeOriginals) console.log('Delete these by hand, or add --remove-originals next time to have them removed.');
