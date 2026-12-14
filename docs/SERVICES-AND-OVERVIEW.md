# v5 — Services, stock purchases, overview and customisation

Status labels used below:
- **Implemented**: works in the prototype with validation and tests.
- **Simulated**: recorded manually in the prototype; no outside system is called.
- **Planned**: not built yet.

Every amount is an integer in minor units. USD values are cents, and rates are micros (×10⁶). All data lives in browser `localStorage` and is **not authoritative**.

## SIM cards & recharge (`services-domain.js`, `services-store.js`, `services-ui.js`)

| Feature | Status |
|---|---|
| **Line recharge (validity)** for Alfa or touch: 1, 2, 3 or 6 months, 1 year, or a custom number of days. You enter the cost and selling price by hand. The page shows the line's valid-until date. | Implemented / Simulated |
| **Send $ credit to a number**: you enter the credit sent, your cost and your selling price, with quick $1, $2, $5… chips. | Implemented / Simulated |
| **New SIM / line sale** | Implemented / Simulated |
| Renew from a row (prefilled), cancel with a reason (cash is refunded), lines ending within 5 days, a "last price" hint per duration | Implemented |
| Telecom recharge API (no request is sent to Alfa or touch) | Planned |

## Subscriptions

| Feature | Status |
|---|---|
| **+ New subscription** opens a form with: name, sold by **months or tokens**, quantity, *what I bought it for*, *what I sell it for*, start date, end date (automatic for months, optional for tokens), customer, account and payment | Implemented |
| Profit preview, renew (linked through `renewedFrom`), cancel with a reason, WhatsApp reminder, and ending-soon / expired filters | Implemented |
| Activation with Netflix, Shahid, OpenAI and similar services | Simulated (manual) |

## Bill payments

| Feature | Status |
|---|---|
| **New bill payment** (this was the broken button): type, company, account number (autofilled from the previous bill), customer, USD or LBP, amount, your fee, and cash collected into the drawer | Implemented |
| Status pending → paid (requires the provider receipt reference) or cancelled (requires a reason; cash is returned). Paying is never faked: without a reference the bill stays pending. | Implemented |
| Paying through the utility's own system | Simulated (manual) |

## Products & inventory: stock purchases

| Feature | Status |
|---|---|
| **Add product** no longer offers a phone choice. Phones keep their own *Add phone (IMEI)* button. | Implemented |
| Product details: name, company/brand, model, colour, category, description and SKU | Implemented |
| **Purchase from a supplier** (for example "100 earphones"): supplier (existing or new), date, quantity, cost per piece, selling price, paid from cash, and a warranty (months or a fixed date). Stock is added to inventory automatically. | Implemented |
| **Buy more** (restock) uses a weighted-average cost. A product detail panel shows the purchase history. | Implemented |
| The supplier profile and the Purchases tab list product purchases as well as phones, and total spent includes both | Implemented |

## Print phone description

From a phone's detail panel, its table row, or the toast shown after adding a phone, choose **Print description**. The card shows the model, storage, colour, condition and, optionally, the price, IMEI, store name, an offered warranty and extra lines. It **never contains customer names, phone numbers or dates**. When printing, only the card is printed. This feature is Implemented.

## Currency exchange: manual rate

| Feature | Status |
|---|---|
| A "Rate for this exchange" field on the desk overrides the rate for one trade. It warns if you would lose money against the reference rate, and offers "Save as the new rate". The trade stores `manualRate` and `savedRate`. | Implemented (tested) |
| Edit the customer and reference rate from the Rates tab (pencil icon) | Implemented |

## Money transfer provider logos

| Feature | Status |
|---|---|
| Al Ansari, MoneyGram and BOB Finance: the badge shows the company's website icon, loaded at runtime by the browser. If it cannot load (offline), the coloured initials show instead. | Implemented |
| Upload your own logo per provider in Transfers → Providers. It is resized to 128 px and stored on this device. Use this for Fouad, which has no public website we could find. | Implemented |
| Turn web logos off in Settings → Make it yours | Implemented |

Sources used to identify the official sites:
- https://alansariexchange.com/faq/
- https://bob-finance.com/Inside/InsidePages/AboutUs
- https://www.moneygram.com/lu/en/corridor/syria

## Overview dashboard (`dashboard.js`)

Every number on the Overview comes from the modules' own records.

| Feature | Status |
|---|---|
| **What I earn from each feature**: a donut chart and a list of revenue, profit and count per feature, with a share of total and a trend against last month, plus a month selector. The features are phone sales, products (POS), repairs, transfers (commission), exchange (spread), SIM, subscriptions and bills (fee). Calculated by `TSSvc.earnings`. | Implemented (tested) |
| KPIs: income today, profit this month with trend, cash drawer, and items needing attention | Implemented |
| Last 7 days of income and profit; a needs-attention list across all modules; a recent-activity feed; module cards | Implemented |
| POS product profit is logged from checkout by wrapping the legacy `confirmCheckout`. It counts sales made from v5 onwards. | Implemented |

## Bug sweep and UI

- Sales history **Export** and Reports **Export** (12-month earnings by feature) produce real CSV files. Report cards open the Overview.
- **Finance & accounts** now shows the live cash drawer, the cash movement ledger (exportable), **Record expense** (cash out, with an audit entry) and net profit = profit − expenses.
- Settings: the old Store configuration card only showed a toast. It is replaced by **Make it yours**: store name (sidebar and printed cards), your name (greeting), 8 accent colours, compact density and sharp corners.
- Customers moved to the top of the sidebar. **Add customer** is first in the New menu, and the **C** shortcut opens it.
- Toasts no longer cover the buttons of open dialogs.
- Badges and notifications cover pending bills, subscriptions ending soon and lines ending soon.
- Backup includes services data, and reset also resets it.
- Online orders and website publishing remain demo-only (Planned).

