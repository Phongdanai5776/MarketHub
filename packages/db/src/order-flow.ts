import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB } from "./index";
import { claimCoupon, releaseCoupon } from "./coupons";
import { capturePayment, createRefund, postSale } from "./finance";
import {
  couponRedemptions,
  coupons,
  ledgerEntries,
  orderItems,
  orders,
  paymentEvents,
  payments,
  sellerOrders,
  shipmentItems,
  shipments,
} from "./schema";
import { syncSoldCount } from "./sold-count";
import { commitOrderStock, RESERVATION_TTL_MS, releaseOrderStock, reserveLine, type Exec } from "./stock";

/** A transaction (it can open savepoints with .transaction) */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/* ------------------------------------------------------------------ */
/* State machines (docs/commerce-rules.md explains each move)          */
/* ------------------------------------------------------------------ */

export const ORDER_TRANSITIONS = {
  pending: ["paid", "cancelled"],
  paid: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  // Only an order cancelled because its reservation expired, and only when a late payment can still be filled
  cancelled: ["paid"],
} as const;

export const PAYMENT_TRANSITIONS = {
  pending: ["succeeded", "failed", "cancelled", "expired"],
  expired: ["succeeded"],
  succeeded: [],
  failed: [],
  cancelled: [],
} as const;

export const FULFILLMENT_TRANSITIONS = {
  unfulfilled: ["preparing", "shipped", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: ["unfulfilled"],
} as const;

export const REFUND_TRANSITIONS = { pending: ["succeeded", "failed"], succeeded: [], failed: [] } as const;
export const SHIPMENT_TRANSITIONS = { shipped: ["delivered"], delivered: [] } as const;

export function canMove<M extends Record<string, readonly string[]>>(machine: M, from: keyof M, to: string) {
  return (machine[from] as readonly string[]).includes(to);
}

/* ------------------------------------------------------------------ */
/* Payments                                                             */
/* ------------------------------------------------------------------ */

export async function paymentEvent(tx: Exec, orderId: number, type: string, detail: Record<string, unknown> = {}) {
  const [p] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.orderId, orderId));
  if (p) await tx.insert(paymentEvents).values({ paymentId: p.id, type, detail });
}

/**
 * The reservation ran out before the order was paid: cancel it, give back stock and coupon,
 * and mark the payment expired (a late charge is still accepted and handled by confirmPayment).
 */
export async function expireOrder(tx: Exec, orderId: number) {
  const [row] = await tx
    .update(orders)
    .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: "expired" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending")))
    .returning({ id: orders.id });
  if (!row) return false;
  await releaseOrderStock(tx, orderId, "expire");
  await releaseCoupon(tx, orderId);
  await tx.update(sellerOrders).set({ fulfillmentStatus: "cancelled" }).where(eq(sellerOrders.orderId, orderId));
  await tx.update(payments).set({ status: "expired" }).where(and(eq(payments.orderId, orderId), eq(payments.status, "pending")));
  await paymentEvent(tx, orderId, "expired");
  return true;
}

/** The customer cancelled before anything shipped: stock and coupon go back; parts are cancelled. */
export async function cancelOrderByCustomer(tx: Exec, orderId: number) {
  const [row] = await tx
    .update(orders)
    .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: "customer" })
    .where(and(eq(orders.id, orderId), inArray(orders.status, ["pending", "paid"])))
    .returning();
  if (!row) return null;
  await releaseOrderStock(tx, orderId, "cancel");
  await releaseCoupon(tx, orderId);
  await tx.update(sellerOrders).set({ fulfillmentStatus: "cancelled" }).where(eq(sellerOrders.orderId, orderId));
  // Unpaid: the payment is voided so the gateway never charges it
  const voided = await tx
    .update(payments)
    .set({ status: "cancelled" })
    .where(and(eq(payments.orderId, orderId), eq(payments.status, "pending")))
    .returning({ id: payments.id });
  if (voided.length) await paymentEvent(tx, orderId, "cancelled");
  return row;
}

