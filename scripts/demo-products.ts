/** Adds a MarketHub product and coupon for the local Playwright suite. */
const api = process.env.API ?? "http://localhost:4000";
const web = process.env.WEB ?? "http://localhost:3000";
const origin = { origin: web };
const signIn = await fetch(`${api}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { ...origin, "content-type": "application/json" },
  body: JSON.stringify({ email: "admin@brand2.local", password: "admin12345" }),
});
if (!signIn.ok) throw new Error(`Demo admin sign-in failed: ${signIn.status}`);
const cookie = signIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");

async function send(path: string, data?: unknown, allowConflict = false) {
  const response = await fetch(`${api}${path}`, {
    method: data === undefined ? "GET" : "POST",
    headers: { ...origin, cookie, ...(data === undefined ? {} : { "content-type": "application/json" }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok && !(allowConflict && response.status === 409))
    throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return response.json();
}

const sku = "MH-TEE-BLK-M";
const found = await send(`/api/products?q=${sku}`) as { items: { id: number; slug: string }[] };
let product = found.items[0];
if (!product) {
  const categories = await send("/api/categories") as { id: number; slug: string }[];
  const category = categories.find(({ slug }) => slug === "fashion");
  if (!category) throw new Error("Run the database seed to create product categories first");
  product = await send("/api/admin/products", {
    title: "เสื้อยืด MarketHub สำหรับทดสอบ",
    brand: "MarketHub",
    categoryId: category.id,
    description: "สินค้าตัวอย่างแบบมีตัวเลือก",
    bullets: [],
    priceCents: 19900,
    stock: 0,
    status: "active",
  }) as { id: number; slug: string };
}

const detail = await send(`/api/admin/products/${product.id}`) as { variants: { sku: string }[] };
for (const variant of [
  { color: "ดำ", size: "M", sku, priceCents: 19900, stock: 12 },
  { color: "ขาว", size: "L", sku: "MH-TEE-WHT-L", priceCents: 21900, stock: 12 },
]) {
  if (!detail.variants.some((current) => current.sku === variant.sku))
    await send(`/api/admin/products/${product.id}/variants`, variant);
}

await send("/api/admin/coupons", {
  code: "WELCOME10", description: "ลด 10%", type: "percent", value: 10,
  maxDiscountCents: 10000, minSubtotalCents: 0, perUserLimit: 1,
}, true);
console.log("MarketHub demo product and coupon are ready.");
