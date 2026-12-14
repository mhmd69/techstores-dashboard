# v6 — Arabic, easier design, sharp transfer logos

Status labels follow AGENTS.md: **Implemented** (works in this prototype), **Simulated** (works locally but is not a real external integration), **Planned** (not built yet).

## 1. Arabic language (العربية) — Implemented

| What | How it works |
|---|---|
| Switch language | The **ع / EN** button in the top bar, or *Settings → Make it yours → Language*. The page reloads in the new direction. |
| Right-to-left layout | `<html dir="rtl" lang="ar">` is set by a tiny script in `<head>` before anything paints, so there is no flash. The sidebar, drawer, menus, toasts, tables, timelines and switches are mirrored by `[dir="rtl"]` rules in `assets/css/app.css`. |
| Translation | `assets/js/i18n-ar.js` holds about 1,600 English → Arabic phrases (Lebanese retail wording: زبون، صرافة، تعبئة خط، كفالة…). `assets/js/i18n.js` translates text, placeholders, tooltips and toasts as they appear, through a `MutationObserver`. Templates such as `'{n} months'` keep numbers and amounts unchanged. |
| Typed data is never translated | Names, products, IMEIs, references, notes and amounts are left exactly as entered. Only known interface phrases are translated. A customer called "Customers Test" stays "Customers Test" (covered by a test). |
| Numbers and dates | Digits stay Latin (0–9), as is usual in Lebanese shops and receipts. Dates use Arabic month names through the `ar-LB-u-nu-latn` locale (`LOC()` in `ui.js`). Phone, IMEI and amount inputs stay left-to-right. |
| Country names | Taken from the browser's built-in Arabic region names (`Intl.DisplayNames`), so the transfer coverage list needs no hand-typed list. |
| Font | IBM Plex Sans Arabic, loaded from Google Fonts when online, with system Arabic fonts as fallback when offline. |
| Safety | The translator never sets the same text twice in a loop. It stops after 5 rewrites of one node and logs `i18n: stopped re-translating`. The browser test fails if that message ever appears. |

**Limits:** a phrase missing from the dictionary simply stays in English, which is safe because nothing is guessed. Receipts and exports (CSV) stay in English for accounting. Arabic receipts are **planned**. A production version should move to proper message keys (ICU messages, for example) instead of translating rendered English.

## 2. Easier design ("Fresh" style) — Implemented

- **Fresh** is the new default; **Classic** keeps the v5 look (*Settings → Style*).
- A light sidebar with a coloured icon for each section, so each area is recognisable at a glance.
- **Overview** starts with three groups of big buttons (**Sell**, **Services**, **Stock & more**). The 12 most common jobs are each one tap away.
- Larger touch targets: 44 px inputs and 40 px buttons. A **Large text** option is under *Settings → Text size*.
- **Phone layout:**
  - a bottom bar with Home, Sell, **New**, Customers and Menu
  - **New** opens a bottom sheet with every create action
  - no sideways scrolling on any page, in English and Arabic (a test checks this)

Fixed while doing this (these also affected English):
- On phones the top bar was wider than the screen.
- The two-column pages (Point of Sale, Finance, Overview) overflowed on phones.
- The *New* menu was hidden on phones.
- "125M LBP LBP in drawer" now reads "125M LBP in drawer".

## 3. Money-transfer logos — Implemented

The old logos were pixelated because they were 32–64 px website favicons scaled up. The new order, sharpest first:

1. **Your upload:**
   - SVG files are stored as-is (vector, sharp at any size, max 200 KB)
   - PNG/JPG files are redrawn at 256 px with high-quality smoothing
2. **Built-in vector:** MoneyGram uses its mark from [Simple Icons](https://simpleicons.org/), licensed **CC0** (public domain).
3. **High-resolution app icon** from the company website (`apple-touch-icon.png`), used only if it is **at least 96 px**. A favicon is never used, so it can never look blurry.
4. **Lettered badge** in the provider's colour (AA, FD, BOB), which is always crisp.

No public vector logo was found for Al Ansari Exchange, Fouad or BOB Finance. For the exact official logo, upload it once under *Money transfers → Providers → Logo*. Uploaded logos stay on this device.

Brand logos belong to their owners. Before using them in a public product, get the providers' brand guidelines or permission (**Planned**: written approval alongside the provider contracts).

## Tests

- `npm test`: 44 unit tests, including `tests/i18n.test.js`. It checks translation, that numbers are kept, that typed data is left alone, that provider names stay unchanged, that a second pass never changes text again (no loops), and country names.
- `npm run serve`, then `npm run test:arabic` (needs Playwright). This 20-check browser test:
  - switches language with the real button
  - opens every page in Arabic with no hang and no errors
  - records an exchange and a 1-year recharge in Arabic and checks the saved amounts
  - checks that typed names stay unchanged and that the MoneyGram logo is a vector
  - checks the phone layout and switching back to English
