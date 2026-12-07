import { db, deleteStaleGuestCarts, expireOrder, orders, stockReservations } from "@repo/db";
import type { Job } from "bullmq";
import { and, eq, exists, lt, notExists, or, sql } from "drizzle-orm";

/** Orders from before reservations existed are cancelled after this long, as before. */
const LEGACY_PENDING_MS = 60 * 60 * 1000;

/**
 * Cancels unpaid orders whose stock reservation has expired (15 min), returns the
 * stock and the coupon use (a payment that still arrives is handled by confirmPayment).
 * Also deletes guest carts untouched for 30 days. Runs every minute.
 */
export async function processMaintenance(job: Job) {
  if (job.name !== "cancel-stale-orders") return;
  const now = new Date();
  const expired = exists(
    db
      .select({ one: sql`1` })
      .from(stockReservations)
      .where(and(eq(stockReservations.orderId, orders.id), eq(stockReservations.status, "reserved"), lt(stockReservations.expiresAt, now))),
  );
  const legacy = and(
    notExists(db.select({ one: sql`1` }).from(stockReservations).where(eq(stockReservations.orderId, orders.id))),
    lt(orders.createdAt, new Date(now.getTime() - LEGACY_PENDING_MS)),
  );

  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending"), or(expired, legacy)));

  let cancelled = 0;
  for (const { id } of stale) {
    // Re-checked inside: payment may have landed in the meantime
    const done = await db.transaction((tx) => expireOrder(tx, id));
    if (done) cancelled++;
  }
  const guestCarts = await deleteStaleGuestCarts(db);
  return { cancelled, guestCarts };
}
