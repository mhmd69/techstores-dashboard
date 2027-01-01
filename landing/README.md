# Wallycell landing page

A static site (plain HTML, CSS and JavaScript, no build step) for Cloudflare Pages. It calls the public API straight from the visitor's browser.

- Landing page: `https://wallycell.evolve-tech.org`
- API: `https://pos-wallycell.evolve-tech.org`, and only `/api/public/*` is used
- API docs: [docs/LANDING-PAGE-GUIDE.md](docs/LANDING-PAGE-GUIDE.md), [docs/API-CONTRACT.md](docs/API-CONTRACT.md), [docs/openapi.public.json](docs/openapi.public.json)

## Look at it without running anything

Open [`preview/wallycell-preview.html`](preview/wallycell-preview.html) in a browser by double-clicking it. It is the whole page in one file, with the mock API and sample data built in.

- **No network:** it makes no network requests, and nothing in it reaches the shop.
- **Routes:** they live after the `#` (`#/products`, `#/cart`), because a file has no server behind it.
- **Banner:** a yellow bar on top marks it as a preview.
- **Sample data:** it restarts each time the page is reloaded.

Rebuild it after changing the page:

```bash
npm run preview
```

It is not deployed: Cloudflare only publishes `landing/public`.

## Run it locally

You need Node 20 or newer. There is nothing to install.

```bash
cd landing
```

```bash
npm run dev
```

Open http://localhost:5173. This one server serves the site and a mock API.

The mock follows the contract and uses the examples from the guide. It covers:
- ETag and `304`
- `Idempotency-Key` with replays
- `409`, `422` and `429` with `Retry-After`
- a rate limit per IP

Other ways to run it:

| Command | What it does |
|---|---|
| `npm run dev:empty` | Shows the store before anything is published (`version: 0`, no profile, no products). |
| `PORT=5180 npm run dev` | Uses another port. |
| `MOCK_DELAY=600 npm run dev` | Makes every API call slow, to see the loading states. |

Phone numbers that trigger special answers in the mock's order form:

| Phone | Mock answer |
|---|---|
| `70 000 429` | `429 rate_limited` with `Retry-After: 5`. The page counts down, then lets you send again. |
| `70 000 500` | The first try fails with `500`. The page retries by itself with the same key and gets the order. |
| any number, 4th open order | `429 too_many_open_orders` |
| `12345678901` | Passes the browser check, then the server answers `422 invalid_phone`. |

### Against the real API

Once the server is up, open http://localhost:5173/?api=live once. The page then calls `https://pos-wallycell.evolve-tech.org` for that browser tab. `?api=mock` switches back.

This needs `http://localhost:5173` in the server's `LANDING_ORIGINS`.

On any host other than `localhost` the page always uses the real API (see `public/js/config.js`).

## Tests

```bash
npm test
```

Unit tests cover:
- money formatting with integers only
- the cart currency lock and its limits
- the order body
- `Idempotency-Key` reuse and renewal, and retries
- the ETag/304 cache
- content language fallback
- link safety
- that every English string has an Arabic one

```bash
npm run test:e2e
```

This drives Chromium through the whole site against the mock, in English on desktop and in Arabic on a phone. It covers:
- search, categories and "Load more"
- the mixed-currency block
- the honeypot
- a double click sending one order
- a retry after `500` using the same key
- the `429` countdown
- `409` removing the item from the cart
- `422 invalid_phone`
- RTL layout with no sideways scroll
- an empty store and an unreachable API
- no console errors and no CSP violations

```bash
npm run test:preview
```

This opens the one-file preview from disk and walks the main flow. It checks that there are no errors and no network requests.

`node tests/e2e.js <folder>` also saves screenshots. It needs Playwright with Chromium available to `require('playwright')`.

## Deploy to Cloudflare Pages

1. In Cloudflare, go to Workers & Pages, then Create, then Pages, and connect this GitHub repository.
2. Choose these build settings:
   - Production branch: the branch you deploy from.
   - Framework preset: None.
   - Build command: leave empty.
   - Build output directory: `landing/public`.
   - Root directory: leave empty (the repository root).
