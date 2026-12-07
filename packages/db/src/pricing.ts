import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { marketplace } from "@repo/config";
import { multiplyDivide } from "./money";
import { quoteCoupon } from "./coupons";
import { cartItems, products, productVariants, shippingMethods, stores } from "./schema";
import type { Exec } from "./stock";

/**
 * Money rules (all amounts are integer satang, 1 THB = 100; no floating point):
 *
 *   1. Line      = unit price × quantity. Prices are VAT-inclusive.
 *   2. Store     = sum of the store's lines (one group per store; storeId null = brand2.store's own goods).
 *   3. Shipping  = the method the customer picked for that store: its fee, or 0 when the store's
 *                  subtotal (before any discount) reaches the method's free-over amount.
 *   4. Coupon    = on the whole order's goods subtotal (shipping excluded), percent rounded DOWN,
 *                  capped by the coupon's maximum and by the subtotal. The platform pays for it.
 *   5. Allocation: the discount is split over the stores in proportion to their subtotals,
 *                  each share rounded DOWN; the leftover satang go to the store with the largest
 *                  subtotal (the first one when tied). Shares always add up to the discount.
 *   6. Total     = Σ (store subtotal + store shipping) − discount.
 *   7. VAT 7 %   = included, per store: round half up of (subtotal + shipping − discount share) × 7 / 107.
 *                  The order's VAT is the sum of the stores' VAT.
 */
export const VAT_RATE_BPS = 700;

/** VAT contained in a VAT-inclusive amount, rounded half up to the satang. */
export const vatIncluded = (grossCents: number) =>
  multiplyDivide(Math.max(0, grossCents), VAT_RATE_BPS, 10_000 + VAT_RATE_BPS, "half-up");

/** Splits `amount` over `weights` (rule 5). */
export function allocate(amount: number, weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (amount <= 0 || total <= 0) return weights.map(() => 0);
  const shares = weights.map((w) => multiplyDivide(amount, w, total));
  const largest = weights.indexOf(Math.max(...weights));
  shares[largest]! += amount - shares.reduce((a, b) => a + b, 0);
  return shares;
}

export type ShippingMethod = typeof shippingMethods.$inferSelect;

export const shippingCharge = (m: Pick<ShippingMethod, "feeCents" | "freeOverCents">, subtotalCents: number) =>
  m.freeOverCents != null && subtotalCents >= m.freeOverCents ? 0 : m.feeCents;

/** Legacy seller inventory remains available for reporting, but cannot be purchased. */
export const isMarketHubProduct = sql<boolean>`(${products.storeId} is null)`;

export type LineIssue = "unavailable" | "out_of_stock" | "short";

/** A cart's lines with today's price, stock and anything that stops them from being bought. */
export async function loadCartLines(exec: Exec, cartId: string) {
  const rows = await exec
    .select({
      id: cartItems.id,
      quantity: cartItems.quantity,
      seenPriceCents: cartItems.seenPriceCents,
      productId: products.id,
      slug: products.slug,
      title: products.title,
      brand: products.brand,
      imageUrl: products.imageUrl,
      productPrice: products.priceCents,
      productStock: products.stock,
      ratingAvg: products.ratingAvg,
      ratingCount: products.ratingCount,
      soldCount: products.soldCount,
      status: products.status,
      open: isMarketHubProduct,
      storeId: products.storeId,
      storeName: stores.name,
      storeSlug: stores.slug,
      variantId: productVariants.id,
      variantActive: productVariants.active,
      variantPrice: productVariants.priceCents,
      variantStock: productVariants.stock,
      sku: productVariants.sku,
      color: productVariants.color,
      size: productVariants.size,
    })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .leftJoin(stores, eq(stores.id, products.storeId))
    .leftJoin(productVariants, eq(productVariants.id, cartItems.variantId))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.createdAt), asc(cartItems.id));

  return rows.map((r) => {
    const unitPriceCents = r.variantPrice ?? r.productPrice;
    const available = Math.max(0, r.variantId ? (r.variantStock ?? 0) : r.productStock);
    const issue: LineIssue | null =
      r.status !== "active" || !r.open || r.variantActive === false
        ? "unavailable"
        : available === 0
          ? "out_of_stock"
          : r.quantity > available
            ? "short"
            : null;
    return {
      id: r.id,
      quantity: r.quantity,
      product: {
        id: r.productId,
        slug: r.slug,
        title: r.title,
        brand: r.brand,
        imageUrl: r.imageUrl,
        priceCents: r.productPrice,
        stock: r.productStock,
        ratingAvg: r.ratingAvg,
        ratingCount: r.ratingCount,
        soldCount: r.soldCount,
      },
      variant: r.variantId
        ? { id: r.variantId, sku: r.sku!, color: r.color, size: r.size, priceCents: unitPriceCents, stock: available, name: [r.color, r.size].filter(Boolean).join(" · ") }
        : null,
      storeId: r.storeId,
      storeName: r.storeName ?? marketplace.name,
      storeSlug: r.storeSlug,
      unitPriceCents,
      /** Set when the price changed since the customer last saw it */
      previousPriceCents: r.seenPriceCents !== unitPriceCents ? r.seenPriceCents : null,
      available,
      issue,
    };
  });
}

