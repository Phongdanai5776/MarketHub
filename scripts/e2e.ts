/**
 * End-to-end smoke test against running api + worker (+ optional web).
 *   bun --env-file=.env scripts/e2e.ts   (bun run test:e2e)
 * It talks to the API over HTTP; the database is used directly only to stage what a client
 * cannot do on purpose (a reservation running out before the payment lands).
 */
import { db, expireOrder, sqlClient } from "../packages/db/src/index.ts";
const API = process.env.API ?? "http://localhost:4000";
const WEB = process.env.WEB ?? "http://localhost:3000";
let cookie = "";
let failures = 0;

function check(cond: unknown, label: string, extra?: unknown) {
  if (cond) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.log(`  ✗ ${label}`, extra ?? "");
  }
}

async function call<T = any>(path: string, init: RequestInit & { json?: unknown; base?: string } = {}) {
  const { json, base = API, ...rest } = init;
  const res = await fetch(`${base}${path}`, {
    ...rest,
    redirect: "manual",
    headers: {
      origin: WEB,
      ...(cookie ? { cookie } : {}),
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const set = res.headers.getSetCookie();
  // Merge by name like a browser does (a response may update only some cookies; Max-Age=0 removes one)
  if (set.length) {
    const jar = new Map(cookie ? cookie.split("; ").map((c) => [c.split("=")[0]!, c] as const) : []);
    for (const c of set) {
      const pair = c.split(";")[0]!;
      const name = pair.split("=")[0]!;
      if (/max-age=0/i.test(c) || pair === `${name}=`) jar.delete(name);
      else jar.set(name, pair);
    }
    cookie = [...jar.values()].join("; ");
  }
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: res.status, body: body as T, text, location: res.headers.get("location") };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Newest email to `to` whose subject contains `subject`, read from Mailpit (SMTP catcher). */
const MAIL = process.env.MAILPIT ?? "http://localhost:8025";
async function mailTo(to: string, subject: string): Promise<string | null> {
  for (let i = 0; i < 30; i++) {
    const list = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
      .then((r) => r.json())
      .catch(() => null);
    const m = list?.messages?.find((x: any) => String(x.Subject).includes(subject));
    if (m) return (await fetch(`${MAIL}/api/v1/message/${m.ID}`).then((r) => r.json())).HTML;
    await sleep(500);
  }
  return null;
}
/** First link in the email whose URL contains `part`, as a path on the API */
function linkIn(html: string | null, part: string) {
  const href = html?.match(new RegExp(`href="([^"]*${part}[^"]*)"`))?.[1]?.replace(/&amp;/g, "&");
  if (!href) return null;
  const u = new URL(href);
  return u.pathname + u.search;
}

console.log("Catalog");
const cats = await call("/api/categories");
check(cats.status === 200 && cats.body.length === 8, "categories → 8");
const home = await call("/api/home");
check(home.body.bestSellers?.length === 12 && home.body.categories?.length === 8, "home sections", Object.keys(home.body));
const search = await call(`/api/products?q=${encodeURIComponent("หูฟัง")}&sort=price-asc`);
check(search.body.total >= 2, `search "หูฟัง" → ${search.body.total}`);
const prices = search.body.items.map((i: any) => i.priceCents);
check(prices.every((p: number, i: number) => i === 0 || prices[i - 1] <= p), "sorted price-asc");
const filtered = await call("/api/products?category=electronics&minPrice=1000&maxPrice=5000");
check(filtered.body.items.every((i: any) => i.priceCents >= 100000 && i.priceCents <= 500000), `price filter (${filtered.body.total})`);
const brand = filtered.body.facets.brands[0]?.brand;
const byBrand = await call(`/api/products?category=electronics&brand=${encodeURIComponent(brand)}`);
check(byBrand.body.items.every((i: any) => i.brand === brand), `brand facet "${brand}"`);
const bad = await call("/api/products?sort=nope");
check(bad.status === 422, `invalid query → ${bad.status}`);

const target = (await call("/api/products?category=computers&sort=price-asc")).body.items.find((i: any) => i.stock >= 5);
const detail = await call(`/api/products/${encodeURIComponent(target.slug)}`);
check(detail.status === 200 && detail.body.product?.images?.length === 4, `product detail (Thai slug) → ${detail.status}`, detail.text.slice(0, 200));
const reviews = await call(`/api/reviews/${target.id}`);
check(reviews.status === 200 && Array.isArray(reviews.body.items), "reviews list");
check((await call("/api/products/nope-404")).status === 404, "unknown product → 404");

console.log("Auth");
const email = `e2e-${Date.now()}@example.com`;
// A guest fills a cart (cookie); it is created on the first add, not on a look
const guestEmpty = await call("/api/cart");
check(guestEmpty.status === 200 && guestEmpty.body.count === 0 && !cookie.includes("cart_id="), "guest cart: empty, nothing created on a look");
const guestAdd = await call("/api/cart/items", { method: "POST", json: { productId: target.id, quantity: 1 } });
check(guestAdd.status === 200 && guestAdd.body.count === 1 && cookie.includes("cart_id="), `guest adds to cart → ${guestAdd.status} (cookie cart)`);
check((await call("/api/cart/coupon", { method: "POST", json: { code: "ANY" } })).status === 401, "coupon preview needs sign-in");
check((await call("/api/wishlist")).status === 401, "wishlist requires auth");
const signup = await call("/api/auth/sign-up/email", { method: "POST", json: { email, password: "password123", name: "ผู้ทดสอบ อีทูอี" } });
check(signup.status === 200 && cookie.includes("session_token"), "sign up sets session cookie", signup.text.slice(0, 200));
const session = await call("/api/auth/get-session");
check(session.body?.user?.email === email && session.body.user.role === "customer", "get-session → customer");
check(session.body?.user?.name === "ผู้ทดสอบ อีทูอี", "Thai name round-trips");
check((await call("/api/admin/stats")).status === 403, "customer blocked from admin");
const unverified = await call("/api/orders", { method: "POST", json: { addressId: 1 } });
check(unverified.status === 403 && unverified.body.code === "EMAIL_NOT_VERIFIED", `checkout before email verification → ${unverified.status}`);
const verifyLink = linkIn(await mailTo(email, "ยืนยันอีเมล"), "verify-email");
check(verifyLink, "verification email delivered (Mailpit)");
const verifiedRes = verifyLink ? await call(verifyLink) : null;
const afterVerify = await call("/api/auth/get-session?disableCookieCache=true");
check(verifiedRes?.status === 302 && afterVerify.body?.user?.emailVerified === true, `verify link → ${verifiedRes?.status}, emailVerified ${afterVerify.body?.user?.emailVerified}`);

console.log("Cart");
const lines = (c: any) => c.groups.flatMap((g: any) => g.items);
let cart = await call("/api/cart");
check(cart.body.count === 1 && !cookie.includes("cart_id="), "signing in merges the guest cart and drops its cookie");
cart = await call("/api/cart/items", { method: "POST", json: { productId: target.id, quantity: 2 } });
check(cart.body.count === 3 && lines(cart.body).length === 1, "same product adds to the same line → 3");
// A second guest cart with the same product joins the member's line (no duplicate lines)
const memberCookie = cookie;
cookie = "";
await call("/api/cart/items", { method: "POST", json: { productId: target.id, quantity: 1 } });
const guestPair = cookie.split("; ").find((c) => c.startsWith("cart_id="));
cookie = `${memberCookie}; ${guestPair}`;
cart = await call("/api/cart");
check(cart.body.count === 4 && lines(cart.body).length === 1 && !cookie.includes("cart_id="), `second guest cart merged into one line → ${cart.body.count}`);
const lineId = lines(cart.body)[0]?.id;
cart = await call(`/api/cart/items/${lineId}`, { method: "PATCH", json: { quantity: 2 } });
check(cart.body.count === 2 && cart.body.subtotalCents === target.priceCents * 2, "update qty → 2, subtotal ok");
const g0 = cart.body.groups[0];
check(g0?.method?.name === "ส่งธรรมดา" && g0.shippingCents === (g0.subtotalCents >= 50000 ? 0 : 4000), `default delivery per store: ${g0?.method?.name} ฿${g0?.shippingCents / 100}`);
check(cart.body.taxCents === Math.round((cart.body.totalCents * 700) / 10700), `VAT 7% included: ฿${cart.body.taxCents / 100} of ฿${cart.body.totalCents / 100}`);
check((await call("/api/wishlist/" + target.id, { method: "POST" })).status === 200, "add to wishlist");
check((await call("/api/wishlist")).body.length === 1, "wishlist has 1");

console.log("Checkout");
const noAddr = await call("/api/orders", { method: "POST", json: { addressId: 999999 } });
check(noAddr.status === 400, `bad address → ${noAddr.status}`);
const addr = await call("/api/addresses", {
  method: "POST",
  json: { fullName: "ผู้ทดสอบ", phone: "0812345678", line1: "99/1 ถ.สุขุมวิท", district: "คลองเตย", province: "กรุงเทพฯ", postalCode: "10110" },
});
check(addr.status === 200 && addr.body.isDefault === true, "first address is default");
const stockBefore = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product.stock;
// Delivery is picked per store; the server prices it
const express = g0.options.find((x: any) => x.name === "ส่งด่วน");
const q2 = await call("/api/checkout/quote", { method: "POST", json: { shipping: { [g0.key]: express?.id } } });
check(q2.body.groups[0].method.id === express?.id && q2.body.shippingCents === 8000, `express delivery quoted → ฿${q2.body.shippingCents / 100}`);
// The page still showed the standard-delivery total when express was picked → the server refuses and sends the new quote
const stale = await call("/api/orders", {
  method: "POST",
  json: { addressId: addr.body.id, paymentMethod: "cod", shipping: { [g0.key]: express?.id }, expectedTotalCents: cart.body.totalCents },
});
check(stale.status === 409 && stale.body.code === "PRICE_CHANGED" && stale.body.quote?.totalCents === cart.body.totalCents - g0.shippingCents + 8000, `total shown ≠ server total → ${stale.status} ${stale.body.code}`);
const order = await call("/api/orders", {
  method: "POST",
  json: { addressId: addr.body.id, paymentMethod: "cod", shipping: { [g0.key]: express?.id }, expectedTotalCents: q2.body.totalCents },
});
check(order.status === 200 && order.body.status === "pending", `order created #${order.body.id}`, order.text.slice(0, 200));
check(order.body.paymentMethod === "cod" && order.body.shippingAddress?.province === "กรุงเทพฯ", "order keeps payment method and address");
check(order.body.shippingCents === 8000 && order.body.taxCents === q2.body.taxCents && order.body.totalCents === q2.body.totalCents, `order keeps delivery ฿80 and VAT ฿${order.body.taxCents / 100}`);
const stockAfter = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product.stock;
check(stockAfter === stockBefore - 2, `stock reserved ${stockBefore} → ${stockAfter}`);
check((await call("/api/cart")).body.count === 0, "cart emptied");
const empty = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id } });
check(empty.status === 400, "empty cart checkout → 400");

