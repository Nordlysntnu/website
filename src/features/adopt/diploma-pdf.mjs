// "Download as PDF" on the diploma page (#231): the diploma as a PDF with two A4 landscape pages, made in the
// browser. Phones cannot print it in landscape (Safari ignores @page), so each sheet is drawn as a JPEG and put
// on its own page. The PDF needs only a handful of objects, so it is written here; the library that draws the
// sheets is loaded only when the button is pressed.

/** A4 landscape in PDF points (1/72 inch). */
export const A4_LANDSCAPE = { width: 841.89, height: 595.28 };

// Pixels across each page: about 210 dpi on A4, sharp on paper and well within the canvas limits of phones.
const PAGE_PIXELS = 2480;
// The sheets are drawn from a hidden copy this wide (CSS px), so the PDF is the same on every screen. On a
// phone the sheets are only about 350 px wide, and Safari leaves out lines thinner than a pixel when it draws.
const DRAW_WIDTH = 1240;

/** Width, height and number of colour components of a JPEG, read from its frame header. */
export function jpegSize(bytes) {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('Not a JPEG.');
    let at = 2;
    while (at + 9 < bytes.length) {
        if (bytes[at] !== 0xff) throw new Error('Broken JPEG.');
        const marker = bytes[at + 1];
        if (marker === 0xff) { at += 1; continue; }
        // SOF0 to SOF15 hold the size; C4, C8 and CC are other segments.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { height: (bytes[at + 5] << 8) | bytes[at + 6], width: (bytes[at + 7] << 8) | bytes[at + 8], components: bytes[at + 9] };
        }
        if (marker === 0xd9 || marker === 0xda) break;
        at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    }
    throw new Error('JPEG size not found.');
}

const COLOR_SPACES = { 1: '/DeviceGray', 3: '/DeviceRGB' };
const number = value => String(Math.round(value * 100) / 100);

// PDF text in UTF-16 with a byte order mark, so names like Ørbekk show in the viewer's title bar.
function pdfText(text) {
    let hex = 'FEFF';
    for (let i = 0; i < text.length; i += 1) hex += text.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
    return `<${hex}>`;
}

/**
 * A PDF with one JPEG per page, each filling a whole page (A4 landscape unless `page` says otherwise).
 * @param {Uint8Array[]} jpegs
 * @param {{ title?: string, page?: { width: number, height: number } }} [options]
 * @returns {Uint8Array}
 */
export function jpegPdf(jpegs, { title = '', page = A4_LANDSCAPE } = {}) {
    if (!jpegs.length) throw new Error('A PDF needs at least one page.');
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [];
    let length = 0;
    const write = part => {
        const bytes = typeof part === 'string' ? encoder.encode(part) : part;
        parts.push(bytes);
        length += bytes.length;
    };
    const object = (id, dictionary, stream) => {
        offsets[id] = length;
        write(`${id} 0 obj\n${dictionary}\n`);
        if (stream) {
            write('stream\n');
            write(stream);
            write('\nendstream\n');
        }
        write('endobj\n');
    };
    // 1 is the catalog, 2 the page list and 3 the title; then a page, its drawing and its image per JPEG.
    const pageIDs = jpegs.map((_, index) => 4 + index * 3);
    const box = `0 0 ${number(page.width)} ${number(page.height)}`;
    const draw = encoder.encode(`q ${number(page.width)} 0 0 ${number(page.height)} 0 0 cm /Im0 Do Q`);
    write('%PDF-1.4\n');
    // A comment with bytes above 127 tells other programs that the file holds binary data.
    write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, `<< /Type /Pages /Kids [${pageIDs.map(id => `${id} 0 R`).join(' ')}] /Count ${jpegs.length} >>`);
    object(3, `<< /Title ${pdfText(title)} /Producer (Nordlys NTNU) >>`);
    jpegs.forEach((jpeg, index) => {
        const pageID = pageIDs[index];
        const { width, height, components } = jpegSize(jpeg);
        if (!COLOR_SPACES[components]) throw new Error('Unsupported JPEG colours.');
        object(pageID, `<< /Type /Page /Parent 2 0 R /MediaBox [${box}] /Resources << /XObject << /Im0 ${pageID + 2} 0 R >> >> /Contents ${pageID + 1} 0 R >>`);
        object(pageID + 1, `<< /Length ${draw.length} >>`, draw);
        object(pageID + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace ${COLOR_SPACES[components]} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    });
    const count = 4 + jpegs.length * 3;
    const xref = length;
    write(`xref\n0 ${count}\n0000000000 65535 f \n`);
    write(offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join(''));
    write(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const pdf = new Uint8Array(length);
    let at = 0;
    for (const part of parts) {
        pdf.set(part, at);
        at += part.length;
    }
    return pdf;
}

/** A file name without the characters Windows, macOS and phones refuse. */
export function pdfFileName(name) {
    const clean = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return `${clean || 'Diploma'}.pdf`;
}

/**
 * The diploma as a PDF Blob: `sheets` is the element around the sheets, and each sheet becomes one A4 page.
 * Runs in the browser only.
 */
export async function diplomaPdf(sheets, title) {
    const { domToBlob } = await import('modern-screenshot');
    const copy = sheets.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    Object.assign(copy.style, { position: 'fixed', top: '0', left: '-20000px', width: `${DRAW_WIDTH}px`, maxWidth: 'none', pointerEvents: 'none' });
    document.body.append(copy);
    try {
        const jpegs = [];
        for (const sheet of copy.children) {
            const { width } = sheet.getBoundingClientRect();
            // The library paints this colour over the sheet's own background, so it must be the sheet's colour.
            const backgroundColor = getComputedStyle(sheet).backgroundColor;
            const image = await domToBlob(sheet, { type: 'image/jpeg', quality: 0.9, scale: PAGE_PIXELS / width, backgroundColor });
            jpegs.push(new Uint8Array(await image.arrayBuffer()));
        }
        return new Blob([jpegPdf(jpegs, { title })], { type: 'application/pdf' });
    } finally {
        copy.remove();
    }
}

/** Saves a file with the browser's own download. */
export function saveFile(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    // Some phones read the file after the click returns, so the address is kept for a minute.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