export type ConfirmResult =
  | { result: "paid" }
  | { result: "late_reinstated" }
  | { result: "late_refunded"; refundId: number }
  | { result: "skipped" };

class NoStock extends Error {}

/**
 * The gateway says the money arrived. Normal case: the pending order becomes paid.
 * Late payment (order already expired):
 *   - every line can be reserved again → the order is reinstated as paid (coupon re-applied as charged);
 *   - otherwise → the money is parked in the platform's suspense account and refunded in full.
 */
export async function confirmPayment(tx: Tx, orderId: number): Promise<ConfirmResult> {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!order) return { result: "skipped" };
  const [payment] = await tx.select().from(payments).where(eq(payments.orderId, orderId));

  if (order.status === "pending") {
    await tx.update(orders).set({ status: "paid", paidAt: new Date() }).where(eq(orders.id, orderId));
    await commitOrderStock(tx, orderId);
    await capturePayment(tx, orderId);
    await paymentEvent(tx, orderId, "captured");
    await soldCounts(tx, orderId);
    return { result: "paid" };
  }

  const late = order.status === "cancelled" && order.cancelReason === "expired" && payment?.status === "expired";
  if (!late) return { result: "skipped" };

  // The money is real now, whatever happens to the order
  await tx
    .update(payments)
    .set({ status: "succeeded", paidAt: new Date(), providerRef: `DEMO-${orderId}` })
    .where(eq(payments.id, payment.id));
  await paymentEvent(tx, orderId, "captured_late");

  const reinstated = await tx
    .transaction(async (sp) => {
      const lines = await sp.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      const expiresAt = new Date(Date.now() + RESERVATION_TTL_MS);
      for (const l of lines) {
        if (!l.productId) throw new NoStock();
        const ok = await reserveLine(sp, { orderId, productId: l.productId, variantId: l.variantId, quantity: l.quantity }, expiresAt);
        if (!ok) throw new NoStock();
      }
      await commitOrderStock(sp, orderId);
      await sp
        .update(orders)
        .set({ status: "paid", paidAt: new Date(), cancelledAt: null, cancelReason: null })
        .where(eq(orders.id, orderId));
      await sp.update(sellerOrders).set({ fulfillmentStatus: "unfulfilled" }).where(eq(sellerOrders.orderId, orderId));
      // The customer was charged the discounted total, so the coupon use counts again (even past its limit)
      if (order.couponCode && order.discountCents > 0) {
        const [c] = await sp.select().from(coupons).where(eq(coupons.code, order.couponCode));
        if (c) {
          if (!(await claimCoupon(sp, c.id)))
            await sp.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, c.id));
          await sp
            .insert(couponRedemptions)
            .values({ couponId: c.id, orderId, userId: order.userId, discountCents: order.discountCents })
            .onConflictDoNothing();
        }
      }
      await postSale(sp, orderId);
      return true;
    })
    .catch((e) => {
      if (e instanceof NoStock) return false;
      throw e;
    });

  if (reinstated) {
    await paymentEvent(tx, orderId, "late_reinstated");
    await soldCounts(tx, orderId);
    return { result: "late_reinstated" };
  }

  // Nothing to sell any more: hold the money as owed to the customer and send it back
  await tx.insert(ledgerEntries).values({
    orderId,
    storeId: null,
    account: "suspense",
    amountCents: payment.amountCents,
    memo: "ชำระหลังหมดเวลาจอง",
  });
  const refund = await createRefund(tx, { orderId, kind: "late_payment", reason: "ชำระเงินหลังคำสั่งซื้อหมดเวลา สินค้าไม่พอ" });
  await paymentEvent(tx, orderId, "late_refunded", { refundId: refund.id });
  return { result: "late_refunded", refundId: refund.id };
}

async function soldCounts(tx: Exec, orderId: number) {
  const items = await tx.select({ productId: orderItems.productId }).from(orderItems).where(eq(orderItems.orderId, orderId));
  await syncSoldCount(tx, items.map((i) => i.productId));
}