// Oversell protection
const again = await call("/api/cart/items", { method: "POST", json: { productId: target.id, quantity: 1 } });
const outOfStock = (await call("/api/products?sort=price-asc&limit=60")).body.items.find((i: any) => i.stock === 0);
if (outOfStock) {
  const r = await call("/api/cart/items", { method: "POST", json: { productId: outOfStock.id, quantity: 1 } });
  check(r.status === 409, "cannot add out-of-stock item");
}
await call(`/api/cart/items/${lines(again.body)[0].id}`, { method: "DELETE" });

console.log("Worker: payment (≈3s delay)");
let o: any;
for (let i = 0; i < 20; i++) {
  await sleep(1000);
  o = (await call(`/api/orders/${order.body.id}`)).body;
  if (o.status !== "pending") break;
}
check(o.status === "paid" && o.paidAt, `order → ${o.status}`);
const soldBefore = detail.body.product.soldCount;
const soldNow = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product.soldCount;
check(soldNow === soldBefore + 2, `sold count follows paid orders ${soldBefore} → ${soldNow}`);

console.log("Admin");
const customerCookie = cookie;
cookie = "";
const adminLogin = await call("/api/auth/sign-in/email", { method: "POST", json: { email: "admin@brand2.local", password: "admin12345" } });
check(adminLogin.status === 200, "admin sign in");
const stats = await call("/api/admin/stats");
check(stats.status === 200 && stats.body.queues?.length === 5, `stats: ${stats.body.orders} orders, revenue ${stats.body.revenueCents}`);
const allProducts = (await call("/api/admin/products?page=1")).body;
let soldSum = 0;
for (let page = 1; page <= allProducts.totalPages; page++)
  for (const p of (await call(`/api/admin/products?page=${page}`)).body.items) soldSum += p.soldCount;
