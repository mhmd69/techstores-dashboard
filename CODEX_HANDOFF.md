# Codex continuation brief

You are continuing an existing TechStore Business OS project. Do not start by generating a new generic dashboard. First inspect the current prototype and architecture, then propose an incremental production implementation plan.

## Current baseline

- `index.html` is a single-file HTML/CSS/JavaScript dashboard prototype.
- It contains sample data and browser-side interactions for overview, POS, sales, payments, products/inventory, purchases/suppliers, SIM/recharge, subscriptions, transfers, bills, FX, online orders, website manager, finance, customers, reports and settings.
- The prototype persists selected demo state using browser `localStorage` and simulates offline/pending synchronization. These are not production-grade persistence or synchronization mechanisms.
- The website manager edits a local preview; it does not publish to a live CMS.
- No production backend, authentication provider, PostgreSQL database, real payment gateway, remittance provider, recharge integration, or live website is included in this baseline.
- The UML files document the intended target architecture and key flows.

## Product decisions already made

- Single branch.
- USD and LBP currencies.
- Offline POS required.
- Custom application framework/architecture.
- Modern customer-facing website.
- Admin dashboard controls the website.
- Financial services: deposits/withdrawals, transfers, mobile top-ups, remittance, bill payments, FX.

## Your first assignment

1. Perform a code and architecture audit of `index.html` and `uml/`.
2. Produce `docs/IMPLEMENTATION-PLAN.md` with: recommended stack (with trade-offs), domain boundaries, database schema proposal, API outline, auth/RBAC model, offline sync protocol, provider integration boundaries, deployment plan, and phased milestones.
3. Identify prototype bugs, fake/demo interactions, security issues and missing validations. Prioritize payment and money calculations first.
4. Do not claim any external provider is available until its API, contract, sandbox and credentials are confirmed.
5. After the plan, implement the foundation in small steps, starting with project scaffolding, configuration, database migrations and automated tests. Keep the current prototype runnable until a replacement screen is ready.

## Required design decisions to validate before coding

- Decimal/money representation and rounding per currency.
- Whether LBP is stored in whole pounds or a smaller unit (normally no fractional unit is needed); exchange-rate precision and rate snapshots.
- Cash drawer/accounting model and opening/closing reconciliation.
- Provider-specific state machines and reversal/refund semantics.
- Offline sale conflict policy when stock has changed on the server.
- Whether card/bank processing is direct integration or manual confirmation for the initial release.

## Expected output

Start by returning a concise audit and implementation plan. Clearly label each item as **already present**, **simulated**, **planned**, or **unknown / needs confirmation**. Do not silently invent requirements, credentials, provider capabilities or production status.
