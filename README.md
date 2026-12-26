# TechStore Business OS

A single-branch technology retail and financial-services management system. This repository contains the current interactive HTML prototype, UML source diagrams, and a structured handoff for continuing implementation with OpenAI Codex.

> **Project status:** prototype + target architecture documentation. The current `index.html` (with `assets/`) is a browser-only demonstration, not a production application. It uses sample data and browser `localStorage`; online services, real payment rails, a production API, database persistence, authentication, and real website publishing are not connected.

## Product scope

- **Store operations:** POS, sales history, products and inventory, purchases and suppliers, customers, reporting, finance, settings.
- **Financial services:** cash deposits and withdrawals, money transfers (Al Ansari, Fouad, MoneyGram, BOB — provider integration subject to contracts), mobile top-ups/recharge, bill payments, currency exchange (USD, LBP, AUD, EUR, SAR, USDT).
- **Digital products:** SIM cards, subscriptions, service fulfilment and tracking.
- **E-commerce:** customer storefront, online orders, website content management from the admin dashboard.
- **Operating constraints:** one branch; USD and LBP for sales (AUD, EUR, SAR, USDT for exchange only); offline-capable POS; custom application architecture; modern customer website.

## Repository structure

```text
.
├── index.html                       # App shell (loads assets/)
├── package.json                     # `npm test` runs the domain unit tests (Node ≥ 18, no dependencies)
├── assets/
│   ├── css/app.css                  # Design system v3 (light/dark, responsive, print)
│   └── js/
│       ├── money.js                 # Integer minor-unit money + BigInt FX math (tested)
│       ├── fx-domain.js             # 6 FX pairs, quotes, spread profit, USD valuation (tested)
│       ├── transfers-domain.js      # Providers, coverage, fees, status machine, profits (tested)
│       ├── inventory-domain.js      # IMEI/Luhn, warranty, sale & repair rules, claims (tested)
│       ├── store.js                 # Local prototype state, cash ledger, sample data
│       ├── ui.js                    # UI kit: icons, toasts, modal, confirm, drawer, CSV
│       ├── i18n-ar.js               # Arabic dictionary (English phrase → Arabic)
│       ├── i18n.js                  # Arabic/RTL switcher and live translator
│       ├── legacy-core.js           # v2 screens (POS, products, sales, …) extracted verbatim
│       ├── inventory-store.js       # Phones, customers, suppliers, claims, repairs (local state)
│       ├── transfers-ui.js          # Money Transfers module
│       ├── exchange-ui.js           # Currency Exchange module
│       ├── devices-ui.js            # Products: catalog, phones by IMEI, sell, warranty, box stickers
│       ├── barcode.js               # Code 128 barcode → SVG (IMEI box stickers)
│       ├── brand.js                 # Store profile: name, logo, phone, address (receipts, stickers, menu)
│       ├── people-ui.js             # Customer profiles, suppliers, defect claims
│       ├── repairs-ui.js            # Repairs workflow
│       ├── services-domain.js       # SIM, subscriptions, bills, earnings by feature (tested)
│       ├── services-store.js        # SIM / subscriptions / bills state + POS profit log
│       ├── services-ui.js           # SIM & recharge, Subscriptions, Bill payments screens
│       ├── dashboard.js             # Overview: earnings by feature, attention, activity
│       ├── pos-ui.js                # Point of Sale hub: services, quick sell, one search, cart
│       ├── sales-report.js          # Sales check logic: day / week / month totals, payment methods, CSV, drawer count
│       ├── payments-ui.js           # Payments & sales check page
│       ├── legacy-fixes.js          # Real exports, Finance & expenses (replaces toast-only buttons)
│       └── shell.js                 # Routing, navigation, command palette, shortcuts
├── tests/                           # node:test unit tests (+ tests/browser/arabic.e2e.js)
├── AGENTS.md                        # Instructions for Codex and future coding agents
├── CODEX_HANDOFF.md                 # Suggested first task and implementation sequence
├── CHANGELOG.md
├── docs/
│   ├── AI-ASSISTED-WORKFLOW.md      # Existing product/design/engineering decisions
│   ├── MONEY-TRANSFER-AND-FX.md     # Transfers + FX: implemented vs simulated vs planned
│   ├── DEVICES-CUSTOMERS-REPAIRS.md # IMEI phones, profiles, warranty, repairs
│   ├── SERVICES-AND-OVERVIEW.md     # v5: SIM, subscriptions, bills, stock purchases, overview
│   └── ARABIC-DESIGN-LOGOS.md       # v6: Arabic/RTL, Fresh design, sharp provider logos
└── uml/
    ├── 01-component-diagram.puml
    ├── 02-domain-class-diagram.puml # + MoneyTransfer, FxTrade, Device, Supplier, SupplierClaim, Repair …
    ├── 03-pos-payment-sequence.puml
    └── 04-website-order-sequence.puml
```
## Landing page