check(soldSum === stats.body.itemsSold, `products "ขายแล้ว" total ${soldSum} = overview ${stats.body.itemsSold}`);
const emails = stats.body.queues?.find((q: any) => q.name === "emails");
check(emails && emails.completed >= 2, `emails queue completed=${emails?.completed} failed=${emails?.failed}`);
const adv = await call(`/api/admin/orders/${order.body.id}/advance`, { method: "POST" });
check(adv.body.queued === "ship", "admin advance → ship job");
for (let i = 0; i < 10; i++) {
  await sleep(700);
  o = (await call(`/api/admin/orders`)).body.find((x: any) => x.id === order.body.id);
  if (o.status === "shipped") break;
}
check(o.status === "shipped", `order → ${o.status}`);
// Deliver it, then the customer asks for a return
await call(`/api/admin/orders/${order.body.id}/advance`, { method: "POST" });
for (let i = 0; i < 10; i++) {
  await sleep(700);
  o = (await call(`/api/admin/orders`)).body.find((x: any) => x.id === order.body.id);
  if (o.status === "delivered") break;
}
check(o.status === "delivered", `order → ${o.status}`);
const adminCookie = cookie;
cookie = customerCookie;
const ret = await call(`/api/orders/${order.body.id}/return`, { method: "POST", json: { reason: "สินค้าไม่ตรงปก" } });
const retAgain = await call(`/api/orders/${order.body.id}/return`, { method: "POST", json: {} });
check(ret.status === 200 && ret.body.returnRequestedAt && retAgain.status === 409, `return request → ${ret.status}, again → ${retAgain.status}`);
cookie = adminCookie;
const requestStats = (await call("/api/admin/stats")).body;
const requests = await call("/api/admin/orders?refundStage=requested");
check(
  requestStats.refundsByStage.some((row: { stage: string; count: number }) => row.stage === "requested" && row.count > 0) &&
    requests.body.some((item: { id: number }) => item.id === order.body.id),
  "customer request appears in dashboard count and filtered orders",
);