/* ------------------------------------------------------------------ */
/* Fulfilment                                                           */
/* ------------------------------------------------------------------ */

/** Store is packing the part (only after the order is paid). */
export async function preparePart(tx: Exec, sellerOrderId: number) {
  const rows = await tx
    .update(sellerOrders)
    .set({ fulfillmentStatus: "preparing" })
    .where(and(eq(sellerOrders.id, sellerOrderId), eq(sellerOrders.fulfillmentStatus, "unfulfilled")))
    .returning({ id: sellerOrders.id });
  return rows.length > 0;
}

/**
 * The store sent its part: one shipment with all of the part's items. Sending again only
 * corrects the carrier / tracking number. Returns whether every live part of the order has shipped.
 */
export async function shipPart(tx: Exec, part: { id: number; orderId: number }, info: { carrier: string | null; trackingNumber: string | null }) {
  const [existing] = await tx.select().from(shipments).where(eq(shipments.sellerOrderId, part.id)).limit(1);
  if (existing) {
    await tx.update(shipments).set(info).where(eq(shipments.id, existing.id));
  } else {
    await createShipment(tx, part, info);
    await tx
      .update(sellerOrders)
      .set({ fulfillmentStatus: "shipped" })
      .where(and(eq(sellerOrders.id, part.id), inArray(sellerOrders.fulfillmentStatus, ["unfulfilled", "preparing"])));
  }
  const [left] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(sellerOrders)
    .where(and(eq(sellerOrders.orderId, part.orderId), inArray(sellerOrders.fulfillmentStatus, ["unfulfilled", "preparing"])));
  return { allShipped: (left?.n ?? 0) === 0, updated: !!existing };
}

async function createShipment(tx: Exec, part: { id: number; orderId: number }, info: { carrier: string | null; trackingNumber: string | null }) {
  const [s] = await tx.insert(shipments).values({ orderId: part.orderId, sellerOrderId: part.id, ...info }).returning();
  const items = await tx.select({ id: orderItems.id, quantity: orderItems.quantity }).from(orderItems).where(eq(orderItems.sellerOrderId, part.id));
  if (items.length) await tx.insert(shipmentItems).values(items.map((i) => ({ shipmentId: s!.id, orderItemId: i.id, quantity: i.quantity })));
  return s!;
}

/**
 * The order leaves (demo carrier): parts the stores have not sent yet ship without a tracking number,
 * and the order becomes shipped. Returns the order, or null when it was not paid.
 */
export async function shipOrder(tx: Exec, orderId: number) {
  const [order] = await tx
    .update(orders)
    .set({ status: "shipped", shippedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.status, "paid")))
    .returning();
  if (!order) return null;
  const open = await tx
    .select({ id: sellerOrders.id, orderId: sellerOrders.orderId })
    .from(sellerOrders)
    .where(and(eq(sellerOrders.orderId, orderId), inArray(sellerOrders.fulfillmentStatus, ["unfulfilled", "preparing"])));
  for (const p of open) {
    await createShipment(tx, p, { carrier: null, trackingNumber: null });
    await tx.update(sellerOrders).set({ fulfillmentStatus: "shipped" }).where(eq(sellerOrders.id, p.id));
  }
  return order;
}

/** Every parcel arrived. */
export async function deliverOrder(tx: Exec, orderId: number) {
  const now = new Date();
  const [order] = await tx
    .update(orders)
    .set({ status: "delivered", deliveredAt: now })
    .where(and(eq(orders.id, orderId), eq(orders.status, "shipped")))
    .returning();
  if (!order) return null;
  await tx.update(shipments).set({ status: "delivered", deliveredAt: now }).where(and(eq(shipments.orderId, orderId), eq(shipments.status, "shipped")));
  await tx
    .update(sellerOrders)
    .set({ fulfillmentStatus: "delivered" })
    .where(and(eq(sellerOrders.orderId, orderId), ne(sellerOrders.fulfillmentStatus, "cancelled")));
  return order;
}