3. Deploy. Then add the custom domain `wallycell.evolve-tech.org` under the project's Custom domains.
4. Ask the API team to put `https://wallycell.evolve-tech.org` in `LANDING_ORIGINS`: exact origin, no trailing slash. Preview URLs such as `https://<hash>.<project>.pages.dev` only work if they are added too.

How the deployed site behaves:
- **No server code:** no Worker, no Functions, no proxy. Rate limits are per visitor IP, so the browser has to call the API directly.
- **Clean URLs:** routes are real paths (`/products`, `/cart`, …). There is no `404.html`, so Cloudflare Pages treats the site as a single-page app and serves `index.html` for unknown paths. The page then shows its own "Page not found".
- **Headers:** [`public/_headers`](public/_headers) sets a Content Security Policy that only allows connections to the API host and blocks inline scripts. It also sets short caching for JS and CSS. If the API host changes, update `connect-src` there and `PROD_API` in `public/js/config.js`.

## Pages

| Path | Page | API calls |
|---|---|---|
| `/` | Home, built to sell: hero with phone drawings and a glass card cycling through products in stock (with Add to cart), category tiles, panels for the biggest categories, "In the shop" grid, published `home` blocks, WhatsApp banner, store contact details | `store`, `content`, `products?limit=50` |
| `/products?q=&category=` | List with search (350 ms debounce), category chips and "Load more" (`nextCursor`) | `products` |
| `/products/:id` | Product detail: large drawing, buy box with Add to cart and Buy now, sticky buy bar on phones, the product's description, "More in this category" shelf | `products/{id}`, `products?category=` |
| `/cart` | Cart, which re-checks price and stock of each line | `products/{id}` per line |
| `/checkout` | Order form with the hidden honeypot field `website` | `POST orders` |
| `/order/confirmed` | Reference and total as returned by the server | none |
| `/p/:page` | Any other `page` that appears in `/content`, for example `about` or `repairs` | `content` |

There is no categories endpoint, so the products page walks the whole catalog in the background (50 products per request, once per visit) and shows a chip for every category it finds. Wide screens show all chips at once; on phones they are one row to swipe.

A product shows its name in the page language (`nameAr`, or `name` if that is `null`) and its own price and currency. Availability is only "In stock" or "Out of stock", because the API sends no stock numbers.

**Descriptions** come from the product's `description`, which the store edits in the dashboard (an edit can take about a minute to show):
- **Product page:** under the name and above the price: summary, points, specifications, then "In the box". Empty parts are left out with their heading, and a product with no description shows nothing extra.
- **Cards:** the summary only, cut to 2 lines.
- **Language:** the page language, or the other one if that is `null` or empty. The block then carries the `lang` and `dir` of its text, and its headings follow that language.
- **Plain text:** values are never treated as HTML.

## Design

Clean, sales-first layout in the style of big electronics shops, with a frosted glass look and **light and dark modes**:

