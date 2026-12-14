# Phones by IMEI, customer & supplier profiles, warranty, repairs (prototype v4)

Each capability is labelled **implemented (prototype)**, **simulated** or **planned**, following `CODEX_HANDOFF.md`.

> Data lives in this browser's `localStorage` (`techstore_v3_inv`) with sample records marked `sample: true`. It is not an authoritative inventory or ledger.

## 1. Buying a phone (Products & inventory → Add phone)

| Field | Rule |
|---|---|
| Phone name / model | required, e.g. "iPhone 16 Pro" |
| Purchase date | required, `YYYY-MM-DD`, not in the future |
| IMEI 1 | required, 15 digits, **Luhn check digit**, unique across all phones |
| IMEI 2 | optional (dual-SIM / eSIM), same rules, must differ from IMEI 1 |
| Storage | 64 GB – 1 TB |
| Color, condition | color required |
| Bought from | an existing supplier, or "someone new" (name + phone → a supplier profile is created) |
| Cost / selling price | integer USD cents |
| Supplier warranty until | any typed date, or quick +3 m / +6 m / +1 y / +2 y from the purchase date |

* Live IMEI feedback while typing: digit count, Luhn failure, or "already registered on DV-…".
* **Save & add another** keeps model, storage, color, supplier, date, prices and warranty, and clears only the IMEIs, for batch purchases.
* The phone is linked to a catalog product named `model + storage` (created if missing, marked `serialized`). Its **catalog stock is always the number of phones in stock** (`Inv.syncStock`), so it cannot drift.
* Optional "paid in cash from the drawer" posts a USD cash-out to the cash ledger.
* General products (accessories, laptops) still use quantity stock, and now take an optional warranty: a number of months, or a fixed end date you type.

**Implemented (prototype).**

## 2. Selling a phone (Sell phone, or the POS)

* In the POS, tapping an IMEI-tracked product opens **Sell phone** instead of adding a quantity to the cart.
* Pick the phone by scanning or typing the IMEI. The last 4+ digits are enough when they match one phone in stock. The panel shows the model, both IMEIs, the supplier, the purchase date and the cost.
* Customer name and phone number are required. Existing customers are matched by phone number, ignoring spaces, a leading `0` and `+961`/`00961`, so "+961 70 555 444" and "070555444" are the same person. Otherwise a new customer profile is created.
* Price (with live profit and a below-cost warning), sale date, customer warranty date (typed or quick buttons), payment method and notes.
* The sale is written to the phone, to legacy **Sales history** (items include the IMEI) and to **Payments**. A Cash USD sale also posts to the cash drawer. Card and bank transfer are recorded as *pending verification*.
* The save button disables on submit, so a double-click cannot sell twice. A phone that is not in stock cannot be sold.
* Printable sale receipt with IMEI(s) and warranty end date. Printable shelf label.

**Implemented (prototype).**

## 3. Warranty

* Two warranties per phone:
  * **supplier → you** (`supplierWarrantyUntil`)
  * **you → customer** (`sale.warrantyUntil`)

  Both are plain dates you can change at any time. Each change is logged in the phone's history.
* Status: *none*, *active*, *ending ≤ 30 days*, *expired*. Shown everywhere as a badge with time left.
* **Warranty tab:** customer and supplier lists filtered by active, ending or expired. "Change date", "Repair" or "Defect" from each row.
* Notifications warn about customer warranties ending within 30 days.

**Implemented (prototype).**

## 4. Customer profile (Customers)

* Directory with search by name, phone or IMEI. Shows phones bought, repairs, total spent and last activity.
* The profile panel shows:
  * Call and WhatsApp buttons
  * phones bought, with IMEIs, sale date, price and warranty status
  * repairs
  * older POS purchases under the same name
  * actions: *Sell a phone*, *New repair*, *Edit*
* Editing a customer updates the name and phone on their sales and repairs. A customer with history cannot be deleted.

**Implemented (prototype).**

## 5. Supplier profile, defects and exchanges (Suppliers & purchases)

* **Suppliers tab:** phones bought, total spent, phones under warranty, open claims, last purchase.
* **Supplier profile:**
  * phones *under supplier warranty*, each with a **Defect / exchange** button
  * all other phones bought from them
  * the full claim history
* **Purchases tab:** purchases by month, by supplier, and the full list.
* **Defects & exchanges tab** (supplier claims):
  1. **Report defect** works only when the phone is in stock or sold, and its supplier warranty is still active. You describe the defect and choose exchange, refund or repair. The phone moves to *With supplier*, so it leaves stock.
  2. **Record result:**
     * **Exchanged:** enter the replacement IMEI(s) and its warranty. The old phone becomes *Exchanged*. A new phone record is created; if the original had been sold, it is recorded as sold to the same customer with the same customer warranty, otherwise it goes back into stock. Both records link to each other.
     * **Refunded:** enter the amount, and optionally take it as cash into the drawer. The phone becomes *Returned*.
     * **Repaired** or **Rejected** (a reason is required): the phone returns to its previous state.

**Implemented (prototype).** The supplier is not contacted by the app; the operator records what the supplier did (**manual**).

## 6. Repairs

| Field | |
|---|---|
| Device name | required; or link by IMEI, which fills the device and the customer automatically |
| Issue | required, with quick chips (broken screen, battery, charging port…) |
| Who repairs it | required; remembered technicians appear as chips |
| Repair cost | what you pay for parts or the technician |
| Charge to customer | 0 when free or under warranty |
| Date received | required |
| Expected handover date | optional; quick buttons for today, +1 d, +3 d and +1 week |

