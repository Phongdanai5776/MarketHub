# MarketHub

Set the storefront name, logo, theme colors, company name, and help contact in [packages/config/src/index.ts](../packages/config/src/index.ts). The default language is Thai. English covers the storefront and buyer account flows. Catalog entries and back office forms retain the language entered by their authors.

Run Windows development with `powershell -ExecutionPolicy Bypass -File "E:\ecommerce-main\start-project.ps1"`. The script requires Bun 1.4.3 and starts the services from Docker Compose. Next.js 16.3.8 uses Webpack in the project scripts because Turbopack's CSS worker on this Windows setup tries to spawn Node. React 19.3.1 satisfies Next.js's React 19 peer range. Bun remains the runtime and package manager.

For local validation of the built site, set `API_URL` to the running Elysia server, run `bun run --bun build`, then start Next.js from the web workspace with Bun. Next proxies `/api/*` to Elysia and sends the incoming Cookie header during SSR. Configure `WEB_URL` and `BETTER_AUTH_URL` to the public web origin. Private reads use `no-store`.

## Catalog

Search uses PostgreSQL case insensitive substring matching over title, brand, category name or slug, and active variant SKU. Every whitespace separated term must match. Exact SKU and title matches rank first, then title substring matches. Sales break ties. Use the separate sales sort when sorting solely by sales. The `pg_trgm` indexes support title and brand matches, especially for terms at least three characters long. Thai words may appear without spaces, so literal substrings such as `หูฟัง` work. Search does not perform Thai word segmentation, stemming, transliteration, or spelling correction.

Previously configured recommendations appear in their saved order when publicly available. Active Flash Deal coupons with an end time appear on the storefront when explicitly featured by an admin. Customers use the public code at checkout, where the API checks its terms and expiration again.

Admins can update existing specification values from the product editor. Only MarketHub products are listed and offered for new purchases. Existing seller products and order records are retained. Previously added seller products in a cart show as unavailable and can be removed by the customer.

## Orders and operations

[Commerce rules](commerce-rules.md) defines the current rounding, stock reservations, and status transitions. Products and orders carry a THB currency code. Amounts are persisted as integer satang, and tax, percentage discounts, fees and refund allocation use exact integer division before conversion back to an integer amount.

The checkout transaction stages payment and confirmation jobs in PostgreSQL. Cancellation, return decisions and worker transitions stage their follow-up jobs in the same way. The dispatcher forwards committed rows to Redis using stable BullMQ job IDs. PostgreSQL serializes each row claim. If Redis is unavailable, the event stays pending for a later attempt. Worker operations that change order or refund state are conditional and idempotent. This is at-least-once processing. SMTP delivery can repeat if the mail server accepts a message before a worker loses its connection.

The current payment and delivery implementation is for demonstration. Production API and Worker processes should set `NODE_ENV=production`. Set `COMMERCE_MODE=demo` only in a demo environment, or `COMMERCE_MODE=disabled` to disable the mock checkout and order worker. Historical seller balances remain visible in Admin Finance.

## Main database relationships

```mermaid
erDiagram
  USER ||--o{ SESSION : signs_in
  USER ||--o{ ACCOUNT : links
  USER ||--o{ ADDRESSES : saves
  USER ||--o{ STORES : owns
  USER ||--o{ CARTS : shops
  STORES ||--o{ PRODUCTS : lists
  CATEGORIES ||--o{ PRODUCTS : classifies
  BRANDS ||--o{ PRODUCTS : names
  ATTRIBUTES ||--o{ PRODUCT_ATTRIBUTE_VALUES : defines
  PRODUCTS ||--o{ PRODUCT_ATTRIBUTE_VALUES : describes
  PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
  PRODUCTS ||--o{ PRODUCT_IMAGES : displays
  PRODUCTS ||--o{ REVIEWS : receives
  USER ||--o{ REVIEWS : writes
  USER ||--o{ WISHLIST_ITEMS : saves
  PRODUCTS ||--o{ WISHLIST_ITEMS : appears_in
  CARTS ||--o{ CART_ITEMS : contains
  PRODUCTS ||--o{ CART_ITEMS : appears_in
  USER ||--o{ ORDERS : places
  ORDERS ||--|{ SELLER_ORDERS : splits
  SELLER_ORDERS ||--|{ ORDER_ITEMS : contains
  SELLER_ORDERS ||--o{ SHIPMENTS : ships
  SHIPMENTS ||--|{ SHIPMENT_ITEMS : contains
  ORDERS ||--o{ STOCK_RESERVATIONS : holds
  PRODUCTS ||--o{ INVENTORY_MOVEMENTS : tracks
  ORDERS ||--o| PAYMENTS : charges
  PAYMENTS ||--o{ PAYMENT_EVENTS : records
  PAYMENTS ||--o{ REFUNDS : reimburses
  ORDERS ||--o{ LEDGER_ENTRIES : posts
  COUPONS ||--o{ COUPON_REDEMPTIONS : claimed_by
  ORDERS ||--o| COUPON_REDEMPTIONS : uses
  PRODUCTS ||--o| HOMEPAGE_RECOMMENDATIONS : can_feature
```

The diagram shows the main commerce relationships. The [Drizzle schema](../packages/db/src/schema.ts) contains the full set of columns, audit records, outbox events, and constraints. The Outbox stores the queue payload as JSON so it can be dispatched without a foreign key to a particular commerce table.