- **Theme:** a sun/moon button in the header. The visitor's choice is kept in `localStorage` (`wallycell.theme`); before they choose, the page follows the system setting.
- **Glass:** panels, cards, header, drawer and buttons use translucent backgrounds with `backdrop-filter` blur over a soft still colour wash. Nothing is 3D.
- **Home:** a bar of shop facts and the store phone above the header, a header search box, a hero with two realistic phone drawings and a glass card that cycles through products in stock (with Add to cart), "Shop by category" tiles, big panels for the largest categories, the "In the shop" grid, published `home` blocks, a WhatsApp banner and a row of shop facts.
- **Header:** the shop-facts bar and the header stay at the top of the screen while scrolling.
- **Header:** at the top of the page the shop-facts bar and header are attached. Once the visitor scrolls, the header detaches into a floating, rounded glass bar with a gap around it (`floatingHeader` in `fx.js`), and attaches again back at the top. Its box keeps the same height, so the page never jumps. No animation under reduced motion.
- **Arabic font:** Alexandria, a modern geometric Arabic typeface (SIL Open Font License, licence in `public/fonts/`). Only the Arabic letters (31 KB, variable weight) are served, from this site, so the CSP stays `font-src 'self'`. Latin letters and digits keep the main font. English-only visitors never download it.
- **Generic photos (placeholders):** [`public/img/`](public/img) holds 11 studio photos made with AI (Figma image generation): two phones for the hero, and one per kind of item (phone, tablet, watch, earbuds, charger, cable, case, prepaid card, storage, accessories). They are **not photos of the shop's stock**: they only illustrate a *kind* of item on the home page (hero, category tiles, category panels) and have empty alt text. Product cards and product pages never use them, so a visitor is never shown a picture of the wrong product. WebP, 4–18 KB each, served from the site itself (CSP unchanged). If one fails to load, the drawing takes its place. Swap them for real shop photos with the same file names.
- **Real photos:** publish a `home` block `hero.image` (type `image`, with an optional `hero.image.alt` text block) and the hero shows that photo in place of the generic phone photo.
- **Product photos:** each product's `images` list (up to 6 paths, main photo first) comes from the API. Cards, the mini cart, the cart and the hero card show the main photo (`images[0]` with the API address put in front, alt text = product name). The product page shows the main photo and a thumbnail for each photo when there is more than one. Photos sit on a white tile and are never cropped (`object-fit: contain`). The cart keeps only the main photo path.
- **Placeholder:** when `images` is empty, or a photo fails to load, the product's drawing shows instead, labelled "No photo yet" for screen readers. [`public/js/art.js`](public/js/art.js) draws a realistic SVG for each kind of product (phone, tablet, watch, earbuds, charger, cable, case, prepaid card, storage, box), coloured from the product id.
- **Buying:** every card has Add to cart, which flies the picture to the cart and opens the mini cart drawer. The product page has Add to cart, Buy now and a sticky buy bar on phones.
- **Motion** is light and flat (fade-in, fly to cart, drawer slide) and is off under reduced motion. [`public/js/fx.js`](public/js/fx.js) holds it.
- Everything shown still comes from the API. The shop facts are the ordering rules, not offers. Category counts are shown only when the whole catalog came back in one page.

## How the page uses content

- **Block identity:** a block is `page` + `key` + `locale`. Keys are grouped into sections by the part before the first dot (`why.title` and `why.points` make the section `why`).
- **Text:** a `text` block whose key ends in `.title` becomes a heading. Other text blocks become paragraphs, with line breaks kept.
- **Lists:** `list` blocks become bullet lists.
- **Images:** `image` blocks become pictures. An optional text block `<key>.alt` gives the alt text, and paths like `/uploads/...` get the API host in front.
- **Links:** `link` blocks become buttons. An optional text block `<key>.label` gives the button text. Only relative paths, `http(s)`, `mailto:` and `tel:` are accepted.
- **`home` page:**
  - `hero.title` is the main heading and the other `hero.*` blocks go under it.
  - Other sections follow in the order the API sends them.
  - With no hero block, the page shows the store name instead.
- **`footer` page:** rendered in the footer.
- **Layout names:** `header`, `common`, `global`, `site` and `layout` are reserved and never become pages.
- **Other pages:** every other page name gets `/p/<page>` and a menu link. The link label is the page's `nav.label`, `title`, `page.title` or `hero.title` block.
- **Missing translations:** one rule everywhere. A block missing in Arabic shows the English one, marked `lang="en"`. A block with no English version is hidden on the English page. Nothing is translated by the page.
- **Plain text only:** all API text goes in with `textContent`, never as HTML.

## Money, cart and orders

- **Amounts:** always integer minor units. USD 1250 shows as `$12.50` by splitting the digits, with no float maths. LBP 150000 shows as `150,000 LBP`, or `150,000 ل.ل.` in Arabic. The currency is always shown next to the amount.
- **One currency per cart:** a cart takes the currency of its first item. A product in the other currency can't be added; the page says why and that it needs a separate order.
- **Cart limits:** 1 to 10 of each product and up to 20 lines, as in the contract.
- **Totals:** the cart total is labelled as an estimate. After ordering, the page shows the `total` the server returned.
- **Request body:** only `productId` and `qty` per line, plus `currency`, the customer's details, optional `notes`, and `website` (the honeypot, empty for people).
- **Idempotency-Key:**
  - **New key:** a UUID v4 is made when the customer presses Send, and saved in `sessionStorage` with the exact body.
  - **Same key:** a double click, a page reload or a retry sends the same key with the same body.
  - **Changed order:** if the cart or the form changes, a new key is made.
  - **After success:** after a `201` the key is thrown away.
  - **Automatic retries:** network errors and `5xx` are retried twice (after 1.5 s and 4 s) with the same key. If they still fail, the customer can press Send again, which still uses the same key, so no order is placed twice.
