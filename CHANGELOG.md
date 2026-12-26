# Changelog

## Landing page v0.4 (landing-v1) — product photos from the API

- Every product shows its main photo (`images[0]`, API address in front, alt text = product name) on cards, in the mini cart, in the cart and in the hero card.
- Product page: main photo plus thumbnails when a product has more than one photo.
- Empty `images` list, or a photo that fails to load: the product's drawing shows as the placeholder ("No photo yet").
- Mock API returns `images` (sample photos for some products, none for others). "Add to cart" no longer wraps onto two lines.
- Tests: 18 unit, 91 browser checks, 14 preview checks pass.

## Landing page v0.3.5 (landing-v1) — Alexandria Arabic font

- Arabic text now uses Alexandria (open licence, 31 KB, served from the site) in place of Readex Pro, as asked.
- Tests: 16 unit, 82 browser checks, 14 preview checks pass.

## Landing page v0.3.4 (landing-v1) — detachable header

- When the page is scrolled, the header detaches into a floating rounded glass bar with a gap around it, and attaches again at the top. The page does not jump; the phone menu still works.
- Tests: 82 browser checks pass.

## Landing page v0.3.3 (landing-v1) — modern Arabic font

- Arabic text now uses Readex Pro (open licence, 23 KB, served from the site; the CSP is unchanged). Before, it fell back to whatever font the device had.
- The one-file preview has the font built in. Tests: 79 browser checks pass.

## Landing page v0.3.2 (landing-v1) — realistic photos

- Realistic studio photos (AI-made, generic placeholders) in the hero, category tiles and category panels, in place of the drawings there. Light mode blends them into the page; dark mode shows them on rounded light tiles.
- Product cards and product pages keep the drawings: the generic photos must never stand for a specific product.
- If a photo fails to load, the drawing takes its place. The one-file preview has the photos built in.
- Tests: 16 unit, 78 browser checks, 14 preview checks pass.

## Landing page v0.3.1 (landing-v1)

- The shop-facts bar now stays at the top with the header while scrolling.
- A `hero.image` photo published in the home content replaces the phone drawings in the hero.
- Browser checks for both, and for the theme switch (73 checks pass).

## Landing page v0.3 (landing-v1) — glass design, light and dark modes

- Removed all 3D (tilting phone, floating icons, drag to turn, tilting cards), as asked.
- New clean layout like big electronics shops: shop-facts bar, header search, hero with realistic phone drawings and a glass "in the shop" card, category tiles, category panels, "In the shop" grid, WhatsApp banner, shop-facts row.
- Light and dark modes with a header switch; follows the system until the visitor chooses.
- Frosted glass look on panels, cards, header and drawer.
- New `landing/public/js/art.js`: realistic SVG drawings per product kind, used until the API has photos.
- Tests: 16 unit, 70 browser checks, 13 preview checks pass.

## Landing page v0.2 (landing-v1) — sales-first redesign

- Dark design focused on selling. Home: 3D phone hero that turns with the pointer and shows products in stock on its screen, with a spotlight card to add them to the cart; moving strip of shop facts; category tiles; "In the shop" grid; category shelves; WhatsApp call to action.
- Product cards tilt in 3D. Add to cart flies the picture into the cart and opens a mini cart drawer.
- Product page: 3D stage you can drag to turn, buy box with quantity stepper, "Buy now", sticky buy bar on phones, "More in this category" shelf.
- Product list: sticky search and category bar, loading placeholders, cards animate in.
- New `landing/public/js/fx.js` for all effects. No new libraries, CSP unchanged. All motion is off under reduced motion.
- Fixed: content-block padding no longer leaks onto full-width buttons.
- Still no invented prices, stock or offers: everything shown comes from the API. Tests: 16 unit, 70 browser checks, 13 preview checks pass.

## Landing page v0.1 (landing-v1) — Wallycell storefront