export type CartLine = Awaited<ReturnType<typeof loadCartLines>>[number];

export const storeKey = (storeId: number | null) => String(storeId ?? 0);

/** Each store's delivery options: its own active methods, or the platform defaults when it has none. */
export async function shippingOptionsFor(exec: Exec, storeIds: (number | null)[]) {
  const ids = [...new Set(storeIds.filter((s): s is number => s != null))];
  const rows = await exec
    .select()
    .from(shippingMethods)
    .where(and(eq(shippingMethods.active, true), ids.length ? or(isNull(shippingMethods.storeId), inArray(shippingMethods.storeId, ids)) : isNull(shippingMethods.storeId)))
    .orderBy(asc(shippingMethods.position), asc(shippingMethods.id));
  const platform = rows.filter((m) => m.storeId == null);
  const out = new Map<string, ShippingMethod[]>();
  for (const s of storeIds) {
    const own = s == null ? [] : rows.filter((m) => m.storeId === s);
    out.set(storeKey(s), own.length ? own : platform);
  }
  return out;
}

export type QuoteInput = {
  /** Needed for a coupon (per-customer limits); guests get no coupon */
  userId?: string | null;
  couponCode?: string | null;
  /** storeKey → chosen shipping method id; missing or unknown = the store's first option */
  shipping?: Record<string, number>;
};

/** Prices a set of cart lines by the rules above. The server's answer is the only one that counts. */
export async function quoteLines(exec: Exec, lines: CartLine[], input: QuoteInput = {}) {
  const order: string[] = [];
  const byStore = new Map<string, CartLine[]>();
  for (const l of lines) {
    const k = storeKey(l.storeId);
    if (!byStore.has(k)) order.push(k);
    byStore.set(k, [...(byStore.get(k) ?? []), l]);
  }
  const options = await shippingOptionsFor(exec, order.map((k) => byStore.get(k)![0]!.storeId));

  const groups = order.map((k) => {
    const items = byStore.get(k)!;
    const subtotalCents = items.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0);
    const opts = (options.get(k) ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      feeCents: m.feeCents,
      freeOverCents: m.freeOverCents,
      minDays: m.minDays,
      maxDays: m.maxDays,
      chargeCents: shippingCharge(m, subtotalCents),
    }));
    const picked = input.shipping?.[k];
    const method = opts.find((o) => o.id === picked) ?? opts[0] ?? null;
    return {
      key: k,
      storeId: items[0]!.storeId,
      storeName: items[0]!.storeName,
      storeSlug: items[0]!.storeSlug,
      items,
      subtotalCents,
      options: opts,
      method,
      shippingCents: method?.chargeCents ?? 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    };
  });

  const subtotalCents = groups.reduce((s, g) => s + g.subtotalCents, 0);
  let coupon: { id: number; code: string; description: string; discountCents: number } | null = null;
  let couponError: string | null = null;
  if (input.couponCode?.trim()) {
    if (!input.userId) couponError = "กรุณาเข้าสู่ระบบเพื่อใช้โค้ดส่วนลด";
    else {
      const q = await quoteCoupon(exec, input.couponCode, input.userId, subtotalCents);
      if ("error" in q) couponError = q.error;
      else coupon = { id: q.coupon.id, code: q.coupon.code, description: q.coupon.description, discountCents: q.discountCents };
    }
  }
  const discountCents = coupon?.discountCents ?? 0;
  const shares = allocate(discountCents, groups.map((g) => g.subtotalCents));
  groups.forEach((g, i) => {
    g.discountCents = shares[i]!;
    g.totalCents = g.subtotalCents + g.shippingCents - g.discountCents;
    g.taxCents = vatIncluded(g.totalCents);
  });

  const shippingCents = groups.reduce((s, g) => s + g.shippingCents, 0);
  return {
    groups,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotalCents,
    shippingCents,
    discountCents,
    taxCents: groups.reduce((s, g) => s + g.taxCents, 0),
    totalCents: subtotalCents + shippingCents - discountCents,
    coupon,
    couponError,
    /** Lines that cannot be bought as they are (checkout is blocked until they are fixed) */
    issues: lines.filter((l) => l.issue).length,
    priceChanges: lines.filter((l) => l.previousPriceCents != null).length,
  };
}

export type Quote = Awaited<ReturnType<typeof quoteLines>>;
