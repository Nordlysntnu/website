import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_POINTS, BUNDLES, CANOPY, DONATION, MAX_PANELS_PER_ORDER, MODULE_FRAMES, PANELS, cellArea, cleanEmail, cleanName, donationProblem, GIVER_HUES, GIVER_TONE, giverColor, giversFrom, parseKroner, pickNearby, priceFor, supportersFrom, tierFor, validPanelSelection } from '../src/features/adopt/adopt.mjs';
import { DIRECTIONS, neighbour } from '../src/features/adopt/keyboard.mjs';
import { TEXT as ADOPT_TEXT } from '../src/features/adopt/text.mjs';

test('one panel costs 100 kr and bundles give the cheapest combination', () => {
  assert.deepEqual(BUNDLES.map(bundle => [bundle.panels, bundle.price]), [[1, 100], [5, 400], [10, 700]]);
  const expected = { 1: 100, 4: 400, 5: 400, 6: 500, 10: 700, 12: 900, 15: 1100, 20: 1400, 50: 3500 };
  for (const [count, total] of Object.entries(expected)) assert.equal(priceFor(Number(count)).total, total, count);
  assert.deepEqual(priceFor(12).parts.map(part => [part.panels, part.times]), [[10, 1], [1, 2]]);
  assert.equal(priceFor(10).saved, 300);
  assert.equal(priceFor(0).total, 0);
  for (let count = 1; count <= MAX_PANELS_PER_ORDER; count++) {
    assert.ok(priceFor(count).total <= count * 100, 'never more than single panels');
  }
  assert.throws(() => priceFor(MAX_PANELS_PER_ORDER + 1), RangeError);
  assert.throws(() => priceFor(1.5), RangeError);
});