- New `landing/`: static site for Cloudflare Pages that calls only `/api/public/*` from the browser. Pages: home, product list with search and categories, product detail, cart, order form, order confirmation, and one page for each published content page.
- English and Arabic with right-to-left layout. Content and product names come from the API in the chosen language. A missing Arabic block shows the English one.
- Money in integer minor units, USD and LBP, currency shown next to every amount. A cart holds one currency only.
- Orders send an `Idempotency-Key` (UUID v4) that is reused on retry, double click and reload, and renewed when the order changes. Includes the hidden `website` field and messages for 409, 422 and 429 (with a `Retry-After` countdown).
- Simulated: `landing/dev/mock-server.js` mocks the API from the contract for local testing; the real API is not live yet.
- One-file preview: `landing/preview/wallycell-preview.html` opens by double-click, with the mock API and sample data built in and no network use (`npm run preview` rebuilds it).
- Tests: 16 unit tests, a 70-check browser test and a 13-check preview test (`landing/tests`). The dashboard prototype, `server/` and `assets/` are unchanged.

## v6.8.1 (0.6.9) — Full QA with the Playwright MCP server

- QA of the whole dashboard through the Playwright MCP server: 132 page loads (4 screen sizes / languages), 731 button clicks with empty-form submits, and 13 end-to-end shop flows. Report: `docs/QA-REPORT.md`. Scripts: `tests/mcp/`.
- Fixed: exchange history print buttons had no label for screen readers.
- Fixed: rate board "Full screen" did nothing on browsers without full screen (iPhone Safari). It now fills the window, with a close button.
- Fixed: Point of Sale "Saved rate…" line was not translated to Arabic.
- Found, not built yet: there is no way to restore an exported backup.

## v6.8 — Payments & sales check: day, week and month

Implemented:
- **Payments page is now a sales check.** Switch between **Day**, **Week** (Monday to Sunday) and **Month**, go back to earlier periods with the arrows, or pick any date.
- **Everything sold, from every part of the shop**, in one list: phones, store items, repairs, SIM and recharge, subscriptions, bill fees, transfer commissions and exchange profit. You can search it, filter by type or payment method, and tap a row to open the sale.
- **Top numbers:** sales, profit and margin, number of operations and the average sale. Sales are compared with the previous day, week or month.
- **How customers paid:** totals for Cash USD, Cash LBP, Card, Whish Money, OMT and the other methods. Card and wallet payments are marked **To confirm** until you check them with the provider. Tap a method to see only those sales.
- **What you sold:** sales and profit for each feature. Tap one to filter the list.
- **Day by day chart** for a week or month. Tap a day to open it.
- **Money handled for others** (bill amounts, transferred and exchanged money) is shown separately. It passes through the drawer but is not your sale.
- **Count the cash drawer** at closing: type the USD and LBP you counted and the app shows "Matches", "Short $5.00" or "Over …" against the drawer balance. Saved on this device as a note; it does not change the balance.
- **Print** a day, week or month report (receipt size) and **export CSV** of the shown sales.
- Long lists show 40 rows at a time with **Show more**.
- Point of Sale "Today" strip links to **Today's check**.
- The older store checkout receipts (USD/LBP received, rate, refunds) stay at the bottom of the page.
- New `assets/js/sales-report.js` and `tests/report.test.js` (66 unit tests in total). A test checks that the day and month totals equal the Overview.

Fixed:
- Overview counted store sales even after they were refunded. Refunded sales are now left out on both pages.

Simulated / planned: card and wallet payments are still confirmed by hand (no provider connection). Cash counts are stored in this browser only.

## v6.7 — Point of Sale sells everything; bills without a customer name

Implemented:
- **Point of Sale is now the one place to sell anything.** The design logic:
  - **Store items** (chargers, cases…) go in the **cart**: many items, one payment, one receipt.
  - **Services** each open their **own short form and receipt**, because each needs its own details:
    - Sell a phone (by IMEI)
    - Recharge a line, Send $ credit, Sell a SIM / line
    - Subscription, Pay a bill
    - Send money, Pay out money
    - Exchange currency
    - New repair, Hand over a repair
  - The service tiles show live hints: phones in stock, bills pending, repairs ready.
- **Quick sell (one tap):**
  - Your subscription plans open "Sell · plan" with the plan already chosen.
  - Alfa / touch recharge for 1, 3 or 12 months, with prices from the card price list. They open Line recharge with the network and months already picked; you only type the number.