`landing/` holds the Wallycell storefront: a static site for Cloudflare Pages that reads the public API (`/api/public/*`) and places orders. How to run, test and deploy it: [landing/README.md](landing/README.md).

## Run the prototype

Open `index.html` directly in a modern browser, or serve the folder locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

The prototype has no external dependencies and works offline (no CDN fonts or scripts). Its sample records are fictional. Clearing browser storage — or **Settings → Workspace data → Reset demo data** — resets locally persisted demo state.

Run the unit tests (Node 18+):

```bash
npm test
```

### Using the prototype

- **Ctrl/⌘ K** or **/** opens the command palette (navigate, run actions, search transfers, phones by IMEI, customers, suppliers, repairs, products and countries).
- **T** new money transfer · **X** exchange desk · **R** new repair · **D** dark mode · **P** privacy mode (blurs profits for customer-facing screens) · **[** compact sidebar · **?** all shortcuts.
- URLs are deep-linkable, e.g. `#/transfers/profits`, `#/exchange/rates`.

### Money Transfer and Currency Exchange modules (v3)

| Provider  | Coverage      | Transfer type  |
| --------- | ------------- | -------------- |
| Al Ansari | International | Send only      |
| Fouad     | Syria         | Send only      |
| MoneyGram | Worldwide     | Send & Receive |
| BOB       | Lebanon       | Send & Receive |

Includes country management, status tracking with a full history timeline, monthly profit reporting, and FX for USD→LBP, AUD→USD, EUR→USD, LBP→USD, SAR→USD and USDT→USD with rate management, a rate board and a multi-currency cash drawer. **No provider is connected** — see [`docs/MONEY-TRANSFER-AND-FX.md`](docs/MONEY-TRANSFER-AND-FX.md) for what is implemented, simulated and planned.

### Phones by IMEI, customers, suppliers, warranty and repairs (v4)

- **Add phone**: name, purchase date, IMEI 1 + IMEI 2 (validated, unique), storage, color, condition, supplier (or a new person), cost, price and a typed supplier-warranty date. Catalog stock follows the phones actually in stock.
- **Sell phone** (also from the POS): pick by IMEI, then customer name and phone number, price, and a typed customer-warranty date. The sale appears in Sales history and Payments, and cash sales go into the drawer.
- **Customer profiles**: every phone each person bought (with IMEIs and warranty), their repairs and their total spent.
- **Supplier profiles**: what you bought from them, what is still under their warranty, and **defect → exchange / refund / repair** claims. An exchange records the new IMEI and keeps the customer link.
- **Repairs**: device, issue, who repairs it, cost and charge, date received, expected and actual handover date, status workflow, ticket and WhatsApp notice.

Details and status labels: [`docs/DEVICES-CUSTOMERS-REPAIRS.md`](docs/DEVICES-CUSTOMERS-REPAIRS.md).

### Services, stock purchases, overview and customisation (v5)

- **SIM & recharge:**
  - line recharge for 1, 2, 3 or 6 months, 1 year, or custom days
  - "send $ credit" to a number
  - SIM sales
  - cost and price are always entered by hand
- **Subscriptions:**
  - the *+ New subscription* button works
  - fields: name, months or tokens, quantity, what you bought it for, what you sell it for
  - renew and cancel
- **Bill payments:** the add form works; a bill is paid only with a provider receipt reference.
- **Add product:**
  - the phone choice is removed; Add phone stays a separate button
  - product details include brand, colour, model and warranty
  - the purchase is linked to a supplier (for example "100 earphones") and stock updates automatically
  - restock uses a weighted-average cost
  - the supplier profile shows product purchases
- **Print phone description:** a card with no customer name, phone number or date.
- **Manual exchange rate** for each trade, plus editing the saved rates.
- **Provider logos:** loaded from the company site, or uploaded.
- **Overview** shows what each feature earns.
- **Finance:** expenses and net profit.
- **Settings:** store name, accent colour, density and corners.

Details: [`docs/SERVICES-AND-OVERVIEW.md`](docs/SERVICES-AND-OVERVIEW.md).

### Arabic, easier design and sharp logos (v6)

- **Arabic (العربية):**
  - press **ع** in the top bar; the whole app switches to Arabic, right to left
  - your data (names, products, amounts) is never translated
  - press **EN** to switch back
- **Fresh design:**
  - coloured sections and big grouped buttons on the Overview
  - larger buttons and a Large-text option
  - a bottom bar on phones
  - *Settings → Style → Classic* brings back the old look
- **Logos:**
  - MoneyGram is a sharp vector
  - Al Ansari, Fouad and BOB show a crisp badge, or their high-resolution icon when online
  - you can upload an SVG for the exact logo

Details: [`docs/ARABIC-DESIGN-LOGOS.md`](docs/ARABIC-DESIGN-LOGOS.md).

## Architecture direction

The UML documents describe the intended production architecture, not code that already exists. The target design separates client applications (admin dashboard, POS/PWA, storefront) from backend domains (identity/RBAC, catalog/inventory, sales, payments/cash, financial services, SIM/subscriptions, e-commerce/CMS, accounting, offline sync, audit/notifications). PostgreSQL is the system of record; a queue/cache and object storage may support asynchronous jobs and media.

### Important implementation rules

1. Use integer minor units or fixed-precision decimal arithmetic for money. Never use binary floating-point for authoritative monetary calculations.
2. Store each amount with its currency. Do not silently add USD and LBP values; conversions must use an explicit, auditable exchange-rate snapshot.
3. Every sale, payment, refund, transfer and provider operation needs a stable reference and idempotency key.
4. Do not mark external payments, remittances or recharge operations completed until provider confirmation is verified.
5. Offline POS actions must be queued locally, visibly marked pending, and reconciled on the server with idempotency and conflict handling.
6. Use immutable financial events / balanced journal entries. Correct mistakes with reversals, not destructive edits.
7. Enforce role-based access, audit sensitive actions, validate all server inputs, and never expose provider secrets in browser code.
8. Treat the website CMS preview as a local prototype only until connected to an authenticated backend and real publishing pipeline.

## Next milestones

1. Audit and split the prototype into reusable UI modules; preserve its useful interaction patterns while removing demo-only assumptions.
2. Finalize domain model, PostgreSQL schema, migrations, API contracts and role/permission matrix.
3. Implement authentication, audit logging, product/catalog and inventory services.
4. Implement POS sales, mixed-currency tender, cash drawers, receipts, refunds and accounting posting.
5. Implement offline queue + server sync, including duplicate/retry/conflict tests.
6. Implement financial-service provider adapters with sandbox-first testing and explicit pending/confirmed/failed states.
7. Implement storefront, online orders, stock reservation and dashboard-controlled CMS publishing.
8. Add automated tests, observability, backup/restore, deployment and security review.

## UML

The PlantUML source files are under [`uml/`](uml/). Render them with PlantUML or a compatible IDE extension.
