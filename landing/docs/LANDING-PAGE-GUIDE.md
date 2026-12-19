# Landing page guide

For the developer building the landing page. It is a static site on Cloudflare Pages that calls our API from the browser.

Read [API-CONTRACT.md](API-CONTRACT.md) for the full list of endpoints and error codes. This guide is the how-to.

- API base URL (placeholder): `https://pos-wallycell.evolve-tech.org`
- Landing origin: `https://wallycell.evolve-tech.org`

```js
const API = 'https://pos-wallycell.evolve-tech.org';
```

## Implemented and planned

Implemented: product list and detail, store profile, page content (EN and AR), order placement, CORS, caching, rate limits.

Planned, not there yet: product images, checking an order's status from the page, online payment, search by anything other than name and category.

## 1. Get CORS working first

Tell us the exact origin(s) your page runs on. We put them in the server setting `LANDING_ORIGINS`.

- Exact only: `https://wallycell.evolve-tech.org`. No `*`, no trailing slash, no path.
- Cloudflare Pages preview URLs (like `https://1a2b3c.wallycell.pages.dev`) do not work until we add them. If you want to test a preview, send us that URL. For local work, `http://localhost:5173` can be added.
- A blocked origin fails in the browser with a CORS error, and the response has no `Access-Control-Allow-Origin` header. If you see that, the origin is not in the list.
- Do not send cookies (`credentials: 'include'`). The public API has none.

## 2. Show the catalog

```js
const res = await fetch(`${API}/api/public/products?limit=24`);
const { items, nextCursor } = await res.json();
```

Rules:

- `price.amount` is in the smallest unit. Convert only for display: USD divide by 100 (1250 is $12.50), LBP as is (150000 is 150,000 LBP).
- A product is in one currency. Show its own currency. Do not convert USD to LBP on the page.
- `inStock` is true or false. There is no stock number, so you cannot say "3 left".
- No cost and no SKU in the response, so you cannot show them.
- Next page: call again with `?cursor=<nextCursor>`. Stop when `nextCursor` is `null`.
- Language: show `nameAr` when the page is Arabic and it is not `null`. Otherwise show `name`.

## 3. Caching and ETag

Responses carry an `ETag` and are cacheable for 60 seconds. The browser sends `If-None-Match` for you and we answer `304` with no body. You do not need extra code. Do not add your own `Cache-Control: no-cache` to these requests.

If you cache in your own code, store the `ETag` with the data and send it as `If-None-Match`. On `304`, keep what you have.

```js
const r = await fetch(url, { headers: etag ? { 'If-None-Match': etag } : {} });
if (r.status === 304) return cached;
etag = r.headers.get('ETag');
```

## 4. Store info and page text

```js
const store = await (await fetch(`${API}/api/public/store`)).json();
const content = await (await fetch(`${API}/api/public/content`)).json();
```

Before the first publish, `store.profile` is `null` and `content.blocks` is empty. Handle that with a plain page and no crash.

### How publishing works

Staff edit text in the dashboard as a draft. Nothing reaches the landing page until a manager clicks Publish. Each publish makes a new `version` number. Edits you see in the dashboard are not live until then. Because of the 60 second cache, a publish can take up to a minute to show.

If `version` is the same as last time, nothing changed.

### English and Arabic

Every block has a `locale` of `en` or `ar`. The same `page` + `key` can exist in both.

- Store both. Pick one at display time from the page language.
- The server never translates. If `ar` is missing for a key, the API does not make one up. Show the English text, or hide the block. Pick one rule and use it everywhere.
- Never build a sentence from pieces ("You have " + n + " items"). Word order differs in Arabic. Ask us for one full block per sentence.
- For Arabic set `<html lang="ar" dir="rtl">`. Use CSS logical properties (`margin-inline-start`, `text-align: start`) so one stylesheet works for both directions.
- Keep numbers, phone numbers and prices left to right inside Arabic text: wrap them in `<bdi>` or use `dir="ltr"` on that span.
- Treat all text as plain text. Put it in with `textContent`, not `innerHTML`. Block values are not HTML.
- `logoUrl` and image blocks can be paths like `/uploads/abc.png`. Put `API` in front of them.

## 5. Placing an order

### The flow

1. The customer builds a cart from products you got from the API.
2. The cart must use one currency. If it mixes USD and LBP products, the server returns `422 currency_mismatch`. Prevent it in the UI: lock the cart to the currency of the first item, or make two carts.
3. On submit, create a UUID v4 with `crypto.randomUUID()`. This is the `Idempotency-Key`.
4. `POST` the order. Disable the button while waiting.
5. On `201`, show `reference` (like `W-000001`) and the total. The store calls the customer to confirm.
6. The order starts as `new`. Staff confirm it later. You cannot read the status from the page.

### The request

