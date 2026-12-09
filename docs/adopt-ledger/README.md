# Adoption finance sheet

Every paid "Adopt a solar cell" gift (Vipps app or card) becomes a row in a Google Sheet for the finance group, and the finance contact gets an email per payment (#182). [Code.gs](Code.gs) is the Apps Script that receives them from the CMS.

The CMS sends: payment time, Vipps reference, the giver's name, their email address if they gave one, amount, number of cells, cell ids, whether the giver paid in the Vipps app or by card (#238) and whether the gift was cells or an amount of the giver's own choice without a cell (#240). Card payments also go through Vipps (the Vipps card page), so they show up in the Vipps portal with the other payments. The name is required on the adopt page because the accounts need it (#195); whether it is shown on the car is the giver's choice. Share the sheet only with the people who do the bookkeeping. The CMS keeps sending a payment until the sheet confirms it, and the sheet ignores a reference it already has, so nothing is lost or added twice.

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

Betalt, Vipps-referanse, Navn, E-post, Beløp (kr), Antall celler, Celler, Betalt med, Ført, Notater. **Betalt med** is *Vipps* or *Kort*. **Ført** and **Notater** are for the finance group. The script finds the columns by their header, so you can move them and add your own, but do not rename them. In a sheet made before #195, the first payment after the update adds **Navn** and **E-post** to the right and renames **Antall paneler** and **Paneler** to **Antall celler** and **Celler** where they stand. A script from before #238 ignores the payment method; after updating the script, the next payment adds **Betalt med** to the right. A gift without a cell (#240) has 0 in **Antall celler**; with the script from #240 its **Celler** says *Uten celle (valgfritt beløp)*, and an older script leaves it empty.

## Changing the script

Replace the code in the editor with the new [Code.gs](Code.gs) and save. Then use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL. A new deployment gets a new URL, which must then be changed in the CMS settings.