// Product create + image upload pipeline (presign → PUT → worker)
const created = await call("/api/admin/products", {
  method: "POST",
  json: { title: "สินค้าทดสอบ E2E", brand: "TestBrand", description: "desc", bullets: ["a", "b"], priceCents: 12345, stock: 5, categoryId: 1, status: "active" },
});
check(created.status === 200 && created.body.id, `admin create product #${created.body.id}`);
const png = await new Response(
  // 64x64 red PNG generated on the fly with a tiny canvas-free encoder: use a fetched image instead
  (await fetch("https://picsum.photos/seed/e2e/640/480")).body,
).arrayBuffer().catch(() => null);
if (!png) console.log("  - skipped image upload (no network)");
else {
  const presign = await call("/api/admin/uploads/presign", { method: "POST", json: { productId: created.body.id, contentType: "image/jpeg", size: png.byteLength } });
  check(presign.status === 200 && presign.body.url, "presigned PUT url");
  const put = await fetch(presign.body.url, { method: "PUT", body: png, headers: { "content-type": "image/jpeg" } });
  check(put.ok, `PUT to object storage → ${put.status}`, put.ok ? "" : await put.text());
  const reg = await call(`/api/admin/products/${created.body.id}/images`, { method: "POST", json: { key: presign.body.key } });
  check(reg.body.status === "processing", "image registered → processing");
  let img: any;
  for (let i = 0; i < 20; i++) {
    await sleep(700);
    img = (await call(`/api/admin/products/${created.body.id}`)).body.images[0];
    if (img.status !== "processing") break;
  }
  check(img.status === "ready" && img.url?.endsWith(".webp"), `worker processed image → ${img.status}`);
  if (img.url) {
    const pub = await fetch(img.url);
    check(pub.ok && pub.headers.get("content-type")?.includes("webp"), `public URL serves webp (${pub.status})`);
  }
  const p = (await call(`/api/admin/products/${created.body.id}`)).body;
  check(p.imageUrl === img.url, "product.imageUrl synced");
}
const del = await call(`/api/admin/products/${created.body.id}`, { method: "DELETE" });
const gone = await call(`/api/admin/products/${created.body.id}`);
check(del.status === 200 && gone.status === 404, `admin deletes product → ${gone.status}`);

console.log("Single storefront");
cookie = adminCookie;
check((await call("/api/admin/stores")).status === 404, "seller administration removed");
check((await call("/api/admin/stores/1/payouts", { method: "POST", json: { amountCents: 1 } })).status === 404, "seller payouts removed");
cookie = customerCookie;
check((await call("/api/seller/apply", { method: "POST", json: {} })).status === 404, "seller applications removed");
const ownerId = signup.body.user.id as string;
const legacySlug = `legacy-seller-${Date.now()}`;
const [legacyStore] = await sqlClient`insert into stores (owner_id, name, slug, phone, status)
  values (${ownerId}, 'Retired seller E2E', ${legacySlug}, '0899999999', 'approved') returning id`;
try {
  const [legacyProduct] = await sqlClient`insert into products (slug, title, brand, category_id, price_cents, stock, store_id)
    values (${legacySlug}, ${legacySlug}, 'TestBrand', 1, 10000, 5, ${legacyStore!.id}) returning id`;
  check((await call(`/api/stores/${legacySlug}`)).status === 404, "public seller store removed");
  check((await call(`/api/products/${legacySlug}`)).status === 404, "seller products hidden on detail pages");
  check((await call(`/api/products?q=${legacySlug}`)).body.total === 0, "seller products excluded from search");
  const hiddenAdd = await call("/api/cart/items", { method: "POST", json: { productId: legacyProduct!.id, quantity: 1 } });
  const hiddenWishlist = await call(`/api/wishlist/${legacyProduct!.id}`, { method: "POST" });
  check(hiddenAdd.status === 404 && hiddenWishlist.status === 404, "cannot add seller products to cart or wishlist");
  const [line] = await sqlClient`insert into cart_items (cart_id, product_id, quantity, seen_price_cents)
    select id, ${legacyProduct!.id}, 1, 10000 from carts where user_id = ${ownerId} returning id`;
  const oldCart = await call("/api/cart");
  check(lines(oldCart.body).some((item: any) => item.product.id === legacyProduct!.id && item.issue === "unavailable"), "old seller cart items are marked unavailable");
  check((await call("/api/orders", { method: "POST", json: { addressId: addr.body.id } })).status === 409, "checkout refuses existing seller items");
  check((await call(`/api/cart/items/${line!.id}`, { method: "DELETE" })).body.count === 0, "customer can remove the unavailable item");
} finally {
  await sqlClient`delete from products where store_id = ${legacyStore!.id}`;
  await sqlClient`delete from stores where id = ${legacyStore!.id}`;
}