* Workflow: **Received → Repairing → Ready for pickup → Handed over**, or **Cancelled** (a reason is required). Every step is timestamped in the history.
* **Handover** records the real handover date (it cannot be before the received date). Optionally the customer's cash payment is posted to the drawer.
* If the IMEI belongs to a phone you sold that is still under customer warranty, the form and the detail panel say so and suggest charging $0. When the supplier warranty is also active, the panel links to *claim it from the supplier*.
* KPIs: in the shop, ready, overdue (past the expected handover date), and repair profit this month.
* Filters by status or technician. Search. WhatsApp "ready for pickup" message. Printable repair ticket. CSV export.

**Implemented (prototype).**

## 7. Money and data rules

* Inventory, sale, claim and repair amounts are integer USD cents (`TSMoney.parseMinor`).
* The legacy catalog still stores float dollars. Device sales are written into it for compatibility only, which is known debt (see `docs/MONEY-TRANSFER-AND-FX.md` §3).
* Dates are calendar strings (`YYYY-MM-DD`), so warranty arithmetic has no timezone drift. `addMonths` clamps to the month end (31 Jan + 1 month = 28/29 Feb).
* Records are never deleted. Status changes and edits are appended to `history`.

## 8. Tests

`npm test` runs `tests/inventory.test.js`, which covers:

* IMEI Luhn validation and check digit
* warranty states and month arithmetic
* phone and sale validation, including IMEI uniqueness
* phone-number matching
* customer and supplier summaries
* every claim resolution, including exchange to the same customer
* the repair workflow, including handover-date and cancel-reason rules

## 9. Planned (production)

* Server tables: `Device` (serialized inventory item), `Supplier`, `Purchase`/`PurchaseLine`, `DeviceSale`, `SupplierClaim`, `Repair` and `RepairEvent`. See `uml/02-domain-class-diagram.puml`.
* A unique index on IMEI. Optional GSMA/IMEI blacklist check before buying used phones.
* Supplier payables, purchase orders and receiving.
* Repair parts used from stock.
* Customer consent for WhatsApp/SMS messages.
* RBAC: only supervisors can change warranty dates, edit costs or close claims.


## Battery health (v6.1) — Implemented

- When adding or editing a phone, enter **Battery health %**, as shown on the phone (iPhone: Settings → Battery → Battery Health), and optionally **charge cycles**.
- Both are optional. Health must be a whole number from 1 to 100; cycles from 0 to 5000.
- **Labels:**
  - Good: 90 % or more
  - Fair: 80–89 %
  - Replace soon: below 80 % (80 % is the usual battery-service threshold)
- **Where it appears:**
  - the phone list (coloured %)
  - the phone panel
  - the printed description card (no customer data)
  - the CSV export
- Changes are recorded in the phone's history.
- The value is typed in by staff; it is **not** read from the device (reading it automatically is **planned**, and would need a diagnostics tool).


## Customer history — everything bought (v6.4) — Implemented

`TSInv.customerHistory(customer, sources)` builds one list from phones, POS sales, subscriptions, SIM operations, repairs, bills, transfers and exchange trades.

**Matching:**
- records linked by customer id first
- otherwise the same phone number (7+ digits, normalised) or the exact full name
- "Walk-in" never matches
- a phone sale already counted from the device is not counted again from the POS sales list

**Spend:**
- counted: USD phones, store items, subscriptions and line operations, and delivered repairs
- not counted: cancelled items, bills, transfers and exchange, which are pass-through money

**Limits (prototype):**
- matching by name can join two different people who share a name; adding the phone number avoids this
- old POS records without a saved date are dated from their display time
- **Planned:** a server-side customer id on every record

## Box sticker (v6.5) — Implemented

- **Where:** in the Add phone form, press **Save & print sticker**. You can reprint later from the phone drawer (**Box sticker**) or the tag button on the phone row.
- **Sizes:** 50×30 mm (the default; fits most phone boxes), 58×40, 40×30 and 60×40 mm. The print page uses the exact label size with zero margins.
- **Content:** store name, phone reference, model, storage and colour, condition and battery health, price, IMEI barcode and the IMEI digits. Price, barcode, condition, battery and store name can each be turned off. Copies: 1–20. Choices are saved in this browser's preferences.
- **Barcode:** Code 128, drawn by `assets/js/barcode.js` with no network or library. The barcode holds IMEI 1 only, so scanning it finds the phone in the Sell form. It was checked by decoding a rendered sticker.
- **Limits:** printing goes through the browser print dialog. Pick the label printer and its label size, set margins to none and scale to 100%. Some browsers block printing from embedded frames and show an error message. There is no direct driver integration with Zebra, Brother or Xprinter (planned).

## Store profile — name and logo (v6.6) — Implemented

- **Where:** Settings → Store profile.
- **Logo:** pick a PNG, JPG, WEBP, GIF or SVG file up to 5 MB. A square image with a transparent or white background works best. It is resized to at most 256 px, saved as PNG in this browser (`techstore_ui_prefs.storeLogo`) and included in the JSON backup.
- **Shown in:**
  - the sidebar and the phone top bar
  - the browser tab icon
  - every receipt and slip
  - box stickers, printed in greyscale for thermal labels
  - printed descriptions and the website preview
- **Limits:** the profile is saved per browser. A second device needs the profile entered again, or a central settings store (planned). Very large images may not fit in browser storage; the app then shows an error message and keeps the old logo.