- **One search box** for items, services, subscription plans and IMEIs. Type the last 4+ digits of an IMEI and press Enter to open Sell phone with that unit. Enter on any other search opens the first match.
- **Today strip:** today's sales count, income, profit (hidden in privacy mode), queued offline sales, and a link to Sales history.
- **Phones:** a cart bar above the bottom menu shows items and total. Tap it to jump to the cart. It hides while the cart is on screen.
- **Bill payments no longer ask for a customer name.** A bill is identified by company and account number.
  - Picking the bill type fills in the usual company (EDL, IDM, Ogero, Alfa postpaid…). You can change it.
  - Typing a known account fills in company, type, currency and fee, and shows "Known account · paid here N times · last $X".
  - The phone field is optional, for telling the customer when the bill is paid.
  - The list shows "Accounts served" instead of "Customers served". The receipt shows a customer line only for old bills that have a name.
- 58 unit tests (new: bill without a name, usual company per type).

Simulated / planned: unchanged. Provider transfers, bills and recharges are still recorded here and must be confirmed with the provider's own reference. Nothing is reported as paid without one.

## v6.6 — Store name & logo, phone layout and bug fixes

Implemented:
- **Settings → Store profile:** store name, logo upload, store phone and address, with a live preview of the menu and a receipt. Name, phone and address are saved with **Save store profile**. The logo saves as soon as it is picked and can be changed or removed.
- **Logo upload:** PNG, JPG, WEBP, GIF or SVG up to 5 MB. The browser resizes it to at most 256 px and saves it as PNG, so it works offline and stays on this device. If browser storage is full, an error message is shown instead of a false "saved".
- **Where the name and logo appear:**
  - the sidebar
  - a new logo button in the phone top bar (tap to go home)
  - the browser tab icon
  - page headings
  - receipts and slips (phone sale, repair ticket, transfer slip, exchange, bill payment, payment receipt, profit report)
  - box stickers (logo in greyscale)
  - printed descriptions, the rate board and copied rates
  - the website preview
- New `assets/js/brand.js` and `tests/brand.test.js` (57 unit tests in total).

Fixed:
- **Phone screens:**
  - Sell phone and Line recharge forms were wider than the screen. Form grids can now shrink and payment buttons wrap.
  - The top-bar page name was cut off. On phones, the dark-mode button now lives in Settings only.
  - On Overview, the small chart covered the "Income today" amount.
  - Bill filter buttons ran off the screen.
  - Customer list: the phone number moved under the name so the "Bought" icons have room.
  - Wide tables show a soft edge where they scroll sideways.
- **Tablets (768 px):** the top bar no longer overflows. Two-column page layouts and the exchange board buttons now fit.
- **Desktop (1280 px):** the Overview right-hand column no longer sticks out by a few pixels.
- **Arabic:**
  - Phone numbers showed reversed ("456 123 03"). They now read left to right in lists, receipts and phone inputs.
  - English subscription names in Quick sell cut off on the wrong side.
- The store name typed with a tab or double spaces is cleaned correctly.

Checked: every page and 11 main forms at 360, 390, 414 and 768 px, plus every page at 1280 px, in English and Arabic. No overflow and no script errors.

## v6.5 — Box sticker with IMEI barcode

Implemented:
- **Save & print sticker** button in the Add phone form. It saves the phone and opens the sticker printer in one step.
- **Box sticker** button in the phone drawer, and a tag button on each phone row, so you can reprint at any time.
- Sticker sizes **50×30, 58×40, 40×30 and 60×40 mm** for the common label rolls. The print page is set to the exact label size (`@page`, no margins).
- Choose what the sticker shows: price, IMEI barcode, condition, battery health and store name. Print 1–20 copies. Your choices are remembered.
- A preview shows the sticker at real size. Only the sticker prints, from a hidden frame, not the app page.
- New `assets/js/barcode.js` draws **Code 128** barcodes as SVG with no library, so it works offline. Digits are packed in pairs to keep a 15-digit IMEI short enough for a 40 mm label. In testing, a decoder read the printed barcode back as the correct IMEI.
- Sticker labels are translated in Arabic.
- `tests/barcode.test.js`: checksum, digit packing, mixed text and SVG output. 52 unit tests in total.

Depends on the device:
- The final size and darkness depend on the browser print dialog and the label printer driver. Choose the label size in the dialog, set margins to none and scale to 100%.

## v6.4 — Customer profile shows everything they bought

### Added
- **Everything bought** on the customer profile is one list, newest first, of:
  - phones and store/POS sales
  - subscriptions and line recharges / $ credit / SIM sales
  - repairs, bill payments, money transfers and exchanges