- **Honeypot:** an input named `website`, moved off screen with CSS, `tabindex="-1"`, `autocomplete="off"`, `aria-hidden="true"`. People never see it or fill it.

What the page does for each error:

| Error | What the page does |
|---|---|
| `409 out_of_stock`, `422 unknown_product`, `422 unpriced_product` | Removes that product from the cart and names it. |
| `422 currency_mismatch` | Asks to order dollars and lira separately (the UI normally prevents this). |
| `422 invalid_phone` | Marks the phone field. |
| `400 validation_failed` | Marks the fields named in `details`. |
| `429 rate_limited` | Counts down `Retry-After`, with the Send button disabled. On product pages it retries by itself after the wait. |
| `429 too_many_open_orders` | Asks the customer to call the store and shows the store's phone. |
| `422 rejected` | Explains that autofilled extra fields may be the cause. |
| Network or `5xx` | Automatic retry with the same key, then a message. |

Customers see messages from the page's own English and Arabic strings, picked by `code`, never the API's English `message`.

## Caching

- **Saved responses:** `GET` responses are kept in `sessionStorage` with their `ETag`.
- **Fresh copies:** within `max-age` (60 s) they are reused without a request.
- **Older copies:** after that they are asked for again with `If-None-Match`, and a `304` keeps the saved copy.
- **No polling:** store and content are loaded once per page load.
- **Search:** debounced, so typing sends one request.

## Implemented, simulated and planned

| Item | Status |
|---|---|
| Pages above, English and Arabic with RTL, cart, ordering, error handling, ETag caching | Implemented |
| Sales-first glass design, light and dark modes, product drawings, mini cart drawer, Buy now | Implemented. Motion is off under reduced motion. |
| Generic AI-made photos on the home page (`public/img/`) | Placeholder: illustrate kinds of items, not the shop's stock. Replace with real photos. |
| Mock API (`dev/mock-api.js`, used by `dev/mock-server.js` and the one-file preview) | Simulated: local testing only, never deployed. The real API was not live when this was built. |
| Product photos from `images`, placeholder drawing when empty or broken | Implemented. In the mock API, sample products reuse the generic photos in `public/img/` as `/uploads/sample-*.webp`; some have none, to show the placeholder. |
| Order status page, online payment | Planned in the API. The page only shows the reference and says the store will call. |
| Arabic store profile (address, hours) | The API has one profile with no Arabic fields, so it is shown as sent. |

## Files

```
landing/
  public/            <- deployed folder
    index.html
    _headers         <- security headers for Cloudflare Pages
    favicon.svg
    css/site.css
    js/app.js        <- pages, routing, header and footer
    js/api.js        <- /api/public client, ETag cache, ApiError
    js/order.js      <- order body, validation, Idempotency-Key, retries
    js/cart.js       <- one-currency cart rules
    js/money.js      <- integer money formatting
    js/content.js    <- content blocks, language fallback, safe links
    js/description.js <- product description: language choice, empty parts
    js/i18n.js       <- English and Arabic interface strings
    js/config.js     <- API base URL
    js/fx.js         <- light motion (fade-in, fly to cart, carousel)
    js/art.js        <- SVG product drawings until the API has photos
    fonts/           <- Alexandria Arabic (woff2) and its licence
    img/*.webp       <- generic AI-made photos for the home page (placeholders)
  dev/               <- mock API (mock-api.js), dev server, preview builder (not deployed)
  preview/           <- wallycell-preview.html, the one-file preview (not deployed)
  tests/             <- unit tests and browser test
  docs/              <- API guide and contract this page is built against
```