console.log("Variants, coupons, stock");
// Admin builds a product with two options and a coupon; a customer buys one option with the coupon
cookie = adminCookie;
const tag = Date.now().toString(36).toUpperCase();
const vp = await call("/api/admin/products", {
  method: "POST",
  json: { title: "เสื้อยืดทดสอบตัวเลือก", brand: "TestBrand", description: "", bullets: [], priceCents: 99900, stock: 0, categoryId: 4, status: "active" },
});
const v1 = await call(`/api/admin/products/${vp.body.id}/variants`, { method: "POST", json: { color: "แดง", size: "M", sku: `E2E-${tag}-M`, priceCents: 40000, stock: 2 } });
const v2 = await call(`/api/admin/products/${vp.body.id}/variants`, { method: "POST", json: { color: "แดง", size: "L", sku: `E2E-${tag}-L`, priceCents: 45000, stock: 1 } });
const dupSku = await call(`/api/admin/products/${vp.body.id}/variants`, { method: "POST", json: { color: "ดำ", size: "L", sku: `e2e-${tag}-l`, priceCents: 1, stock: 1 } });
const vpd = (await call(`/api/products/${encodeURIComponent(vp.body.slug)}`)).body.product;
check(v1.status === 200 && v2.status === 200 && dupSku.status === 400, `2 variants added, duplicate SKU → ${dupSku.status}`);
check(vpd?.variants?.length === 2 && vpd.priceCents === 40000 && vpd.stock === 3, `product price/stock follow variants (฿${vpd?.priceCents / 100}, ${vpd?.stock})`);
const code = `E2E${tag}`;
const coupon = await call("/api/admin/coupons", {
  method: "POST",
  json: { code: code.toLowerCase(), description: "ลด 10%", type: "percent", value: 10, minSubtotalCents: 0, perUserLimit: 1, usageLimit: 5 },
});
check(coupon.status === 200 && coupon.body.code === code, `admin creates coupon ${coupon.body.code}`);

cookie = customerCookie;
const noOption = await call("/api/cart/items", { method: "POST", json: { productId: vp.body.id, quantity: 1 } });
check(noOption.status === 400, `product with options needs one picked → ${noOption.status}`);
await call("/api/cart/items", { method: "POST", json: { productId: vp.body.id, variantId: v2.body.id, quantity: 1 } });
const capped = await call("/api/cart/items", { method: "POST", json: { productId: vp.body.id, variantId: v2.body.id, quantity: 1 } });
check(lines(capped.body).length === 1 && lines(capped.body)[0].quantity === 1 && lines(capped.body)[0].unitPriceCents === 45000, "cart line uses the option price and its stock (1 left)");
const badCode = await call("/api/cart/coupon", { method: "POST", json: { code: "NOPE-NOPE" } });
const quote = await call("/api/cart/coupon", { method: "POST", json: { code: code.toLowerCase() } });
check(badCode.status === 400 && quote.body.discountCents === 4500, `coupon preview: bad → ${badCode.status}, 10% → ฿${quote.body.discountCents / 100}`);
const idem = `e2e-${tag}-checkout`;
const vo = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id, couponCode: code, idempotencyKey: idem } });
const voAgain = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id, couponCode: code, idempotencyKey: idem } });
check(vo.status === 200 && vo.body.discountCents === 4500 && vo.body.totalCents === 45000 + 4000 - 4500, `order total with coupon ฿${vo.body.totalCents / 100}`);
check(voAgain.status === 200 && voAgain.body.id === vo.body.id, `same idempotency key → same order #${voAgain.body.id}`);
const items = (await call(`/api/orders/${vo.body.id}`)).body.items;
check(items?.[0]?.variantName === "แดง · L" && items[0].sku === `E2E-${tag}-L`, "order line keeps option and SKU");
check((await call("/api/cart/coupon", { method: "POST", json: { code } })).status === 400, "coupon limited to once per customer");

