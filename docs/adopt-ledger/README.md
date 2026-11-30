# Adoption finance sheet

Every paid "Adopt a solar panel" gift (Vipps) becomes a row in a Google Sheet for the finance group, and the finance contact gets an email per payment (#182). [Code.gs](Code.gs) is the Apps Script that receives them from the CMS.

The CMS sends: payment time, Vipps reference, amount, number of panels and panel ids. No names or email addresses. It keeps sending a payment until the sheet confirms it, and the sheet ignores a reference it already has, so nothing is lost or added twice.

Bookkeeping should still use the **settlement report** in the Vipps business portal (Rapporter): Vipps pays out one amount per settlement with its fee deducted, and the report shows which payments and fees it covers. Use this sheet to see each payment as it happens and to reconcile against the report. Refunds are made in the Vipps portal and appear in the settlement report, not here.

## Set up (once, by the finance contact)

1. Create a Google Sheet in a Nordlys account, not a personal one, and share it only with whoever does the bookkeeping.
2. **Extensions → Apps Script**. Replace the editor contents with [Code.gs](Code.gs) and save. Name the project, for example *Nordlys adopsjoner*.
3. **Project settings (gear) → Script properties → Add script property**:
   - `SECRET`: a long random value (at least 24 characters). The same value goes into the CMS as `ADOPT_LEDGER_SECRET`. Keep it out of chat and email; the person setting up the CMS can generate it and enter it in both places.
   - `EMAIL`: who gets an email per payment, for example the finance address. Several addresses are separated by commas.
4. Back in the editor, press **Run** with `setup` chosen. Google warns that the app is unverified because it is your own script, and asks for access to this spreadsheet and to send email as you. `setup` creates the **Adopsjoner** tab.
5. **Deploy → New deployment → Web app**. *Execute as*: **Me**. *Who has access*: **Anyone**. Deploy and copy the URL ending in `/exec`.
6. Give the URL to whoever runs the CMS. On the VM it goes into `/etc/nordlys-cms.env` as `ADOPT_LEDGER_URL`, together with `ADOPT_LEDGER_SECRET`, and then `nordlys-publisher` is restarted. Earlier payments that were not sent yet are sent within seconds.

"Anyone" only lets the CMS add rows when it knows the secret. Nobody can read the sheet through the web app.

## Columns

Betalt, Vipps-referanse, Beløp (kr), Antall paneler, Paneler, Ført, Notater. **Ført** and **Notater** are for the finance group. Add new columns to the right of them so the script keeps writing to the right places.

## Changing the script

After editing, use **Deploy → Manage deployments → Edit → New version**. This keeps the same URL. A new deployment gets a new URL, which must then be changed in the CMS settings.