- Each line has an icon, date, details, payment method and reference. Tap a line to open that record.
- Filter chips by type, with counts.
- Profile figures:
  - **Total spent**: what the customer paid you for goods and services (phones, store items, subscriptions, recharges and delivered repairs)
  - purchases, visits, last visit
  - bills, transfers and exchange are listed but not counted as spend
- The customers list shows, per customer, what they bought by type, the total spent across everything, and the last visit.
- `customerHistory`, `legacyDay` in `inventory-domain.js` with a unit test (49 total).
- New POS sales keep an exact date (`at`).

### Matching rules
- A record belongs to a customer when it is linked to them.
- Otherwise, it belongs to them when its phone number matches theirs (7+ digits) or its full name matches exactly. "Walk-in" never matches.
- A recharge to the customer's own number counts even when it was sold as walk-in.

## v6.3 — Whish Money / OMT payments, subscription Quick sell

### Added
- **Payment methods: Cash USD, Cash LBP, Card, Whish Money, OMT.**
  - Where: line recharge / $ credit / SIM sale, subscriptions, phone sales and the POS checkout.
  - Whish Money and OMT show an optional transfer-reference field and are **never added to the cash drawer**.
  - On phone and POS sales they are recorded as *pending verification*, like card and bank transfer.
- **Subscriptions → Quick sell**, a mini dashboard of saved subscription tiles (name, months or tokens, cost, price, colour):
  - tap a tile and the form opens with everything filled in, so only the customer info is left
  - add with **+ Add subscription**
  - use **Edit tiles** to edit, delete and reorder
  - tiles show the price, the profit and how many were sold this month
  - the New subscription form has *Also save as a quick-sell plan*
  - tiles are saved and stay after a reload
- `PAYMENT_METHODS`, `WALLETS`, `isCashMethod`, `validatePlan` (services-domain) and `savePlan`, `removePlan`, `movePlan` (services-store); 2 new unit tests (48 total).

## v6.2 — Card price list (Alfa & touch)

### Added
- **Card prices** button on *SIM cards & recharge*, also linked from the recharge form.
- For each network you set **your cost** and **selling price** for:
  - 1 month, 2 months, 3 months, 6 months and 1 year recharge
  - a new SIM / line
  - the $ credit fee (added on top of the credit sent)
- Live profit per card, a "Below cost" warning, and *Copy these prices to touch / Alfa*.
- The recharge form fills cost and price from the list when you pick the network and duration, and each duration card shows its price. You can still change the price for one sale.
- Prices are saved with the services data; a log of the last 50 changes is kept.
- `priceFor`, `validatePriceList`, `defaultPriceList` in `services-domain.js`, with a unit test (46 total).

### Changed
- Duration cards show the price-list price, not "last $…".
- *Send $ credit* fills cost = credit and price = credit + fee.

## v6.1 — Battery health

### Added
- **Battery health %** (1–100, optional) and **charge cycles** (optional) on *Add phone* and *Edit phone*:
  - quick buttons for 100 / 95 / 90 / 85 / 80 %
  - a coloured label: Good ≥ 90 %, Fair 80–89 %, Replace soon < 80 %
  - shown in the phone list, the phone panel and the printed description card
  - included in the CSV export and the edit history
- Validation in `inventory-domain.js` (`batteryState`, `parseBattery`) with a unit test (45 total).