cookie = adminCookie;
let stock = (await call(`/api/admin/products/${vp.body.id}/stock`)).body;
const heldL = stock.reserved.find((r: any) => r.variantId === v2.body.id)?.quantity ?? 0;
const vL = stock.variants.find((v: any) => v.id === v2.body.id);
check(vL?.stock === 0 && (heldL === 1 || vo.body.status !== "pending"), `stock moved to reservation (available ${vL?.stock}, reserved ${heldL})`);
for (let i = 0; i < 20; i++) {
  await sleep(700);
  stock = (await call(`/api/admin/products/${vp.body.id}/stock`)).body;
  if (stock.reserved.length === 0) break;
}
check(stock.reserved.length === 0, "payment commits the reservation");
cookie = customerCookie;
const vc = await call(`/api/orders/${vo.body.id}/cancel`, { method: "POST" });
cookie = adminCookie;
stock = (await call(`/api/admin/products/${vp.body.id}/stock`)).body;
const used = (await call("/api/admin/coupons")).body.find((c: any) => c.code === code)?.usedCount;
check(
  vc.status === 200 && stock.variants.find((v: any) => v.id === v2.body.id)?.stock === 1 && stock.movements.some((m: any) => m.reason === "cancel") && used === 0,
  `cancel returns option stock and coupon use (used ${used})`,
);
await call(`/api/admin/coupons/${coupon.body.id}`, { method: "PATCH", json: { active: false } });
await call(`/api/admin/products/${vp.body.id}`, { method: "DELETE" });

console.log("Payments, refunds, ledger");
// The coupon order above was paid, then cancelled → full refund through the (demo) gateway
cookie = customerCookie;
let vr: any;
for (let i = 0; i < 20; i++) {
  await sleep(600);
  vr = (await call(`/api/orders/${vo.body.id}`)).body;
  if (vr.refunds?.[0]?.status === "succeeded") break;
}
check(
  vr.payment?.status === "succeeded" && vr.payment.refundedCents === vo.body.totalCents && vr.refunds?.[0]?.kind === "cancel" && vr.refunds[0].status === "succeeded",
  `cancelling a paid order refunds ฿${vr.refunds?.[0]?.amountCents / 100} (${vr.refunds?.[0]?.status})`,
);
check(await mailTo(email, "คืนเงินแล้ว"), "refund email delivered");

// The delivered order's return request: admin approves half the amount and puts the goods back on sale
cookie = adminCookie;
const ro = (await call("/api/admin/orders")).body.find((x: any) => x.id === order.body.id);
check(ro?.returnStatus === "requested" && ro.payment?.status === "succeeded", "admin sees the return request and the payment");
const tooMuch = await call(`/api/admin/orders/${order.body.id}/return`, { method: "POST", json: { action: "approve", amountCents: ro.totalCents + 1 } });
check(tooMuch.status === 409, `refund above what was paid → ${tooMuch.status}`);
const stockPre = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product.stock;
const half = Math.round(ro.totalCents / 2);
const approve = await call(`/api/admin/orders/${order.body.id}/return`, {
  method: "POST",
  json: { action: "approve", amountCents: half, restock: true, note: "รับคืนและคืนเงินบางส่วน" },
});
const approveAgain = await call(`/api/admin/orders/${order.body.id}/return`, { method: "POST", json: { action: "reject" } });
check(approve.status === 200 && approve.body.restocked === 2 && approveAgain.status === 409, `approve return → ${approve.status}, restocked ${approve.body.restocked}, again → ${approveAgain.status}`);
const stockPost = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product.stock;
check(stockPost === stockPre + 2, `returned goods back in stock ${stockPre} → ${stockPost}`);
cookie = customerCookie;
let rr: any;
for (let i = 0; i < 20; i++) {
  await sleep(600);
  rr = (await call(`/api/orders/${order.body.id}`)).body;
  if (rr.refunds?.[0]?.status === "succeeded") break;
}
check(
  rr.returnStatus === "approved" && rr.returnNote && rr.refunds?.[0]?.amountCents === half && rr.payment?.refundedCents === half,
  `customer sees return approved and ฿${half / 100} refunded`,
);

cookie = adminCookie;
const refundStats = (await call("/api/admin/stats")).body;
const completedRefunds = await call("/api/admin/orders?refundStage=succeeded");
const remainingRequests = await call("/api/admin/orders?refundStage=requested");
check(
  refundStats.refundsByStage.some((row: { stage: string; count: number }) => row.stage === "succeeded" && row.count > 0) &&
    completedRefunds.body.some((item: { id: number }) => item.id === order.body.id) &&
    !remainingRequests.body.some((item: { id: number }) => item.id === order.body.id),
  "completed refund moves from customer requests to refunded orders",
);

console.log("Price changes, stock problems, late payment");
const lp = await call("/api/admin/products", {
  method: "POST",
  json: { title: "สินค้าทดสอบชำระช้า", brand: "TestBrand", description: "", bullets: [], priceCents: 30000, stock: 5, categoryId: 1, status: "active" },
});
cookie = customerCookie;
await call("/api/cart/items", { method: "POST", json: { productId: lp.body.id, quantity: 1 } });
cookie = adminCookie;
await call(`/api/admin/products/${lp.body.id}`, { method: "PATCH", json: { priceCents: 32000 } });
cookie = customerCookie;
let lc = await call("/api/cart");
const changed = lines(lc.body)[0];
check(lc.body.priceChanges === 1 && changed?.previousPriceCents === 30000 && changed.unitPriceCents === 32000, "cart flags the price change (฿300 → ฿320)");
const oldTotal = lc.body.totalCents - 2000;
const pc = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id, expectedTotalCents: oldTotal } });
check(pc.status === 409 && pc.body.code === "PRICE_CHANGED" && pc.body.quote?.totalCents === lc.body.totalCents, `checkout at the old total → ${pc.status} ${pc.body.code}`, pc.text.slice(0, 300) + JSON.stringify(lines(lc.body).map((l: any) => [l.product.title, l.issue, l.quantity, l.available])));
lc = await call("/api/cart/ack-prices", { method: "POST" });
check(lc.body.priceChanges === 0, "customer acknowledges the new price");

