# Public API contract

This is the contract for the landing page. It covers only `/api/public/*`. The admin API is not part of it and is not described here.

Machine-readable version: [`openapi.public.json`](openapi.public.json) (OpenAPI 3.1). It is generated from the code with `npm run openapi` in `server/`, and a test fails if it is out of date. The running server also serves it at `GET /api/public/openapi.json`. Swagger UI is at `/api/docs`, outside production only.

Base URL used in this doc: `https://pos-wallycell.evolve-tech.org` (a placeholder until the real host is decided). The landing page origin is `https://wallycell.evolve-tech.org`.

How to use it step by step is in [LANDING-PAGE-GUIDE.md](LANDING-PAGE-GUIDE.md).

## Implemented and planned

| Item | Status |
|---|---|
| `GET /api/public/products`, `GET /api/public/products/{id}` | Implemented |
| `GET /api/public/store`, `GET /api/public/content` | Implemented |
| `POST /api/public/orders` | Implemented |
| CORS for exact landing origins, rate limits, ETag caching | Implemented |
| Product images | Planned. The product has no image field yet. |
| Order status lookup by customer | Planned. You only get the reference back. |
| Online payment | Planned. Orders are "pay on pickup or delivery". |
| Converting an online order into a POS sale | Planned (staff do it by hand for now). |

## Rules for every endpoint

- All bodies are JSON in UTF-8. Arabic is sent as is.
- Money is `{ "amount": 1250, "currency": "USD" }`. `amount` is a whole number in the smallest unit. USD has 2 decimals, so 1250 means $12.50. LBP has none, so 150000 means 150,000 LBP. Never use floats. Format it for display only.
- Errors always look like this:

```json
{ "error": { "code": "out_of_stock", "message": "Product is out of stock", "details": { "productId": "0f8f..." } } }
```

Branch on `code`, not on `message`. `details` is optional.

- Public responses never contain cost, SKU or a stock number. A product only says `inStock: true/false`.

## CORS

The browser may call the API only from origins listed in the server setting `LANDING_ORIGINS`.

- Entries are exact origins: `https://wallycell.evolve-tech.org`. No path, no trailing slash, no `*`.
- Empty list means CORS is off.
- Cloudflare Pages preview URLs (`https://abc123.landing.pages.dev`) are blocked unless someone adds them to the list.
- Allowed methods: GET, HEAD, POST, OPTIONS. Allowed request headers: `Content-Type`, `Idempotency-Key`, `If-None-Match`. No cookies or credentials: do not send `credentials: 'include'`.
- You can read these response headers from JavaScript: `ETag`, `Idempotent-Replay`, `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`.
- CORS only controls what browsers let your page read. It is not security for the API. The limits below apply to everyone.

## Rate limits

Per client IP:

| What | Limit |
|---|---|
| `POST /api/public/orders` | 10 per minute and 30 per hour |
| All other public calls | 120 per minute |

Every allowed response has `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds). When you go over, you get `429` with `Retry-After` (seconds):

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 42
RateLimit-Limit: 10
RateLimit-Remaining: 0
RateLimit-Reset: 42

{"error":{"code":"rate_limited","message":"Too many requests, try again later"}}
```

Failed and invalid requests count too. A separate rule: one phone number can have at most 3 open (`new`) orders. The 4th gets `429` with code `too_many_open_orders`.

## Caching and ETag

`GET` product, store and content responses carry `ETag` and `Cache-Control: public, max-age=60`. Send the ETag back as `If-None-Match` to get a small `304` with no body when nothing changed. The browser does this for you when you use plain `fetch`. Cloudflare can cache these responses too.

## Endpoints

### GET /api/public/products

Active products only. Query: `search`, `category`, `limit` (1 to 50, default 24), `cursor`.

```http
GET /api/public/products?limit=24
```

```json
{
  "items": [
    {
      "id": "0f8fad5b-d9cb-469f-a165-70867728950e",
      "name": "Phone",
      "nameAr": "هاتف",
      "category": "phones",
      "price": { "amount": 1250, "currency": "USD" },
      "inStock": true,
      "images": ["/uploads/0123456789abcdef0123456789abcdef.jpg"],
      "description": {
        "en": {
          "summary": "A light phone with a long battery life.",
          "points": ["Fast charging", "Two SIM cards"],
          "specs": [{ "label": "Storage", "value": "256 GB" }],
          "inBox": ["Phone", "USB-C cable"]
        },
        "ar": null
      }
    }
  ],
  "nextCursor": null
}
```

When `nextCursor` is not null, pass it as `cursor` to get the next page. A cursor is opaque. A bad one gives `400 invalid_cursor`. Paging stops after 5000 items.

`nameAr` can be `null` when there is no Arabic name. Fall back to `name`.

`description` is `null` for a product without one. Otherwise `en` or `ar` can be `null`: use the other language. `summary` can be `""` and the lists can be `[]`. All values are plain text, not HTML.

### GET /api/public/products/{id}

Same product object as above. Unknown, archived and inactive products all return the same `404 not_found`.

### GET /api/public/store

The published store profile. Before the first publish it is `{ "version": 0, "profile": null }`.