### Fixed
- In Arabic, dropdown choices without a fixed value (for example a phone's *Condition*) were saved in Arabic. Values now stay in English; only the label is translated.
- In Arabic, storage sizes showed as "GB 512", and LTR hints (IMEI) were jumbled.

## v6 — Arabic, easier design, sharp logos

### Added
- **Arabic (العربية), right-to-left:**
  - the whole interface translates: pages, forms, menus, toasts, tooltips and dates
  - switch with the **ع / EN** button or in Settings
  - typed data is never translated
- **Fresh design** (the new default; Classic is still available):
  - coloured section icons
  - grouped big action buttons on the Overview (Sell / Services / Stock & more)
  - bigger touch targets and a Large-text option
  - a phone bottom bar with a *New* sheet
- **Sharp provider logos:**
  - MoneyGram vector mark (Simple Icons, CC0)
  - high-resolution app icons only (≥96 px), otherwise a crisp lettered badge
  - SVG upload kept as a vector; PNG uploads stored at 256 px
- **Tests:**
  - `tests/i18n.test.js` (6 unit tests; 44 total)
  - `tests/browser/arabic.e2e.js` (20 browser checks, `npm run test:arabic`)

### Fixed
- Pixelated transfer logos (they were upscaled 32–64 px favicons).
- Phone layout:
  - the top bar and the two-column pages (POS, Finance, Overview) were wider than the screen
  - the *New* menu could not open on phones
- "125M LBP LBP in drawer" showed the currency twice.

## v5 — Services, stock purchases, overview by feature, customisation

### Added
- **SIM & recharge** (`services-domain.js`, `services-store.js`, `services-ui.js`):
  - Alfa/touch line recharge for 1, 2, 3 or 6 months, 1 year, or custom days, showing the valid-until date
  - "send $ credit" to a number
  - SIM sale
  - manual cost and price
  - renew, cancel (with refund) and ending-soon alerts
- **Subscriptions:**
  - a working *New subscription* form: name, months or tokens, quantity, cost ("what I bought it for") and price ("what I sell it for")
  - automatic end date, renew, cancel and WhatsApp reminder
- **Bill payments:**
  - a working add form: type, company, account (autofilled), USD/LBP, amount, fee and cash collected
  - pending → paid (requires a provider reference) or cancelled
- **Stock purchases:**
  - *Add product* records a supplier purchase with brand, model, colour, category, description, quantity, cost per piece, price and warranty
  - stock is updated automatically
  - *Buy more* restocks with a weighted-average cost
  - product detail panel
  - supplier profile and Purchases tab list product purchases
- **Print phone description** card without customer data or date; it prints only the card.
- **Manual exchange rate:**
  - a per-trade rate on the desk, with a loss warning and "save as new rate"
  - edit saved rates from the Rates tab
- **Provider logos** from company websites, loaded at runtime with an initials fallback; upload your own logo per provider.
- **Overview rebuilt** (`dashboard.js`):
  - earnings by feature (donut chart, per-feature profit, share and trend) with a month selector
  - income today, profit this month, cash, needs attention
  - a 7-day chart, an attention list, an activity feed and module cards
- **Finance & accounts:** live cash drawer, cash movement ledger with CSV export, *Record expense* and net profit.
- **Settings → Make it yours:** store name, owner name, 8 accent colours, density and corners.
- Customers moved to the top of the sidebar; *Add customer* is first in the New menu, with the **C** shortcut.
- Palette actions for recharge, $ credit, subscription, bill and buy stock; badges and notifications for bills, subscriptions and lines.
- 4 new unit tests (38 total).

### Fixed
- *+ New subscription* and *New bill payment* only showed a toast.
- Sales history and Reports *Export*, and the Settings *Save*, were fake toasts; they now export real CSV files or save preferences.
- The Overview showed static sample numbers; every figure is now computed from records.
- Toasts covered the Save buttons of open dialogs.
- POS sales had no cost, so product profit was unknown; checkout now logs revenue and cost.


## v4 — Phones by IMEI, customers, suppliers, warranty, repairs

### Added
- **IMEI-tracked phones** (`inventory-domain.js`, `inventory-store.js`, `devices-ui.js`):
  - Add phone: name, purchase date, IMEI 1/2 with Luhn and uniqueness checks, storage, color, condition, supplier or a new person, cost, price, and a typed supplier-warranty date with quick buttons. "Save & add another" for batches.
  - Catalog stock for serialized products is derived from the phones in stock.
  - Products page tabs: Catalog, Phones by IMEI (search, status chips) and Warranty.
  - Phone detail panel: IMEIs, purchase, sale, both warranties, claims, repairs and history.
- **Sell phone** by IMEI with customer name and phone (matched or created), price and profit, a typed customer-warranty date and payment method. It writes to Sales history, Payments and the cash drawer (cash sales). POS taps on serialized products open this dialog.
- **Customer profiles:** directory (search by name, phone or IMEI) and a profile panel with phones bought, warranty status, repairs, totals, call and WhatsApp.
- **Supplier profiles** (*Suppliers & purchases*, replacing the static page):
  - suppliers, purchases and a defects & exchanges tab
  - phones under supplier warranty
  - defect claims resolved as exchange (new IMEI; the replacement stays sold to the same customer), refund (optional cash in), repaired or rejected
- **Repairs** (`repairs-ui.js`):
  - new page with KPIs, filters and a received → repairing → ready → handed-over workflow
  - IMEI autofill and warranty detection
  - cost vs charge with profit
  - expected and actual handover dates, overdue alerts, ticket printing and WhatsApp notice
- General products take an optional warranty (months or a typed end date).
- Shell:
  - New-menu, palette and overview actions: Add phone, Sell phone, New repair (**R**), Add customer
  - palette search by IMEI, customer, supplier and repair
  - badges and notifications for repairs, claims and expiring warranties
  - backup and reset include inventory data
- 9 new unit tests (34 total).

### Fixed
- Status badges using `.badge.dot` were shrunk by the legacy `.dot` legend style.
- `a.btn` links no longer show an underline.


## v3 — Money Transfers, Currency Exchange, UI/UX overhaul

### Added
- **Money transfers module.** It has five tabs: Overview, Transactions, Countries, Providers and Monthly profits.
  - Providers: Al Ansari (international, send only), Fouad (Syria, send only), MoneyGram (worldwide, send & receive) and BOB (Lebanon, send & receive). Coverage rules are enforced in the domain layer and the UI.
  - Status tracking: pending → submitted → completed, plus on hold, failed (with retry), cancelled and refunded. Completing requires a provider confirmation reference. Exception states require a reason.
  - Every status change goes into an append-only history, shown in the detail panel as a stepper and timeline.
  - New-transfer form with:
    - provider cards and country filtering
    - automatic fee and commission from each provider's schedule, with manual override
    - a live summary with the cash-drawer impact
    - sender autofill from earlier transfers
    - an idempotency key, so a double-click cannot save twice
  - Country management: add from a catalog or by hand, edit, activate or deactivate, per-country provider switches, delete guard, and usage statistics.
  - Provider settings: fixed fee per currency, % fee, store share and receive commission, with an example calculation. Defaults are illustrative.
  - Monthly profits:
    - KPIs with month-over-month change
    - a 6-month stacked chart (transfers vs FX)
    - breakdowns by provider and by FX pair
    - take rate, CSV export and a printable report
  - Printable receipts, repeat transfer and CSV export.
- **Currency exchange module.** It has four tabs: Desk, Rates, History and Cash drawer.
  - Six directional pairs: USD→LBP, AUD→USD, EUR→USD, LBP→USD, SAR→USD and USDT→USD. Each has a customer rate and a reference rate.
  - The desk supports "gives" and "wants" modes, quick amounts, a swap button, spread profit, a drawer check and an ID prompt for large exchanges.
  - Rate editor with a margin helper, a negative-spread warning and a change log. Full-screen rate board and "Copy for WhatsApp".
  - Exchange history with filters, reversal (with a reason) and CSV export.
  - Multi-currency cash drawer with a movement ledger and cash count / adjustment.
- **App shell:**
  - command palette (Ctrl/⌘ K) with relevance ranking and data search
  - keyboard shortcuts, deep-linkable hash routes and a notifications menu
  - "New" quick menu and a collapsible sidebar with live badges
  - dark mode and privacy mode (blurs profits on customer-facing screens)
- **Design system v3:**
  - SVG icon set, light and dark tokens, responsive layout with mobile bottom sheets
  - accessible focus rings, reduced-motion support and print styles
- Overview: quick actions plus live KPIs for financial services. Settings: appearance, providers, backup export, removing sample data, reset, and an activity log.
- `npm test`: 25 unit tests for money math, FX and the transfer domain, using Node's built-in runner with no dependencies.
- `docs/MONEY-TRANSFER-AND-FX.md` and new classes in the domain UML.

### Changed
- `index.html` was split into `assets/css` and `assets/js`. The v2 screens were kept verbatim in `legacy-core.js`, with small, documented bridges.
- New code stores money as integer minor units and computes FX with `BigInt`. POS cash now posts to the integer cash ledger.
- User-entered text in the new modules is HTML-escaped. CSV export neutralises spreadsheet formulas.

### Removed
- The v2 placeholder transfer modal and the USD/LBP-only exchange calculator. Both are replaced by the new modules.

### Known limitations
- The legacy POS still uses floating-point dollars internally.
- Everything stays in `localStorage`. There is no backend, authentication or provider API.