// Late payment A: the reservation ran out, the money came anyway, the stock is still there → reinstated
const la = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id, expectedTotalCents: lc.body.totalCents } });
await db.transaction((tx) => expireOrder(tx, la.body.id));
let lao: any = (await call(`/api/orders/${la.body.id}`)).body;
check(lao.status === "cancelled" && lao.cancelReason === "expired" && lao.payment?.status === "expired", "reservation expired → order cancelled, payment expired");
for (let i = 0; i < 20; i++) {
  await sleep(600);
  lao = (await call(`/api/orders/${la.body.id}`)).body;
  if (lao.status !== "cancelled") break;
}
const laEvents = await sqlClient<{ type: string }[]>`select e.type from payment_events e join payments p on p.id = e.payment_id where p.order_id = ${la.body.id} order by e.id`;
check(
  lao.status === "paid" && lao.cancelReason === null && lao.payment?.status === "succeeded" && laEvents.some((e) => e.type === "late_reinstated"),
  `late payment with stock left → order ${lao.status} again (${laEvents.map((e) => e.type).join(" → ")})`,
);

// Stock problems block checkout until fixed
await call("/api/cart/items", { method: "POST", json: { productId: lp.body.id, quantity: 2 } });
await sqlClient`update products set stock = 1 where id = ${lp.body.id}`;
lc = await call("/api/cart");
const shortOrder = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id } });
check(lc.body.issues === 1 && lines(lc.body)[0].issue === "short" && shortOrder.status === 409, `only 1 left for 2 in cart → flagged "short", checkout ${shortOrder.status}`);
lc = await call(`/api/cart/items/${lines(lc.body)[0].id}`, { method: "PATCH", json: { quantity: 1 } });
check(lc.body.issues === 0, "lowering the quantity clears it");

// Late payment B: expired, and meanwhile the last unit went to someone else → full refund
const lb = await call("/api/orders", { method: "POST", json: { addressId: addr.body.id } });
await db.transaction((tx) => expireOrder(tx, lb.body.id));
await sqlClient`update products set stock = 0 where id = ${lp.body.id}`;
let lbo: any;
for (let i = 0; i < 25; i++) {
  await sleep(600);
  lbo = (await call(`/api/orders/${lb.body.id}`)).body;
  if (lbo.refunds?.[0]?.status === "succeeded") break;
}
check(
  lbo.status === "cancelled" && lbo.payment?.status === "succeeded" && lbo.refunds?.[0]?.kind === "late_payment" && lbo.payment.refundedCents === lbo.totalCents,
  `late payment without stock → refunded ฿${lbo.refunds?.[0]?.amountCents / 100} (${lbo.refunds?.[0]?.kind})`,
);
check(await mailTo(email, `คืนเงินแล้ว #${lb.body.id}`), "late-payment refund email delivered");
cookie = adminCookie;
await call(`/api/admin/products/${lp.body.id}`, { method: "DELETE" });

// Ledger adds up: everything paid − refunded = platform + stores + paid out
cookie = adminCookie;
const fin = (await call("/api/admin/finance")).body;
const sum = (rows: any[], f: (r: any) => number) => rows.reduce((n, r) => n + f(r), 0);
const books = fin.platform.balance + sum(fin.storeBalances, (r) => r.balance + r.paidOut);
check(fin.paid.totalCents - fin.refunded.totalCents === books, `ledger balances: paid − refunded ฿${(fin.paid.totalCents - fin.refunded.totalCents) / 100} = books ฿${books / 100}`);
console.log("Password reset");
cookie = "";
const rEmail = `reset-${Date.now()}@example.com`;
await call("/api/auth/sign-up/email", { method: "POST", json: { email: rEmail, password: "password123", name: "ลืมรหัส" } });
cookie = "";
const forgot = await call("/api/auth/request-password-reset", { method: "POST", json: { email: rEmail, redirectTo: `${WEB}/reset-password` } });
const resetLink = linkIn(await mailTo(rEmail, "ตั้งรหัสผ่านใหม่"), "reset-password");
check(forgot.status === 200 && resetLink, "reset email delivered");
const toPage = resetLink ? await call(resetLink) : null;
const token = toPage?.location ? new URL(toPage.location, WEB).searchParams.get("token") : null;
check(toPage?.status === 302 && toPage.location?.startsWith(`${WEB}/reset-password`) && token, `reset link → ${toPage?.location?.split("?")[0]}`);
const reset = await call("/api/auth/reset-password", { method: "POST", json: { newPassword: "newpass12345", token } });
const reuse = await call("/api/auth/reset-password", { method: "POST", json: { newPassword: "another12345", token } });
cookie = "";
const oldPw = await call("/api/auth/sign-in/email", { method: "POST", json: { email: rEmail, password: "password123" } });
const newPw = await call("/api/auth/sign-in/email", { method: "POST", json: { email: rEmail, password: "newpass12345" } });
check(reset.status === 200 && reuse.status === 400 && oldPw.status === 401 && newPw.status === 200, `reset ${reset.status}, reused token ${reuse.status}, old password ${oldPw.status}, new password ${newPw.status}`);
cookie = adminCookie;

