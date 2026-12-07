# MarketHub

See [MarketHub configuration, search, checkout and ER diagram](docs/markethub.md).

ร้านค้าออนไลน์สไตล์ marketplace (UI/UX แบบ Amazon) ภาษาไทย สกุลเงินบาท สร้างด้วย

| Layer | Tech |
| --- | --- |
| Runtime / package manager | **Bun 1.4** (workspaces) |
| API | **Elysia 1.4.30** + OpenAPI docs (`/openapi`) |
| Web | **Next.js 16.3** (App Router, Turbopack) + **React 19** |
| UI | **Tailwind CSS v4** + **shadcn/ui** (radix-ui, lucide) |
| Auth | **Better Auth** (email/password, Google optional) — Drizzle adapter |
| DB | **PostgreSQL 18** + **Drizzle ORM** (migrations in `packages/db/drizzle`) |
| Queue | **BullMQ** + **Redis 8** + dedicated **worker** app |
| Storage | **Cloudflare R2** via Bun's native `S3Client` (RustFS locally) |
| Cache | Redis via Bun's native `RedisClient` |

## Structure

```
apps/
  api/      Elysia REST API  :4000   (Better Auth mounted at /api/auth/*)
  web/      Next.js storefront + admin  :3000   (/api/* is rewritten to the API)
  worker/   BullMQ workers: orders, emails, images (sharp), reviews, maintenance
packages/
  db/       Drizzle schema, client, migrations, seed, make-admin
  shared/   Queue names & job types, BullMQ queue factory, R2 storage helpers
docker-compose.yml   postgres:18, redis:8, rustfs (S3-compatible R2 stand-in; MinIO no longer ships images), mailpit (SMTP catcher)
```

## Features

**Storefront** — header แบบ Amazon (ค้นหาพร้อม dropdown หมวดหมู่, เมนูบัญชี hover, ตะกร้าพร้อมจำนวน), เมนู “ทั้งหมด” แบบ drawer, hero carousel, การ์ดหมวดหมู่ซ้อนบน hero, แถวสินค้า (ดีลวันนี้/ขายดี/คะแนนสูงสุด)
- `/s` ค้นหา + ตัวกรอง (หมวดหมู่, ส่งด่วน, คะแนน, แบรนด์ facet, ช่วงราคา) + เรียงลำดับ + แบ่งหน้า
- `/dp/[slug]` หน้าสินค้า: แกลเลอรีรูป, ราคา/ส่วนลด, buy box (จำนวน, เพิ่มลงตะกร้า, ซื้อเลย, รายการที่อยากได้), histogram รีวิว, เขียนรีวิว (verified purchase)
- `/cart` (ผู้เยี่ยมชมก็มีตะกร้าได้ รวมเข้าบัญชีตอนเข้าสู่ระบบ, แยกตามร้าน, เตือนราคาเปลี่ยน/สินค้าหมด), `/checkout` (ที่อยู่ + เลือกวิธีจัดส่งแยกร้าน + VAT 7% รวมในราคา + สรุปคำสั่งซื้อ), `/orders`, `/orders/[id]` (timeline สถานะอัปเดตสด), `/lists`, `/account`, `/account/addresses`
- `/signin`, `/register` (Better Auth)

**Admin** (`/admin`, role = admin) — KPI + จำนวนงานในคิว BullMQ แบบ live, จัดการสินค้า, อัปโหลดรูปภาพตรงไป R2, ดู/เลื่อนสถานะคำสั่งซื้อ

**Background jobs**
| Queue | Job | What it does |
| --- | --- | --- |
| `orders` | `process-payment` → `ship` → `deliver`, `process-refund` | Mock payment (`confirmPayment`: posts the ledger; a payment that lands after the order expired reinstates it or is refunded in full), shipments (30s / 60s), mock refund |
| `emails` | welcome, verify-email, reset-password, order-confirmation, paid, shipped, cancelled, refund-issued, return-rejected | HTML email via SMTP (Mailpit locally) |
| `images` | `process-product-image` | Download original from R2 → sharp WebP 1200px + 320px → upload → mark ready |
| `reviews` | `recompute-rating` | Recalculate product average rating |
| `maintenance` | `cancel-stale-orders` (job scheduler, every minute) | Expire unpaid orders whose 15-minute stock hold ran out (stock and coupon back, payment `expired`); delete guest carts idle for 30 days |

