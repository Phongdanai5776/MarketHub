import { and, eq, gte, ne, sql } from "drizzle-orm";
import type { DB } from "./index";
import { inventoryMovements, orderItems, productVariants, products, stockReservations } from "./schema";

/** A db or a transaction */
export type Exec = Pick<DB, "select" | "insert" | "update" | "delete" | "execute">;

/** Unpaid orders hold their stock this long, then the reservation expires and the order is cancelled. */
export const RESERVATION_TTL_MS = 15 * 60 * 1000;

/**
 * When a product has active variants its price is the lowest variant price and its stock
 * is the sum of variant stock, so listings, search filters and "in stock" keep working.
 */
export async function syncVariantTotals(exec: Exec, productId: number) {
  const [agg] = await exec
    .select({
      n: sql<number>`count(*)::int`,
      stock: sql<number>`coalesce(sum(${productVariants.stock}), 0)::int`,
      minPrice: sql<number | null>`min(${productVariants.priceCents})`,
    })
    .from(productVariants)
    .where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)));
  if (!agg || agg.n === 0) return false;
  await exec
    .update(products)
    .set({ stock: agg.stock, priceCents: Number(agg.minPrice) })
    .where(eq(products.id, productId));
  return true;
}

export async function hasActiveVariants(exec: Exec, productId: number) {
  const [row] = await exec
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)))
    .limit(1);
  return !!row;
}

/**
 * Takes `quantity` out of available stock for an order line and records the reservation.
 * Returns false (changing nothing) when there is not enough stock.
 */
export async function reserveLine(
  tx: Exec,
  line: { orderId: number; productId: number; variantId: number | null; quantity: number },
  expiresAt: Date,
) {
  const { orderId, productId, variantId, quantity } = line;
  if (variantId) {
    const ok = await tx
      .update(productVariants)
      .set({ stock: sql`${productVariants.stock} - ${quantity}` })
      .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, quantity)))
      .returning({ id: productVariants.id });
    if (ok.length === 0) return false;
    // Product total follows the variant (it is the sum of variant stock)
    await tx
      .update(products)
      .set({ stock: sql`greatest(${products.stock} - ${quantity}, 0)` })
      .where(eq(products.id, productId));
  } else {
    const ok = await tx
      .update(products)
      .set({ stock: sql`${products.stock} - ${quantity}` })
      .where(and(eq(products.id, productId), gte(products.stock, quantity)))
      .returning({ id: products.id });
    if (ok.length === 0) return false;
  }
  await tx.insert(stockReservations).values({ orderId, productId, variantId, quantity, expiresAt });
  await tx.insert(inventoryMovements).values({ productId, variantId, delta: -quantity, reason: "checkout", orderId });
  return true;
}

async function putBack(tx: Exec, productId: number, variantId: number | null, quantity: number) {
  if (variantId)
    await tx
      .update(productVariants)
      .set({ stock: sql`${productVariants.stock} + ${quantity}` })
      .where(eq(productVariants.id, variantId));
  await tx
    .update(products)
    .set({ stock: sql`${products.stock} + ${quantity}` })
    .where(eq(products.id, productId));
}

/**
 * Returns an order's stock to available (customer cancel or expired reservation).
 * Orders placed before reservations existed fall back to their order lines.
 */
export async function releaseOrderStock(tx: Exec, orderId: number, reason: "cancel" | "expire") {
  const released = await tx
    .update(stockReservations)
    .set({ status: "released", resolvedAt: new Date() })
    .where(and(eq(stockReservations.orderId, orderId), ne(stockReservations.status, "released")))
    .returning();
  const [any] = await tx
    .select({ id: stockReservations.id })
    .from(stockReservations)
    .where(eq(stockReservations.orderId, orderId))
    .limit(1);
  const lines = any
    ? released
    : await tx
        .select({ productId: orderItems.productId, variantId: orderItems.variantId, quantity: orderItems.quantity })
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));
  for (const l of lines) {
    if (!l.productId) continue;
    await putBack(tx, l.productId, l.variantId, l.quantity);
    await tx.insert(inventoryMovements).values({ productId: l.productId, variantId: l.variantId, delta: l.quantity, reason, orderId });
  }
}

/** Payment received: the reserved units are sold for good. */
export async function commitOrderStock(tx: Exec, orderId: number) {
  await tx
    .update(stockReservations)
    .set({ status: "committed", resolvedAt: new Date() })
    .where(and(eq(stockReservations.orderId, orderId), eq(stockReservations.status, "reserved")));
}

/** Records a manual stock change made in the back office (only when it actually changed). */
export async function recordAdjustment(tx: Exec, productId: number, variantId: number | null, delta: number) {
  if (delta !== 0) await tx.insert(inventoryMovements).values({ productId, variantId, delta, reason: "adjust" });
}

/** Units currently held by unpaid orders, per product (or per variant). */
export async function reservedUnits(exec: Exec, productId: number) {
  return exec
    .select({ variantId: stockReservations.variantId, quantity: sql<number>`sum(${stockReservations.quantity})::int` })
    .from(stockReservations)
    .where(and(eq(stockReservations.productId, productId), eq(stockReservations.status, "reserved")))
    .groupBy(stockReservations.variantId);
}


/** Returned goods that can be sold again go back to available stock. */
export async function restockOrder(tx: Exec, orderId: number) {
  const lines = await tx
    .select({ productId: orderItems.productId, variantId: orderItems.variantId, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  let units = 0;
  for (const l of lines) {
    if (!l.productId) continue;
    await putBack(tx, l.productId, l.variantId, l.quantity);
    await tx.insert(inventoryMovements).values({ productId: l.productId, variantId: l.variantId, delta: l.quantity, reason: "return", orderId });
    units += l.quantity;
  }
  return units;
}
