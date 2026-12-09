/** @OnlyCurrentDoc */
// The line above limits the script's access to this one spreadsheet,
// not all of the owner's spreadsheets.

/**
 * Receives paid adoptions ("Adopt a solar cell") from the Nordlys CMS, adds one row per payment
 * to the "Adopsjoner" tab and emails the finance contact. The CMS sends each payment until this
 * script confirms it, so a payment is never lost and never added twice (rows are matched on the
 * Vipps reference).
 *
 * Setup: see README.md in this folder. Script properties (Project settings → Script properties):
 *   SECRET  the same value as ADOPT_LEDGER_SECRET in the CMS settings
 *   EMAIL   who gets an email per payment, comma-separated (leave empty for no email)
 */

const SHEET_NAME = 'Adopsjoner';
// Columns are found by their header, so they can be moved but not renamed. A header added in a later
// version (Navn and E-post came with #195, Betalt med with #238) is added to the right of the existing
// columns, and an old header is renamed where it stands (#196: the page says cells, not panels).
const HEADERS = ['Betalt', 'Vipps-referanse', 'Navn', 'E-post', 'Beløp (kr)', 'Antall celler', 'Celler', 'Betalt med', 'Ført', 'Notater'];
const RENAMED = { 'Antall paneler': 'Antall celler', 'Paneler': 'Celler' };
const TIME_ZONE = 'Europe/Oslo';

// Run this once from the editor. It is the first function, so the Run button picks it by default.
// It creates the "Adopsjoner" tab and asks for permission to send email.
function setup() {
  const sheet = getSheet().sheet;
  sheet.activate();
  const email = PropertiesService.getScriptProperties().getProperty('EMAIL');
  if (!PropertiesService.getScriptProperties().getProperty('SECRET')) {
    SpreadsheetApp.getActiveSpreadsheet().toast('Set the SECRET script property before deploying.', 'Nordlys');
  } else {
    SpreadsheetApp.getActiveSpreadsheet().toast('The "' + SHEET_NAME + '" tab is ready' + (email ? ', emails go to ' + email : '') + '.', 'Nordlys');
  }
  // Touching MailApp here makes the permission prompt include sending email.
  console.log('Ready. Email quota left today: %s', MailApp.getRemainingDailyQuota());
}

// Called by the CMS. Running it by hand does nothing.
function doPost(e) {
  let body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (error) { return reply({ ok: false, error: 'Invalid JSON' }); }
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('SECRET');
  if (!secret || body.secret !== secret) return reply({ ok: false, error: 'Forbidden' });
  if (!Array.isArray(body.rows)) return reply({ ok: false, error: 'No rows' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  const received = [];
  const added = [];
  try {
    const { sheet, column } = getSheet();
    const last = sheet.getLastRow();
    const known = new Set(last > 1 ? sheet.getRange(2, column('Vipps-referanse'), last - 1, 1).getValues().map(row => String(row[0])) : []);
    body.rows.forEach(row => {
      const reference = clean(row.reference);
      if (!/^nordlys-adopt-[0-9a-f]{20}$/.test(reference)) return;
      received.push(reference);
      if (known.has(reference)) return;
      const paid = new Date(row.paidAt);
      const entry = {
        reference: reference, paid: paid, name: clean(row.name), email: clean(row.email),
        amount: Number(row.amount) || 0, count: Number(row.panelCount) || 0, panels: clean(row.panels),
        // The Vipps app, or a card on the Vipps card page (#238). Rows from an older CMS have no method.
        method: row.method === 'card' ? 'Kort' : 'Vipps',
        // An amount of the giver's own choice, without a cell (#240). Rows from an older CMS have no kind.
        donation: row.kind === 'donation',
      };
      const values = new Array(sheet.getLastColumn()).fill('');
      values[column('Betalt') - 1] = isNaN(paid) ? '' : paid;
      values[column('Vipps-referanse') - 1] = reference;
      values[column('Navn') - 1] = entry.name;
      values[column('E-post') - 1] = entry.email;
      values[column('Beløp (kr)') - 1] = entry.amount;
      values[column('Antall celler') - 1] = entry.count;
      values[column('Celler') - 1] = entry.donation ? 'Uten celle (valgfritt beløp)' : entry.panels;
      values[column('Betalt med') - 1] = entry.method;
      sheet.appendRow(values);
      sheet.getRange(sheet.getLastRow(), column('Betalt')).setNumberFormat('dd.mm.yyyy hh:mm');
      known.add(reference);
      added.push(entry);
    });
  } finally {
    lock.releaseLock();
  }

  const email = props.getProperty('EMAIL');
  if (added.length && email) {
    const total = added.reduce((sum, row) => sum + row.amount, 0);
    const lines = added.map(row => [
      Utilities.formatDate(row.paid, TIME_ZONE, 'dd.MM.yyyy HH:mm'), row.name || '(uten navn)', row.amount + ' kr (' + row.method.toLowerCase() + ')',
      row.donation ? 'uten celle' : row.count + ' celle' + (row.count === 1 ? '' : 'r') + ' (' + row.panels + ')', row.reference,
    ].join('  ·  '));
    MailApp.sendEmail({
      to: email,
      subject: 'Ny adopsjon: ' + total + ' kr (' + added.length + (added.length === 1 ? ' betaling' : ' betalinger') + ')',
      body: 'Nye gaver via «Adopter en solcelle», med celler eller et valgfritt beløp (Vipps-appen eller kort):\n\n' + lines.join('\n') +
        '\n\nRadene ligger i fanen «' + SHEET_NAME + '»: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl() +
        '\n\nBeløpene er brutto. Vipps-gebyret og utbetalingen står i oppgjørsrapporten i Vipps-portalen (Rapporter).',
    });
  }
  return reply({ ok: true, received: received });
}

// The tab, and a lookup from header to column number (1-based). Adds headers that are missing.
function getSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  headers.forEach((header, i) => {
    if (RENAMED[header] && headers.indexOf(RENAMED[header]) < 0) {
      headers[i] = RENAMED[header];
      sheet.getRange(1, i + 1).setValue(headers[i]);
    }
  });
  HEADERS.filter(header => headers.indexOf(header) < 0).forEach(header => {
    headers.push(header);
    sheet.getRange(1, headers.length).setValue(header).setFontWeight('bold');
  });
  return { sheet: sheet, column: header => headers.indexOf(header) + 1 };
}

// Trims and shortens a value, and stops text starting with = + - @ from running as a formula.
function clean(value) {
  const text = String(value || '').trim().slice(0, 500);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