```json
{
  "version": 1,
  "profile": {
    "name": "TechStore Beirut",
    "logoUrl": "/uploads/0123456789abcdef0123456789abcdef.png",
    "phone": "+961 1 234 567",
    "address": "Hamra, Beirut",
    "hours": "Mon-Sat 9-18",
    "whatsapp": "+9611234567",
    "languages": ["en", "ar"]
  }
}
```

`logoUrl` can be a path on the API host. Prefix it with the base URL: `https://pos-wallycell.evolve-tech.org/uploads/...`. Images load in `<img>` without CORS.

### GET /api/public/content

All published text blocks for all pages, in both languages. Before the first publish: `{ "version": 0, "blocks": [] }`.

```json
{
  "version": 1,
  "blocks": [
    { "page": "home", "key": "hero.title", "locale": "en", "type": "text", "value": "Phones and repairs" },
    { "page": "home", "key": "hero.title", "locale": "ar", "type": "text", "value": "هواتف وصيانة" }
  ]
}
```

A block is identified by `page` + `key` + `locale`. `type` is one of:

| type | `value` |
|---|---|
| `text` | string, up to 5000 characters |
| `image` | relative path or http(s) URL |
| `link` | relative path, http(s), `mailto:` or `tel:` URL |
| `list` | array of 1 to 100 strings |

The server never translates. If a block exists only in English, there is no Arabic one. Decide in the page what to show then (see the guide).

### POST /api/public/orders

Places an order. Needs `Content-Type: application/json` and an `Idempotency-Key` header (UUID v4). Max body 16 KB.

```http
POST /api/public/orders
Content-Type: application/json
Idempotency-Key: 9b2f6c0e-5a6d-4a8e-9f7a-3c1d2e4b5a60

{
  "customer": { "name": "Sara", "phone": "03 123 456", "address": "Hamra, Beirut" },
  "lines": [ { "productId": "0f8fad5b-d9cb-469f-a165-70867728950e", "qty": 2 } ],
  "currency": "USD",
  "notes": "Call before delivery",
  "website": ""
}
```

Fields:

| Field | Rule |
|---|---|
| `customer.name` | 1 to 200 characters, no control characters |
| `customer.phone` | Lebanese local (`03 123 456`) or international (`+961 3 123 456`). Anything else is `422 invalid_phone`. |
| `customer.address` | optional, up to 500 |
| `lines` | 1 to 20 lines. Each product at most once. `qty` 1 to 10. |
| `currency` | `USD` or `LBP`. Every product in the cart must be priced in it. |
| `notes` | optional, up to 1000 |
| `website` | honeypot. Leave it empty. See the guide. |

Do not send prices or totals. The server ignores them and prices from the catalog.

Success is `201`:

```json
{
  "id": "3b241101-e2bb-4255-8caf-4136c566a962",
  "number": 1,
  "reference": "W-000001",
  "status": "new",
  "currency": "USD",
  "total": { "amount": 2500, "currency": "USD" },
  "lines": [
    {
      "productId": "0f8fad5b-d9cb-469f-a165-70867728950e",
      "name": "Phone",
      "qty": 2,
      "unitPrice": { "amount": 1250, "currency": "USD" },
      "lineTotal": { "amount": 2500, "currency": "USD" }
    }
  ],
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

Show `reference` to the customer. The response has no phone or address.

Retrying with the same `Idempotency-Key` and the same body returns the same `201` plus the header `Idempotent-Replay: true`, and creates nothing new. The same key with a different body is `422 idempotency_conflict`.

## Error codes you should handle

| Status | `code` | Meaning | What to do |
|---|---|---|---|
| 400 | `validation_failed` | A field is invalid. `details` lists the problems. | Show field errors. Do not retry as is. |
| 400 | `idempotency_key_required`, `idempotency_key_invalid` | Header missing, or not a UUID. | Fix the code. |
| 400 | `invalid_cursor` | Bad `cursor`. | Restart from page 1. |
| 404 | `not_found` | Unknown product. | Remove it from the cart. |
| 409 | `out_of_stock` | Not enough stock. `details.productId` says which. | Tell the customer. Do not retry. |
| 413 | `payload_too_large` | Body over 16 KB. | Shorten notes. |
| 415 | `unsupported_media_type` | Wrong Content-Type. | Fix the code. |
| 422 | `unknown_product` | Product not found or not active. | Remove it from the cart. |
| 422 | `currency_mismatch` | A product is not priced in the order currency. | Split the cart or change currency. |
| 422 | `unpriced_product` | Product has no price. | Hide it. |
| 422 | `duplicate_line` | Same product twice. | Merge lines. |
| 422 | `invalid_phone` | Phone not accepted. | Ask again. |
| 422 | `idempotency_conflict` | Key reused with another body. | Make a new key. |
| 422 | `rejected` | Honeypot was filled. | See the guide. |
| 429 | `rate_limited` | Over the IP limit. | Wait `Retry-After` seconds. |
| 429 | `too_many_open_orders` | 3 open orders for this phone. | Tell the customer to call the store. |
| 5xx | `internal` | Server problem. | Retry with the same key. |

The `409 out_of_stock` body gives no quantity on purpose.

## Not in the public API

Cost, stock numbers, SKU, customers, sales, staff, reports and everything under `/api/admin/*` and `/api/auth/*`.
