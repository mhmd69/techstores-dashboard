# Codex instructions for TechStore

## Start here

1. Read `README.md`, `CODEX_HANDOFF.md`, and `docs/AI-ASSISTED-WORKFLOW.md`.
2. Inspect `index.html` before changing behavior. It is the current reference prototype and must not be mistaken for a production backend.
3. Read all four PlantUML diagrams in `uml/` before designing the domain model or changing payment, inventory, offline-sync, or e-commerce flows.

## Non-negotiable domain constraints

- One branch only for the current release.
- Supported currencies: USD and LBP. Keep currencies explicit on every monetary value.
- Offline-capable POS is a core requirement, not a later enhancement.
- Financial services include cash deposits/withdrawals, money transfers, mobile top-ups, remittance (e.g. Western Union / MoneyGram where authorized), bill payments, and FX.
- The admin dashboard must manage the public website/catalog/content; the storefront and admin must use the same backend source of truth.
- Use provider adapters. Do not fake a successful provider transaction or assume credentials/contracts exist.

## Engineering standards

- Before implementation, state the proposed files, data model/API changes, and test plan.
- Prefer small, reviewable changes. Do not replace the prototype wholesale without explaining the migration plan.
- Validate inputs on the server. Apply authentication and role/permission checks to every privileged operation.
- Use database transactions for sale/payment/inventory/accounting consistency.
- Use idempotency keys for all retryable financial and sync operations.
- Do not use JavaScript `Number` / floating-point as the source of truth for money. Use integer minor units or a decimal library with currency-aware rounding.
- Never treat a browser-only `localStorage` record as authoritative financial data.
- Offline transactions must remain visibly pending until server acceptance. Handle duplicate sync, stock conflicts, retries and device clock drift.
- Do not store secrets in source control or expose them to the frontend. Add `.env.example` with placeholder names only when environment configuration is introduced.
- Add tests for successful, failed, duplicated, reversed, offline and currency-conversion paths.
- Update README and UML whenever architecture or behavior materially changes.

## Definition of done

- Relevant automated tests pass.
- No secrets or real personal/financial data are committed.
- Money and currency behavior is explicit and covered by tests.
- Authorization and audit behavior are covered for sensitive actions.
- Offline retry/idempotency behavior is covered by tests.
- Documentation describes what is implemented versus planned.
