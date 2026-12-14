# QA report — v6.8.1 (Playwright MCP)

Tested on 14 Dec 2026 with the **Playwright MCP server** (`@playwright/mcp` 0.0.87, headless Chromium), using the
scripts in `tests/mcp/`. Each check was done through MCP tools (navigate, snapshot, click, type, fill form,
select, file upload, evaluate, console messages, screenshot).

## Coverage

| Check | Scope | Result |
|---|---|---|
| Page audit | 33 pages and tabs × 4 versions (English desktop 1366 px, phone 390 px, tablet 768 px, Arabic dark phone) = 132 page loads | **No JS errors, no broken text, nothing wider than the screen** |
| Click every control | 768 buttons, tabs and clickable rows found; 731 clicked (the rest were disabled on purpose) | **No JS errors** |
| Empty-form submit | Every form opened by those clicks was submitted empty | All show clear field errors, or are pre-filled forms that save correctly |
| Business flows | 13 end-to-end flows (below) | **13 / 13 pass** |
| Top bar | Search palette, New menu, notifications, dark mode, on desktop and phone | All open / work |
| Unit tests | `npm test` | 66 / 66 pass |

Flows: POS cash sale with change · offline cash sale queued and card refused offline · IMEI search + Enter → phone sold ·
quick touch recharge · subscription quick sell · bill without customer name → paid → fee in Payments · money transfer
send → completed with provider reference → commission in Payments · exchange 100 USD → LBP with drawer movement ·
repair received → repairing → ready → handed over → in Payments · add customer · Payments day/week/month, print,
drawer count · store name in Settings · Arabic, dark mode and privacy.

## Fixed in this round

1. **Exchange history:** 30 print-receipt icon buttons had no label for screen readers. They now say "Print receipt FX-…".
2. **Rate board → Full screen** did nothing on browsers without full screen support (iPhone Safari, some kiosk
   browsers). The board now fills the window instead, with a ✕ button; Esc also closes it.
3. **Arabic:** the Point of Sale line "Saved rate: … Pay in USD, LBP or both at checkout." was still in English.

## Checked and working as designed

- Disabled buttons the crawler could not click: *Next* on the current day/week/month, *Record exchange* before an
  amount is typed, out-of-stock items, *Delete* on countries already used by transfers (tooltip says "deactivate instead").
- Forms that open pre-filled (edit product, renew line, hand over repair, quick-sell plan, card prices) save directly.
- Quick-sell subscriptions can be saved without a customer name (walk-in sale).
- On phones, *New* is in the bottom bar and dark mode is in Settings.
- Customer, product and supplier names stay in English in Arabic mode (they are your data, not interface text).

## Not covered / open

- **There is no "Restore backup".** Settings exports a JSON backup but nothing imports it back. Planned, not built.
- Real printing, real downloads to disk and real provider connections cannot be checked headless (print dialogs and
  provider APIs are simulated in this prototype).
- Visual review was done on screenshots of the main pages; colour contrast was not measured with a tool.