```js
async function placeOrder(cart, customer, key) {
  const res = await fetch(`${API}/api/public/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({
      customer: { name: customer.name, phone: customer.phone, address: customer.address },
      lines: cart.map((l) => ({ productId: l.id, qty: l.qty })),
      currency: cart[0].price.currency,
      notes: customer.notes,
      website: honeypot.value, // see below
    }),
  });
  const body = await res.json();
  return { status: res.status, body, retryAfter: Number(res.headers.get("Retry-After")) };
}
```

Send only `productId` and `qty` for lines. Do not send prices. The server ignores them and uses its own.

Real example response (`201`):

```json
{
  "id": "3b241101-e2bb-4255-8caf-4136c566a962",
  "number": 1,
  "reference": "W-000001",
  "status": "new",
  "currency": "USD",
  "total": { "amount": 2500, "currency": "USD" },
  "lines": [
    { "productId": "0f8fad5b-d9cb-469f-a165-70867728950e", "name": "Phone", "qty": 2,
      "unitPrice": { "amount": 1250, "currency": "USD" }, "lineTotal": { "amount": 2500, "currency": "USD" } }
  ],
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

### Idempotency-Key (do this right)

The key stops double orders when a request is retried.

- It must be a UUID v4. Other formats are rejected with `400 idempotency_key_invalid`. No header gives `400 idempotency_key_required`.
- Make one key per order attempt, when the customer presses submit. Keep it in memory, or in `sessionStorage` so a page reload keeps it.
- If the request fails with no answer (network drop, timeout, 5xx), retry with the same key and the same body. You get the same order back with the header `Idempotent-Replay: true`, never a second order.
- If the customer changes anything (cart, phone, notes), make a new key. Same key with a different body gives `422 idempotency_conflict`.
- After a `201`, throw the key away. The next order gets a new key.
- Only 2xx answers are saved. After a `4xx` error you can fix the form and send again with the same key if the body is the same, or a new key if it changed.

### Honeypot field

The body has an extra field named `website`. It is a trap for bots. Real people never fill it.

- Add an input named `website` to the form, but hide it from people: move it off screen with CSS (not `display:none` only, some bots skip those), set `tabindex="-1"`, `autocomplete="off"`, and `aria-hidden="true"`.
- Send its value in the `website` field. For a real customer it is an empty string.
- Browser autofill sometimes fills a field called `website` or `url`. `autocomplete="off"` on the input is needed to stop that. If a real customer gets `422 rejected`, check this first.
- Do not label it for people and do not style it as a field.

```html
<div style="position:absolute;left:-9999px" aria-hidden="true">
  <input type="text" name="website" tabindex="-1" autocomplete="off" />
</div>
```

### Phone numbers

Local (`03 123 456`, `71 123 456`) or international (`+961 3 123 456`). Spaces and dashes are fine. Letters are not. A bad number gives `422 invalid_phone`.

### Handle the errors

```js
const { status, body, retryAfter: wait } = await placeOrder(cart, customer, key);
if (status === 201) return showSuccess(body.reference, body.total);
const code = body.error?.code;
switch (code) {
  case 'out_of_stock':       // 409, body.error.details.productId
  case 'unknown_product':    // 422, same details
    return removeFromCart(body.error.details.productId);
  case 'currency_mismatch':  // 422
    return showMessage('cart_one_currency');
  case 'invalid_phone':      // 422
    return showFieldError('phone');
  case 'too_many_open_orders': // 429
    return showMessage('call_the_store');
  case 'rate_limited':       // 429
    return retryAfter(wait);
  default:
    return showMessage('try_again');
}
```

Show the customer a message from your own strings (EN and AR), picked by `code`. Do not show `message` directly: it is English only.

## 6. Rate limits

Per visitor IP: 10 orders a minute and 30 an hour, and 120 other calls a minute. Over the limit you get `429` with `Retry-After` in seconds. Wait that long, then retry. `RateLimit-Remaining` tells you how many calls are left.

Practical tips:

- Fetch products once per page load, not on every keystroke. Debounce search by 300 ms or more.
- Do not poll.
- Many people can share one mobile network IP. Keep your own calls low so a shared IP does not run out.
- Invalid requests count too.

## 7. Safe defaults

- Never put secrets in the page. The public API needs none.
- Write all text from the API with `textContent`.
- Do not trust or show the total you compute: show the `total` the server returned after the order. Before the order, a computed total is only a preview.
- The price can change between page load and order. The server always uses the current price. Show the returned total.

## 8. Checklist before launch

- [ ] Your production origin is in `LANDING_ORIGINS`.
- [ ] Arabic and English both tested, RTL looks right.
- [ ] A cart mixing USD and LBP is blocked in the UI.
- [ ] Idempotency-Key is a fresh UUID v4 per attempt and reused on retry.
- [ ] Honeypot input is hidden and has `autocomplete="off"`.
- [ ] 409, 422 and 429 each show a clear message.
- [ ] Page works with no published content yet (`version: 0`).
