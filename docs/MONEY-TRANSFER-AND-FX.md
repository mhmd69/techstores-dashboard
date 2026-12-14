# Money Transfer & Currency Exchange modules (prototype v3)

This document describes the Money Transfer and Currency Exchange modules added in prototype v3. Each capability is labelled **implemented (prototype)**, **simulated** or **planned**, following `CODEX_HANDOFF.md`.

> Everything here runs in the browser and stores its data in `localStorage` (`techstore_v3_fin`). No provider API is connected. These records are not an authoritative ledger.

## 1. Money transfers

### Providers

| Provider  | Coverage      | Transfer type  | Coverage rule (code)          |
| --------- | ------------- | -------------- | ----------------------------- |
| Al Ansari | International | Send only      | any active country except LB  |
| Fouad     | Syria         | Send only      | SY only                       |
| MoneyGram | Worldwide     | Send & Receive | all active countries          |
| BOB       | Lebanon       | Send & Receive | LB only                       |

The rules live in `assets/js/transfers-domain.js` (`PROVIDERS`, `unavailableReason`). The UI disables any unavailable provider, type or country and explains why (for example "Fouad is send-only" or "Al Ansari covers international destinations (outside Lebanon)").

| Capability | Status |
|---|---|
| Send / receive records for the 4 providers with coverage enforcement | **Implemented (prototype)** |
| Per-provider fee schedule: fixed fee per currency, % fee, store share %, per-payout receive commission | **Implemented** — default values are illustrative and must be replaced with the contracted rates |
| Auto fee & commission, with manual override | **Implemented** |
| Provider enable/disable switch | **Implemented** |
| Real submission to Al Ansari / Fouad / MoneyGram / BOB | **Not connected.** The operator processes the transfer in the provider's own system and records the result here |
| Provider confirmation | **Simulated by the operator**: a transfer can only reach *Completed* / *Paid out* once a provider confirmation reference has been entered |

### Status tracking

```
pending ──► submitted ──► completed ──► refunded (send only, needs reason)
   │            │  ▲  │
   │            ▼  │  └──► failed ──► pending (retry)
   │          on_hold        │
   ▼            │            ▼
cancelled ◄─────┴──────── cancelled
```

* Labels change with the transfer type: for *receive*, `submitted` shows as **Verified** and `completed` as **Paid out**.
* On hold, failed, cancelled and refunded each require a reason. Completing requires a provider reference.
* Every change is appended to the transfer's `history` (an append-only event list). The detail panel shows it as a timeline with a progress stepper.
* Cash effects (`cashEffects`):
  * send: collect amount + fee when created; return it on cancel or refund
  * receive: pay out the amount on completion; payout is blocked if the drawer is short
* Saves carry an idempotency key, so a double-click cannot create the transfer twice.

### Countries

**Implemented (prototype):**

* Add, edit, activate/deactivate and delete countries. A country that has transfers cannot be deleted, only deactivated.
* Quick-add from a catalog of 39 common destinations, or enter any ISO-2 country by hand.
* Each country has a dial code, payout currency, notes, and per-country provider switches. A switch can only narrow a provider's coverage rule, never widen it.
* Shows transfer count and USD-equivalent volume for each country. Clicking the count filters the transaction list.

### Monthly profits

**Implemented (prototype):**

* Recognised when a transfer is **completed**, using its completion date. Cancelled, failed and refunded transfers are excluded.
* Commission is converted to USD with the reference rate at creation time and stored on the record (`commissionUsdMinor`, `usdRateSnapshot`). Later rate changes never alter historical profit.
* The report covers transfer commissions plus FX spread profit:
  * KPIs with month-over-month change
  * a 6-month stacked trend
  * a breakdown by provider and by currency pair
  * average commission and take rate
  * CSV export and a printable report

## 2. Currency exchange

| Pair | Quote convention | Mode |
|---|---|---|
| USD → LBP | LBP per 1 USD | multiply |
| AUD → USD | USD per 1 AUD | multiply |
| EUR → USD | USD per 1 EUR | multiply |
| LBP → USD | LBP per 1 USD | divide |
| SAR → USD | SAR per 1 USD | divide |
| USDT → USD | USD per 1 USDT | multiply |

Each direction has a **customer rate**, the rate applied at the counter, and a **reference rate**, the fair or cost rate. Spread profit is the payout at the reference rate minus the payout at the customer rate. Rates are sample values, not market quotes.

**Implemented (prototype):**

* **Exchange desk:**
  * "Customer gives" and "Customer wants" modes
  * quick amounts and a swap button for USD↔LBP
  * live spread profit and a cash-availability check
  * an ID prompt for exchanges of $10,000 equivalent or more
  * confirmation step, receipt, and Enter-to-record
* **Rates:**
  * edit customer and reference rates and enable/disable each pair
  * margin helper (for example, apply 1% → computes the customer rate from the reference)
  * warning on negative spread
  * every change is logged with old and new values
* **Rate board:** a full-screen display for a customer-facing screen, plus "Copy for WhatsApp".
* **History:**
  * filter by pair, status, date or customer, and export to CSV
  * reversing an exchange requires a reason, returns both currencies and removes the profit
* **Cash drawer:**
  * balances for USD, LBP, AUD, EUR, SAR and the USDT wallet
  * a movement ledger with the balance after each entry
  * cash count / adjustment with a reason
  * POS cash sales also post to this ledger

## 3. Money arithmetic

* Amounts are integers in each currency's minor unit (USD/AUD/EUR/SAR/USDT cents, whole LBP). Rates are integers scaled by 10⁶. Multiplication and division use `BigInt` (`assets/js/money.js`).
* Rounding is explicit:
  * customer payouts round **down** to the minor unit
  * "customer wants" inputs round **up**, so the payout reaches the target
  * USD valuation rounds half-up
* USDT is tracked to 2 decimals in this prototype. Production may need 6.
* Remaining debt: the legacy POS still computes in floating-point dollars. It is bridged into the integer ledger by `Fin.postLegacyCash`. Migrating the POS to minor units is a follow-up.

## 4. Tests

```bash
npm test
```

The tests cover:

* parsing, formatting and rounding
* `BigInt` conversion beyond float-safe ranges
* all six FX pairs, target quotes, spread and USD valuation
* provider coverage and per-country overrides
* fee quotes and validation
* the full send and receive lifecycles, including the provider-reference requirement, invalid transitions, required notes, cash effects, retry and refund
* monthly profit grouping

## 5. Planned (production)

* Server-side `MoneyTransfer`, `TransferStatusEvent`, `FxTrade`, `FxRateChange`, `Country` and `ProviderFeeSchedule` tables. See `uml/02-domain-class-diagram.puml`.
* Provider adapters, sandbox-first, for each provider whose API and contract are confirmed. Until then: manual mode.
* Balanced journal entries for commissions, FX spread and cash movements. Daily drawer open/close reconciliation.
* RBAC: operators record; supervisors approve refunds, reversals and rate changes. Audit records are stored server-side.
* KYC/AML thresholds and sanctions screening as required by the providers and the regulator. The $10,000 prompt is only a UI placeholder.
* Effective-dated fee schedules, so fee changes are versioned rather than overwritten.