Checkout reserves stock atomically inside a transaction (`UPDATE … WHERE stock >= qty`), so overselling is impossible.

Money rules (rounding, the order of discount / shipping / VAT), the order, payment, fulfilment and refund state machines, and the late-payment policy are written up in [docs/commerce-rules.md](docs/commerce-rules.md).

## Getting started

```bash
cp .env.example .env            # already done once; edit secrets
bun install
bun run infra:up                # postgres:5434, redis:6379, rustfs (S3) :9000, console :9001, mailpit:8025
bun run db:migrate
bun run db:seed                 # 8 categories, 62 products, demo reviews, admin user
bun run dev                     # api + worker + web in parallel
bun run test:e2e                # API smoke test (needs api + worker + mailpit running)
bun run test:browser            # Playwright browser tests (needs web too; first time: bunx playwright install chromium)
```

- Storefront: http://localhost:3000
- API docs (OpenAPI): http://localhost:4000/openapi
- Mailpit (emails): http://localhost:8025
- RustFS console (local R2 stand-in): http://localhost:9001 (devaccesskey / devsecretkey)
- Admin login (seed): `admin@brand2.local` / `admin12345` — or promote any user: `bun run make-admin you@example.com`
- MarketHub is the only storefront. For Playwright, `bun scripts/demo-products.ts` adds a MarketHub T-shirt with options and the coupon `WELCOME10`.
- Coupons: /admin/coupons · unpaid orders hold their stock for 15 minutes, then the worker cancels them
- Accounts: new sign-ups get a verification email (open it in Mailpit) and must verify before checkout;
  "ลืมรหัสผ่าน?" on the sign-in page sends a reset link · /account/security changes the password
- Money: every order has a payment row; cancelling a paid order refunds it automatically; returns are approved
  (refund amount + optional restock) or rejected in /admin/orders. Historical seller balances are visible in /admin/finance.
  After upgrading an existing database run `bun run --cwd packages/db backfill-ledger` once.
- Back office: /admin/users (search, grant/remove admin, suspend — signs the user out everywhere and blocks sign-in)
  and /admin/audit (every successful change made under /api/admin: who, what, which record, details).
- Language: TH / EN switch in the header (cookie `lang`). Storefront, cart, checkout, orders and account pages are
  translated (`apps/web/src/lib/i18n/messages/*.ts`); product data, API error messages, emails and the back office stay Thai.

> Postgres is published on **5434** to avoid clashing with a local PostgreSQL on 5432.

## Using real Cloudflare R2

1. Create a bucket and an R2 API token (Object Read & Write).
2. Enable public access (r2.dev subdomain or custom domain).
3. Add a CORS rule so browsers can `PUT` presigned uploads:
   ```json
   [{ "AllowedOrigins": ["http://localhost:3000", "https://your-domain"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
   ```
4. Set in `.env`:
   ```
   R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=shop-media
   R2_PUBLIC_URL=https://media.your-domain.com
   ```

## Scripts

| Command | |
| --- | --- |
| `bun run dev` / `dev:api` / `dev:worker` / `dev:web` | Run apps in watch mode |
| `bun run db:generate` | Generate SQL migration after editing `packages/db/src/schema.ts` |
| `bun run db:migrate` / `db:seed` / `db:studio` | Apply migrations / seed / Drizzle Studio |
| `bun run typecheck` | Type-check every workspace |
| `bun run build` | Production build of the web app |
| `bun run test:e2e` | API end-to-end checks against the running api + worker (reads `.env` to stage an expired reservation) |
| `bun run test:browser` | Playwright browser tests |

## Notes

- Payment is mocked in `apps/worker/src/processors/orders.ts` — plug a real gateway (Stripe, Omise, 2C2P) into `process-payment`.
- Seed images come from picsum.photos; uploaded images are served from R2.
- Versions: BullMQ is pinned to 5.x (6.x moved to a pluggable Redis backend with a different API).
#   e c o m m e r c e  
 