// Ray casting: is the point inside the outline of the car body?
function insideBody([x, y]) {
  let inside = false;
  for (let i = 0, j = BODY_POINTS.length - 1; i < BODY_POINTS.length; j = i++) {
    const [xi, yi] = BODY_POINTS[i];
    const [xj, yj] = BODY_POINTS[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const corners = panel => [[panel.x, panel.y], [panel.x + panel.w, panel.y], [panel.x, panel.y + panel.h], [panel.x + panel.w, panel.y + panel.h]];

test('the car has the 342 cells of the solar array drawing, in 14 modules', () => {
  const cells = Object.fromEntries(MODULE_FRAMES.map(module => [module.id, PANELS.filter(panel => panel.module === module.id).length]));
  assert.deepEqual(cells, {
    A: 48, B: 48, C: 48, D: 48, E: 36, F: 36, G: 5, H: 5, J: 24, K: 18, M: 6, N: 6, S: 9, T: 5,
  });
  assert.equal(PANELS.length, 342);
  assert.equal(new Set(PANELS.map(panel => panel.id)).size, PANELS.length);
  for (const panel of PANELS) assert.match(panel.id, /^[A-HJKMNST]\d{1,2}$/);
});

test('panels adopted before the layout changed still exist, in the middle of the front row', () => {
  const front = PANELS.filter(panel => panel.module === 'T');
  assert.deepEqual(front.map(panel => panel.id), ['T1', 'T2', 'T3', 'T4', 'T5']);
  const t3 = front[2];
  assert.ok(Math.abs(t3.x + t3.w / 2 - CANOPY.cx) < 1, 'T3 is on the centre line');
  assert.equal(Math.max(...PANELS.map(panel => panel.y)), t3.y, 'the T row is the one nearest the nose');
});

test('every panel sits on the body, off the canopy and apart from the others', () => {
  for (const panel of PANELS) {
    assert.ok(corners(panel).every(insideBody), `${panel.id} is outside the body`);
    const nearest = [Math.max(panel.x, Math.min(CANOPY.cx, panel.x + panel.w)), Math.max(panel.y, Math.min(CANOPY.cy, panel.y + panel.h))];
    assert.ok(((nearest[0] - CANOPY.cx) / CANOPY.rx) ** 2 + ((nearest[1] - CANOPY.cy) / CANOPY.ry) ** 2 >= 1, `${panel.id} covers the canopy`);
  }
  for (const [i, a] of PANELS.entries()) {
    for (const b of PANELS.slice(i + 1)) {
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      assert.ok(apart, `${a.id} overlaps ${b.id}`);
    }
  }
});

test('the arrow keys reach every panel, with the car upright and on its side', () => {
  for (const upright of [true, false]) {
    const seen = new Set([PANELS[0].id]);
    const queue = [PANELS[0]];
    while (queue.length) {
      const panel = queue.shift();
      for (const key of Object.keys(DIRECTIONS)) {
        const next = neighbour(panel, key, upright);
        if (!seen.has(next.id)) { seen.add(next.id); queue.push(next); }
      }
    }
    assert.equal(seen.size, PANELS.length, upright ? 'upright' : 'on its side');
  }
  const a1 = PANELS.find(panel => panel.id === 'A1');
  assert.equal(neighbour(a1, 'ArrowRight', true).id, 'A2');
  assert.equal(neighbour(a1, 'ArrowDown', true).id, 'A5');
  assert.equal(neighbour(a1, 'ArrowRight', false).id, 'A5', 'on its side the rows run left to right');
});

test('"pick for me" chooses free cells next to each other', () => {
  const byId = new Map(PANELS.map(panel => [panel.id, panel]));
  const centre = id => [byId.get(id).x + byId.get(id).w / 2, byId.get(id).y + byId.get(id).h / 2];
  const widest = ids => Math.max(...ids.flatMap(a => ids.map(b => Math.hypot(centre(a)[0] - centre(b)[0], centre(a)[1] - centre(b)[1]))));
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    for (const count of [5, 10]) {
      const ids = pickNearby(count, [], new Set(), random);
      assert.equal(new Set(ids).size, count);
      assert.equal(new Set(ids.map(id => byId.get(id).module)).size, 1, `${count} cells fit in one module: ${ids}`);
      assert.ok(widest(ids) < (count === 5 ? 90 : 120), `${count} cells lie close together: ${ids}`);
    }
  }
  // Taken cells are skipped, chosen cells are kept, and the new ones are their neighbours.
  const taken = new Set(['A6', 'A7']);
  const grown = pickNearby(5, ['A1', 'A2'], taken, random);
  assert.deepEqual(grown.slice(0, 2), ['A1', 'A2']);
  assert.ok(grown.every(id => !taken.has(id) && byId.get(id).module === 'A'), String(grown));
  assert.ok(widest(grown) < 90, String(grown));
  // A small module that is nearly full: the group spills over to the nearest free cells.
  const front = pickNearby(5, ['T3'], new Set(['T1', 'T2', 'T4']), random);
  assert.equal(front.length, 5);
  assert.ok(front.includes('T5') && !front.some(id => ['T1', 'T2', 'T4'].includes(id)), String(front));
  assert.deepEqual(pickNearby(3, [], new Set(PANELS.map(panel => panel.id))), [], 'nothing to pick on a full car');
});

test('bundles have names, and the thank-you list groups approved names by gift', () => {
  assert.deepEqual([1, 4, 5, 9, 10, 23].map(tierFor), [1, 1, 5, 5, 10, 10]);
  const taken = [
    { id: 'T3', name: 'Can Arif Oraz', held: false },
    ...['A1', 'A2', 'A3', 'A4', 'A5'].map(id => ({ id, name: 'Kari', held: false, color: 'hsl(63, 70%, 62%)' })),
    { id: 'B1', name: null, held: false },
    { id: 'B2', name: null, held: true },
  ];
  assert.deepEqual(giversFrom(taken), { adopted: 7, givers: [{ name: 'Kari', cells: 5, color: 'hsl(63, 70%, 62%)' }, { name: 'Can Arif Oraz', cells: 1, color: null }], unnamed: 1 },
    'held cells are not counted, names waiting for review are only counted');
  assert.deepEqual(giversFrom([]), { adopted: 0, givers: [], unnamed: 0 });
});

test('a gift without a cell is whole kroner from 100 to 20 000, with presets inside the limits (#240)', () => {
  assert.deepEqual(DONATION, { min: 100, max: 20000, presets: [100, 250, 500, 1000] });
  for (const amount of [100, 250, 1000, 19999, 20000]) assert.equal(donationProblem(amount), null, String(amount));
  for (const amount of [99, 0, -100, 20001, 150.5, NaN, Infinity, '250', null, undefined, [250]]) {
    assert.ok(donationProblem(amount), String(amount));
  }
  assert.ok(DONATION.presets.every(amount => donationProblem(amount) === null));
  assert.match(donationProblem(99), /100/);
  assert.match(donationProblem(150.5), /whole/);
  // What people type: spaces and "kr" are fine, decimals and other text are not.
  for (const [typed, amount] of [['250', 250], [' 1 000 ', 1000], ['1 000', 1000], ['300 kr', 300], ['300kr', 300], ['500,-', 500], ['0100', 100]]) {
    assert.equal(parseKroner(typed), amount, typed);
  }
  for (const typed of ['', ' ', '250,50', '250.5', '-100', '1e3', 'hundre', 'kr', undefined]) assert.ok(Number.isNaN(parseKroner(typed)), String(typed));
});

test('gifts without a cell have their own list and do not count as cells (#240)', () => {
  const taken = [{ id: 'T3', name: 'Kari', held: false }];
  const donors = [{ name: 'Ola' }, { name: null }, { name: 'Ærlig Åse' }, { name: 'Ola' }, { name: null }];
  assert.deepEqual(supportersFrom(donors), { count: 5, names: ['Ola', 'Ærlig Åse'], unnamed: 2 }, 'each name once, in Norwegian order; every gift counted');
  assert.deepEqual(supportersFrom(undefined), { count: 0, names: [], unnamed: 0 });
  assert.equal(giversFrom(taken).adopted, 1, 'the cell count only counts cells');
  for (const language of ['en', 'nb']) {
    const t = ADOPT_TEXT[language].picker;
    assert.match(t.adoptedOf(1, PANELS.length), /342/);
    assert.doesNotMatch(t.andDonations(3), /342/);
  }
  assert.equal(ADOPT_TEXT.nb.picker.supporters, 'Støttespillere uten celle');
  assert.equal(ADOPT_TEXT.en.picker.supporters, 'Supporters without a cell');
  assert.equal(ADOPT_TEXT.nb.picker.andDonations(1), 'og 1 gave uten celle');
  assert.equal(ADOPT_TEXT.en.picker.andDonations(3), 'and 3 gifts without a cell');
  assert.equal(ADOPT_TEXT.nb.picker.donation.heading, 'Vil du ikke ha en celle? Gi et valgfritt beløp');
  assert.equal(ADOPT_TEXT.en.picker.donation.heading, 'Don’t want a cell? Give an amount of your choice');
  assert.equal(ADOPT_TEXT.nb.picker.donation.paid(1000), `Gaven din på ${ADOPT_TEXT.nb.picker.kr(1000)} har kommet fram. Hvis du valgte å vise navnet ditt, kommer det på takkelisten når vi har godkjent det.`);
  for (const language of ['en', 'nb']) {
    const d = ADOPT_TEXT[language].picker.donation;
    assert.match(d.range(100, 20000), /100 kr.*20\s000 kr/);
    assert.match(d.lead(100), /100 kr/);
    for (const text of [d.paid(250), d.cancelled, d.unknown, ADOPT_TEXT[language].picker.nameDialog.donationBody]) {
      assert.doesNotMatch(text, /diplom|celle |cell is|cells are/i, 'no diploma or cells promised for a gift without a cell');
    }
  }
});

test('panel choices and names from buyers are checked', () => {
  const [a, b] = PANELS.map(panel => panel.id);
  assert.equal(validPanelSelection([a, b]), null);
  assert.ok(validPanelSelection([]));
  assert.ok(validPanelSelection([a, a]));
  assert.ok(validPanelSelection(['Z99']));
  assert.ok(validPanelSelection('A1'));
  assert.equal(cleanName('  Kari ‮ Nordmann\u0007 '), 'Kari Nordmann');
  assert.equal(cleanName('x'.repeat(80)).length, 40);
  assert.equal(cleanName(undefined), '');
});

test('the diploma says where on Lumholtz the cells sit, in both languages', () => {
  assert.equal(cellArea(['T3']), 'front');
  assert.equal(cellArea(['A1', 'A2', 'B3']), 'rear');
  assert.equal(cellArea(['J1', 'J2', 'E1']), 'cockpit');
  assert.equal(cellArea(['E5', 'F6']), 'middle');
  for (const language of ['en', 'nb']) {
    const t = ADOPT_TEXT[language].diploma;
    assert.deepEqual(Object.keys(t.area).sort(), ['cockpit', 'front', 'middle', 'rear']);
    assert.match(t.forAdopting(1), /Lumholtz/);
    assert.match(t.formatDate('2026-11-30T23:30:00Z'), /1/, 'the date is in Norwegian time (1 December)');
  }
  assert.equal(ADOPT_TEXT.nb.diploma.forAdopting(5), 'for å ha adoptert 5 solceller på Lumholtz med en gave på');
  assert.equal(ADOPT_TEXT.en.diploma.cellIs(['T3']), 'Your adopted cell is T3');
  assert.equal(ADOPT_TEXT.nb.diploma.sits(1, ADOPT_TEXT.nb.diploma.area.front), 'Den sitter foran på Lumholtz, merket med rosa under.');
});

test('a gift diploma is made out to the recipient, from the giver, in both languages (#204)', () => {
  const nb = ADOPT_TEXT.nb;
  const en = ADOPT_TEXT.en;
  assert.equal(nb.diploma.gift, 'Gave');
  assert.equal(nb.diploma.giftedBy(1), 'som har fått 1 solcelle på Lumholtz i gave fra');
  assert.equal(en.diploma.giftedBy(5), 'who has been given 5 solar cells on Lumholtz as a gift from');
  assert.equal(nb.diploma.dear('Kari Nordmann'), 'Kjære Kari Nordmann,');
  assert.equal(nb.diploma.giftLead('Ola', 1), 'Ola har adoptert en solcelle på bilen vår til deg.');
  assert.equal(en.diploma.giftLead('Ola', 10), 'Ola has adopted 10 solar cells on our car for you.');
  assert.equal(nb.diploma.giftCellIs(['T3']), 'Cellen din er T3');
  assert.equal(en.diploma.giftCellIs(['T3', 'T4']), 'Your cells are T3, T4');
  assert.match(nb.diploma.giftPurpose(1), /^Cellen din er en del av solcellebilen vår/);
  assert.match(nb.diploma.giftTitle, /^Gavediplom/);
  assert.equal(nb.picker.isGift, 'Dette er en gave');
  assert.match(nb.picker.paidGift(['C17'], 'Kari'), /^Celle C17 er nå adoptert som en gave til Kari\. Du finner den/);
  assert.match(en.picker.paidGift(['C17', 'C18'], 'Kari'), /^Cells C17, C18 are now adopted as a gift to Kari\. You can find them/);
  // The recipient's name is checked like the giver's before it is sent.
  assert.equal(cleanName('  Kari\u0007  Nordmann '), 'Kari Nordmann');
});

test('the email is optional, and checked when it is given', () => {
  assert.equal(cleanEmail(''), '');
  assert.equal(cleanEmail('   '), '');
  assert.equal(cleanEmail(undefined), '');
  assert.equal(cleanEmail(' kari@example.com '), 'kari@example.com');
  assert.equal(cleanEmail('kari@example'), null);
  assert.equal(cleanEmail('kari example@x.no'), null);
  assert.equal(cleanEmail(`${'x'.repeat(250)}@x.no`), null);
});

test('Norwegian browsers get the page in Norwegian, everyone else in English', async () => {
  const { pickLanguage } = await import('../src/features/adopt/text.mjs');
  for (const languages of [['nb-NO'], ['nb'], ['nn-NO', 'en'], ['en-US', 'no'], ['en-GB', 'nb-NO'], 'nb_NO']) {
    assert.equal(pickLanguage(languages), 'nb', JSON.stringify(languages));
  }
  for (const languages of [['en-US'], ['sv-SE', 'en'], ['de'], ['nl-NL'], [], undefined, ['none']]) {
    assert.equal(pickLanguage(languages), 'en', JSON.stringify(languages));
  }
});

test('the English and Norwegian texts have the same entries', async () => {
  const { TEXT } = await import('../src/features/adopt/text.mjs');
  const shape = value => typeof value === 'function' ? 'function'
    : Array.isArray(value) ? value.map(shape)
    : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, shape(value[key])]))
    : typeof value;
  assert.deepEqual(shape(TEXT.nb), shape(TEXT.en));
  // The page says cells, not panels (#196).
  assert.equal(TEXT.nb.picker.panels(1), '1 celle');
  assert.equal(TEXT.nb.picker.panels(5), '5 celler');
  assert.equal(TEXT.en.picker.panels(5), '5 cells');
  assert.equal(TEXT.nb.picker.payAmount(1098), 'Gi 1 098 kr med Vipps');
  // Card payment (#238): its own button, its own error when it is switched off, and no text that only fits Vipps.
  assert.equal(TEXT.nb.picker.payCard, 'Betal med kort');
  assert.equal(TEXT.en.picker.payCard, 'Pay by card');
  for (const t of [TEXT.en.picker, TEXT.nb.picker]) {
    assert.match(t.cardHint, /Visa/);
    assert.match(t.cardHint, /Mastercard/);
    assert.ok(t.errors[403]);
    for (const key of ['checking', 'unknown', 'held']) assert.doesNotMatch(t[key], /Vipps/, key);
  }
  assert.match(TEXT.nb.picker.paid(['C17']), /^Celle C17 er nå adoptert av deg\. Du finner den/);
  assert.match(TEXT.en.picker.paid(['C17', 'C18']), /^Cells C17, C18 are now adopted by you\./);
  // The popup after paying says the name waits for approval (#236).
  assert.match(TEXT.nb.picker.nameDialog.body(1), /står cellen som adoptert, uten navn/);
  assert.match(TEXT.en.picker.nameDialog.body(3), /the cells show as adopted, without a name/);
  // Every text a visitor can see, with the functions called on sample values; the keys are left out.
  const samples = [[['A1']], [['A1', 'A2']], ['A1', 'Kari'], [1], [5]];
  const texts = value => typeof value === 'string' ? [value]
    : typeof value === 'function' ? samples.flatMap(args => { try { return [String(value(...args))]; } catch { return []; } })
    : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
  for (const text of texts(TEXT)) assert.doesNotMatch(text, /panel/i, 'the page says cells, not panels');
});

test('every giver gets their own calm Nordlys colour, clear of the chosen pink, the same every time (#221, #250)', () => {
  const hue = colour => Number(/^hsl\((\d+), 42%, 60%\)$/.exec(colour)[1]);
  assert.deepEqual(GIVER_TONE, { saturation: 42, lightness: 60 }, 'muted, not a rainbow');
  assert.ok(GIVER_HUES.from >= 150 && GIVER_HUES.to <= 280, 'green to violet only');
  assert.equal(giverColor(4), giverColor('4'), 'the same id gives the same colour');
  assert.equal(giverColor(4), giverColor(4));
  for (let id = 1; id <= 500; id++) {
    const h = hue(giverColor(id));
    assert.ok(h >= GIVER_HUES.from && h <= GIVER_HUES.to, `id ${id}: hue ${h} is outside the pinks and reds`);
    const next = hue(giverColor(id + 1));
    assert.ok(Math.abs(h - next) >= 25, `ids ${id} and ${id + 1} look different (${h}° and ${next}°)`);
  }
  assert.match(giverColor('a1b2'), /^hsl\(\d+, 42%, 60%\)$/, 'ids that are not numbers work too');
});