## Tests

- `tests/services.test.js` covers SIM validation and validity dates, months vs tokens subscriptions, bill status rules, and earnings by feature.
- A browser end-to-end script (37 checks) covers:
  - manual FX rate
  - 100-piece purchase linked to a supplier, and restock
  - 1-year recharge and $ credit
  - subscription months and tokens
  - bill create and pay
  - description card without customer data
  - overview earnings and POS profit
  - expense, settings, logos and navigation


## Card price list — Alfa & touch (v6.2) — Implemented

*SIM cards & recharge → Card prices* holds, for **each network**, what a card costs you and what you sell it for. It covers 1, 2, 3 and 6 months, 1 year, a new SIM/line, and a $ credit fee per transfer.

- **Recharge form:**
  - picking a network and a duration fills cost and price
  - the duration cards show that network's price
  - custom days have no list price, so you type it
- **$ credit:** cost = credit sent + fee cost; price = credit sent + fee price.
- **One-off changes:** the price can still be changed for a single sale; that changes only that sale, not the list.
- **Checks:** costs and prices must be 0 or more. Selling below cost is allowed but shown in red.
- **Starting values:** the defaults ($11 for 1 month, $105 for 1 year, …) are only a starting point. Edit them to your real prices.
- **Simulated:** the list is stored on this device (localStorage) like the rest of the prototype. A production version keeps it server-side with an audit trail and per-user permission to change prices (**planned**).


## Payments: Whish Money and OMT (v6.3)

| Method | Cash drawer | Status |
|---|---|---|
| Cash USD / Cash LBP | Added to the drawer | Completed |
| Card | Not added | Phone/POS sales: pending verification |
| Whish Money / OMT | Not added; the money goes to the shop's wallet account | Phone/POS sales: pending verification. An optional transfer reference is stored as `payRef`. |

- **Implemented (manual record):** staff do the Whish or OMT transfer in the Whish/OMT app or at the agent, then record it here.
- **Planned:** reading wallet transactions automatically through a Whish or OMT merchant integration. It needs a provider contract and must never mark a payment confirmed without the provider's confirmation.

## Subscriptions — Quick sell (v6.3) — Implemented

- Saved plans hold the name, months or tokens, cost, selling price and tile colour.
- **Selling:** tapping a tile opens *Sell · <plan>* with everything filled in and the cursor in *Customer*. The sale is linked to the plan (`planId`).
- **Editing:**
  - *Edit tiles* lets you edit, delete (sold subscriptions are kept) and move tiles left or right
  - *+ Add subscription* creates a tile
  - the normal form can *Also save as a quick-sell plan*
- **Checks:** a name is required; quantity must be more than 0; cost 0 or more; price more than 0; two tiles can't share a name.
- **Storage:** plans are stored with the services data on this device (prototype).

## Point of Sale hub (v6.7) — Implemented

`assets/js/pos-ui.js` replaces the POS page (`pages.pos`). The legacy cart, checkout, offline queue and IDs (`#cartRows`, `#cartTotal`, `#posDiscount`, `#posCustomer`) are kept.

- **Cart vs services.** Store items go in the cart: many items, one payment. Services open their own existing form and receipt, which validate their own details: IMEI, number and months, plan, account, provider reference. POS only opens them, so their rules are not duplicated.
- **Tiles:** phone sale, line recharge, $ credit, SIM, subscription, bill, send money, pay out, exchange (goes to the exchange desk), new repair, hand over (goes to repairs filtered to Ready).
- **Quick sell:** subscription plan chips, and Alfa/touch recharge chips priced from `TSSvc.priceFor`.
- **Search:** filters tiles, chips and items by every typed word. An exact IMEI, or a unique ending of 4+ digits, matches an in-stock unit, and Enter opens Sell phone with it.
- **Today strip:** uses `DASH.earnings(today)`. Profit is marked sensitive (privacy mode).

## Bill payments without a customer name (v6.7) — Implemented

- `validateBill` no longer requires `customerName`. Company and account identify a bill.
- `BILL_COMPANY` (exported) holds the usual company per type. Generator and Other have none and are typed by hand.
- A known account (paid here before) fills in company, type, currency and fee, and shows how many times it was paid.
- The phone is optional. Older bills that have a name still show it in the list and on the receipt.

## Payments & sales check (v6.8) — Implemented

`assets/js/sales-report.js` (pure, tested) builds one list of sale lines from all modules; `assets/js/payments-ui.js` replaces `pages.payments`.

- **Periods:** day, week (Monday–Sunday), month; `shift()` moves to the previous or next one.
- **What counts as a sale** follows `TSSvc.earnings` (the Overview):
  - phones, store items, delivered repairs, SIM and recharge, subscriptions: the price paid;
  - completed transfers: the commission;
  - completed exchanges: the spread;
  - paid bills: the fee.
  - Left out: returned phones, refunded store sales, and cancelled, reversed, open or unpaid records.
- **Pass-through money** (bill amount, transfer volume, exchange volume) is summed apart as "handled for others".
- **Payment methods:** old records with "Cash" are read as Cash USD (Cash LBP for an LBP bill). Card, Whish Money, OMT and bank transfer are "to confirm". Repairs have no method yet, so they show "Not recorded".
- **Drawer count:** `drawerCheck(expected, counted)` gives the difference per currency. Counts are saved in `localStorage` (`techstore_cash_counts`), only as the owner's note. This is not an accounting record and does not post anything to the cash ledger.
- All amounts are integer USD cents. LBP fees are converted with the saved rate (`Fin.usd`).