console.log("Admin: users, suspension, audit");
cookie = "";
await call("/api/auth/sign-in/email", { method: "POST", json: { email: rEmail, password: "newpass12345" } });
const victimCookie = cookie;
check((await call("/api/wishlist")).status === 200, "user is signed in before suspension");
cookie = adminCookie;
const adminId = (await call("/api/auth/get-session")).body?.user?.id;
const found = (await call(`/api/admin/users?q=${encodeURIComponent(rEmail)}`)).body;
const vid = found.items?.[0]?.id;
check(found.total === 1 && found.items[0].email === rEmail && found.items[0].bannedAt === null, "admin finds the user by email");
const selfBan = await call(`/api/admin/users/${adminId}/ban`, { method: "POST", json: {} });
const ban = await call(`/api/admin/users/${vid}/ban`, { method: "POST", json: { reason: "ทดสอบระงับบัญชี" } });
check(selfBan.status === 409 && ban.status === 200 && ban.body.bannedAt, `suspend user → ${ban.status}, suspend self → ${selfBan.status}`);
cookie = victimCookie;
const kicked = await call("/api/wishlist");
cookie = "";
const bannedLogin = await call("/api/auth/sign-in/email", { method: "POST", json: { email: rEmail, password: "newpass12345" } });
check(kicked.status === 401 && bannedLogin.status === 403, `suspended: session ends → ${kicked.status}, sign in → ${bannedLogin.status}`);
cookie = adminCookie;
const unban = await call(`/api/admin/users/${vid}/unban`, { method: "POST" });
cookie = "";
const backIn = await call("/api/auth/sign-in/email", { method: "POST", json: { email: rEmail, password: "newpass12345" } });
check(unban.status === 200 && backIn.status === 200, `restore → sign in again ${backIn.status}`);
cookie = adminCookie;
const promote = await call(`/api/admin/users/${vid}/role`, { method: "PATCH", json: { role: "admin" } });
const demote = await call(`/api/admin/users/${vid}/role`, { method: "PATCH", json: { role: "customer" } });
const selfDemote = await call(`/api/admin/users/${adminId}/role`, { method: "PATCH", json: { role: "customer" } });
check(promote.body.role === "admin" && demote.body.role === "customer" && selfDemote.status === 409, "admin grants and removes admin rights (not their own)");
const log = (await call("/api/admin/audit")).body.items as any[];
const banEntry = log.find((e) => e.action === "POST /users/:id/ban" && e.targetId === vid);
check(banEntry?.detail?.reason === "ทดสอบระงับบัญชี" && banEntry.actorEmail === "admin@brand2.local", "audit log records who suspended whom and why");
check(
  log.some((e) => e.action === "PATCH /users/:id/role" && e.targetId === vid) && !log.some((e) => e.targetId === adminId && e.action.includes("/ban")),
  "audit log skips failed attempts",
);

console.log("Reviews");
const ineligibleReview = await call(`/api/reviews/${target.id}`, { method: "POST", json: { rating: 1, title: "ทดสอบ", body: "รีวิวทดสอบ" } });
check(ineligibleReview.status === 403, "review requires a delivered purchase");
cookie = customerCookie;
const rev = await call(`/api/reviews/${target.id}`, { method: "POST", json: { rating: 1, title: "ทดสอบ", body: "รีวิวทดสอบ" } });
check(rev.status === 200 && rev.body.verifiedPurchase, "customer posts a verified review after delivery");
await sleep(1500);
const after = (await call(`/api/products/${encodeURIComponent(target.slug)}`)).body.product;
const before = detail.body.product.ratingCount;
check(after.ratingCount === before + 1, `rating recomputed:${before} → ${after.ratingCount} reviews, avg ${after.ratingAvg}`);

console.log("Web (Next.js proxy)");
const web = await fetch(`${WEB}/api/health`).catch(() => null);
check(web?.ok, "web /api rewrite → api");

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
await sqlClient.end();
process.exit(failures ? 1 : 0);
