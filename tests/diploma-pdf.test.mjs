import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { A4_LANDSCAPE, jpegPdf, jpegSize, pdfFileName } from '../src/features/adopt/diploma-pdf.mjs';
import { TEXT } from '../src/features/adopt/text.mjs';

const jpeg = async (width, height, options = {}) => new Uint8Array(await sharp({
    create: { width, height, channels: 3, background: { r: 21, g: 34, b: 66 } },
}).jpeg(options).toBuffer());

test('the size of a JPEG is read from its header (#231)', async () => {
    assert.deepEqual(jpegSize(await jpeg(2480, 1754)), { width: 2480, height: 1754, components: 3 });
    assert.deepEqual(jpegSize(await jpeg(300, 200, { progressive: true })), { width: 300, height: 200, components: 3 });
    const gray = new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: '#808080' } }).toColourspace('b-w').jpeg().toBuffer());
    assert.deepEqual(jpegSize(gray), { width: 40, height: 30, components: 1 });
    assert.throws(() => jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), /Not a JPEG/);
});

test('the diploma PDF has one A4 landscape page per sheet, each filled by its JPEG', async () => {
    const pages = [await jpeg(2480, 1754), await jpeg(2480, 1754, { quality: 50 })];
    const title = 'Gavediplom – Kari Ørbekk · Nordlys NTNU';
    const pdf = jpegPdf(pages, { title });
    const text = Buffer.from(pdf).toString('latin1');
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.endsWith('%%EOF\n'));
    assert.match(text, /\/Type \/Pages \/Kids \[4 0 R 7 0 R\] \/Count 2/);
    assert.equal(text.match(/\/MediaBox \[0 0 841\.89 595\.28\]/g).length, 2);
    assert.equal(text.match(/\/Width 2480 \/Height 1754 \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/Filter \/DCTDecode/g).length, 2);
    // The JPEGs are copied in unchanged, so the PDF holds exactly the pictures the browser drew.
    for (const page of pages) assert.ok(Buffer.from(pdf).includes(Buffer.from(page)));
    // The title shows in PDF viewers, also with Norwegian letters and the dash.
    const hex = 'FEFF' + [...title].map(c => c.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()).join('');
    assert.ok(text.includes(`/Title <${hex}>`));

    // Every object is where the cross-reference table says, so viewers open it without repairing it.
    const start = Number(text.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
    assert.ok(text.slice(start).startsWith('xref\n0 10\n0000000000 65535 f \n'));
    const entries = text.slice(start).split('\n').slice(3, 12);
    entries.forEach((entry, index) => {
        assert.match(entry, /^\d{10} 00000 n $/);
        assert.ok(text.startsWith(`${index + 1} 0 obj\n`, Number(entry.slice(0, 10))), `object ${index + 1}`);
    });
    // Each stream's /Length matches its bytes.
    for (const match of text.matchAll(/\/Length (\d+) >>\nstream\n/g)) {
        const end = match.index + match[0].length + Number(match[1]);
        assert.equal(text.slice(end, end + 11), '\nendstream\n');
    }
    assert.deepEqual(A4_LANDSCAPE, { width: 841.89, height: 595.28 });
    assert.throws(() => jpegPdf([]), /at least one page/);
});

test('the PDF file name keeps the name and drops characters that file systems refuse', () => {
    assert.equal(pdfFileName('Gavediplom – Radu Neagu – Nordlys NTNU'), 'Gavediplom – Radu Neagu – Nordlys NTNU.pdf');
    assert.equal(pdfFileName('Diplomet ditt – A/S "Sol" <Ørsta>: 2027?'), 'Diplomet ditt – A S Sol Ørsta 2027.pdf');
    assert.equal(pdfFileName(' / '), 'Diploma.pdf');
});

test('the download button explains the PDF and the print fallback in both languages', () => {
    for (const language of ['nb', 'en']) {
        const t = TEXT[language].diploma;
        for (const key of ['download', 'making', 'downloadHint', 'printHint']) assert.ok(t[key]?.trim(), `${language}.${key}`);
    }
    assert.equal(TEXT.nb.diploma.downloadHint, 'To liggende A4-sider, klare til utskrift.');
    assert.match(TEXT.nb.diploma.printHint, /Lagre som PDF/);
});

test('the certificate has the same layout with any Palatino, and names are never cut top or bottom (#244)', () => {
    const css = readFileSync(new URL('../src/features/adopt/styles/Diploma.module.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    // The declarations of the rule that starts a line with exactly this selector.
    const rule = selector => {
        const start = css.indexOf(`\n${selector} {\n`);
        assert.ok(start >= 0, selector);
        return css.slice(start, css.indexOf('}', start));
    };
    // A fixed line height, so a Palatino with taller lines (Mac, iPhone) does not make the page run out of room.
    assert.match(rule('.certificate'), /line-height: 1\.35;/);
    // Nothing shrinks: the name and the giver could otherwise be squeezed under their text.
    assert.match(rule('.certificate > *'), /flex-shrink: 0;/);
    for (const selector of ['.name', '.giver']) {
        const body = rule(selector);
        assert.match(body, /overflow-x: clip;\s*overflow-y: visible;/, selector);
        assert.match(body, /text-overflow: ellipsis;/, selector);
    }
});
