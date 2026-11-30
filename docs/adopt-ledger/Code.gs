/** @OnlyCurrentDoc */
// The line above limits the script's access to this one spreadsheet,
// not all of the owner's spreadsheets.

/**
 * Receives paid adoptions ("Adopt a solar panel") from the Nordlys CMS, adds one row per payment
 * to the "Adopsjoner" tab and emails the finance contact. The CMS sends each payment until this
 * script confirms it, so a payment is never lost and never added twice (rows are matched on the
 * Vipps reference).
 *
 * Setup: see README.md in this folder. Script properties (Project settings → Script properties):
 *   SECRET  the same value as ADOPT_LEDGER_SECRET in the CMS settings
 *   EMAIL   who gets an email per payment, comma-separated (leave empty for no email)
 */

const SHEET_NAME = 'Adopsjoner';
const HEADERS = ['Betalt', 'Vipps-referanse', 'Beløp (kr)', 'Antall paneler', 'Paneler', 'Ført', 'Notater'];
const TIME_ZONE = 'Europe/Oslo';

// Run this once from the editor. It is the first function, so the Run button picks it by default.
// It creates the "Adopsjoner" tab and asks for permission to send email.
function setup() {
  const sheet = getSheet();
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
    const sheet = getSheet();
    const last = sheet.getLastRow();
    const known = new Set(last > 1 ? sheet.getRange(2, 2, last - 1, 1).getValues().map(row => String(row[0])) : []);
    body.rows.forEach(row => {
      const reference = clean(row.reference);
      if (!/^nordlys-adopt-[0-9a-f]{20}$/.test(reference)) return;
      received.push(reference);
      if (known.has(reference)) return;
      const paid = new Date(row.paidAt);
      sheet.appendRow([isNaN(paid) ? '' : paid, reference, Number(row.amount) || 0, Number(row.panelCount) || 0, clean(row.panels), '', '']);
      known.add(reference);
      added.push({ reference: reference, paid: paid, amount: Number(row.amount) || 0, count: Number(row.panelCount) || 0, panels: clean(row.panels) });
    });
  } finally {
    lock.releaseLock();
  }

  const email = props.getProperty('EMAIL');
  if (added.length && email) {
    const total = added.reduce((sum, row) => sum + row.amount, 0);
    const lines = added.map(row => [
      Utilities.formatDate(row.paid, TIME_ZONE, 'dd.MM.yyyy HH:mm'), row.amount + ' kr',
      row.count + ' panel' + (row.count === 1 ? '' : 'er') + ' (' + row.panels + ')', row.reference,
    ].join('  ·  '));
    MailApp.sendEmail({
      to: email,
      subject: 'Ny adopsjon: ' + total + ' kr (' + added.length + (added.length === 1 ? ' betaling' : ' betalinger') + ')',
      body: 'Nye gaver via «Adopter et solcellepanel» (Vipps):\n\n' + lines.join('\n') +
        '\n\nRadene ligger i fanen «' + SHEET_NAME + '»: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl() +
        '\n\nBeløpene er brutto. Vipps-gebyret og utbetalingen står i oppgjørsrapporten i Vipps-portalen (Rapporter).',
    });
  }
  return reply({ ok: true, received: received });
}

function getSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.getRange('A:A').setNumberFormat('dd.mm.yyyy hh:mm');
  }
  return sheet;
}

// Trims and shortens a value, and stops text starting with = + - @ from running as a formula.
function clean(value) {
  const text = String(value || '').trim().slice(0, 500);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
