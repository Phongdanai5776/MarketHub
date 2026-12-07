import { and, eq, inArray, isNotNull, sql, sum } from "drizzle-orm";
import { ledgerEntries, orders, payments, refunds, sellerOrders } from "./schema";
import type { Exec } from "./stock";

/** Platform fee on each store's goods (brand2.store's own goods pay none). */
import { marketplace } from "@repo/config";
import { multiplyDivide } from "./money";

const COMMISSION_RATE_BPS = 1000;
export const COMMISSION_RATE = COMMISSION_RATE_BPS / 10_000;
export const commissionFor = (subtotalCents: number) => multiplyDivide(subtotalCents, COMMISSION_RATE_BPS, 10_000, "half-up");

/** Checkout: a pending payment for the order total. */
export async function createPayment(tx: Exec, order: { id: number; totalCents: number; paymentMethod: string | null }) {
  const [row] = await tx
    .insert(payments)
    .values({ orderId: order.id, amountCents: order.totalCents, method: order.paymentMethod as never })
    .onConflictDoNothing()
    .returning();
  return row;
}

/** Order cancelled or expired before it was paid. */
export async function cancelPendingPayment(tx: Exec, orderId: number) {
  await tx.update(payments).set({ status: "cancelled" }).where(and(eq(payments.orderId, orderId), eq(payments.status, "pending")));
}

/**
 * Gateway confirmed the charge: mark the payment and post the order to the ledger.
 * Orders from before payments existed get their payment row here.
 */
export async function capturePayment(tx: Exec, orderId: number) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return;
  await createPayment(tx, order);
  await tx
    .update(payments)
    .set({ status: "succeeded", paidAt: order.paidAt ?? new Date(), providerRef: `DEMO-${orderId}` })
    .where(eq(payments.orderId, orderId));
  await postSale(tx, orderId);
}

/**
 * Ledger entries for a paid order: each store's goods (+) and delivery fee (+), its commission
 * on goods (− store, + platform) and the coupon discount (− platform). They add up to the order total.
 * Safe to call twice.
 */
export async function postSale(tx: Exec, orderId: number) {
  const [done] = await tx
    .select({ id: ledgerEntries.id })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.orderId, orderId), eq(ledgerEntries.account, "sale")))
    .limit(1);
  if (done) return;
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return;
  const parts = await tx.select().from(sellerOrders).where(eq(sellerOrders.orderId, orderId));
  const rows: (typeof ledgerEntries.$inferInsert)[] = [];
  const covered = parts.reduce((n, p) => n + p.subtotalCents, 0);
  const shippingCovered = parts.reduce((n, p) => n + p.shippingCents, 0);
  for (const p of parts) {
    rows.push({ orderId, storeId: p.storeId, account: "sale", amountCents: p.subtotalCents, memo: p.storeName });
    // Each store keeps the delivery fee for the method it ships with (no commission on it)
    if (p.shippingCents) rows.push({ orderId, storeId: p.storeId, account: "shipping", amountCents: p.shippingCents, memo: p.shippingMethodName });
    if (p.storeId != null) {
      const fee = commissionFor(p.subtotalCents);
      if (fee) {
        rows.push({ orderId, storeId: p.storeId, account: "commission", amountCents: -fee, memo: `ค่าธรรมเนียม ${COMMISSION_RATE * 100}%` });
        rows.push({ orderId, storeId: null, account: "commission", amountCents: fee, memo: p.storeName });
      }
    }
  }
  // Orders without seller parts (should not happen) still balance: the platform keeps the goods
  if (covered !== order.subtotalCents)
    rows.push({ orderId, storeId: null, account: "sale", amountCents: order.subtotalCents - covered, memo: marketplace.name });
  // Orders from before per-store shipping: the platform collected the delivery fee
  if (order.shippingCents !== shippingCovered)
    rows.push({ orderId, storeId: null, account: "shipping", amountCents: order.shippingCents - shippingCovered });
  if (order.discountCents) rows.push({ orderId, storeId: null, account: "discount", amountCents: -order.discountCents, memo: order.couponCode });
  if (rows.length) await tx.insert(ledgerEntries).values(rows);
}

export class RefundError extends Error {
  constructor(message: string) {
    super(message);
  }
}

/** How much of the order's payment can still be refunded (0 when unpaid). */
export async function refundable(exec: Exec, orderId: number) {
  const [p] = await exec.select().from(payments).where(eq(payments.orderId, orderId));
  if (!p || p.status !== "succeeded") return { payment: p ?? null, remaining: 0 };
  return { payment: p, remaining: p.amountCents - p.refundedCents };
}

/**
 * Opens a refund (pending) and reserves the amount on the payment, so two refunds can never
 * add up to more than was paid. The worker then sends it to the gateway (processRefund).
 * amountCents omitted = everything that is left.
 */
export async function createRefund(
  tx: Exec,
  input: { orderId: number; amountCents?: number; kind: "cancel" | "return" | "late_payment"; reason?: string | null; createdBy?: string | null },
) {
  const { payment, remaining } = await refundable(tx, input.orderId);
  if (!payment || remaining <= 0) throw new RefundError("ไม่มียอดที่คืนเงินได้");
  const amount = input.amountCents ?? remaining;
  if (amount <= 0 || amount > remaining) throw new RefundError(`คืนเงินได้ไม่เกิน ฿${(remaining / 100).toFixed(2)}`);
  const [claimed] = await tx
    .update(payments)
    .set({ refundedCents: sql`${payments.refundedCents} + ${amount}` })
    .where(and(eq(payments.id, payment.id), sql`${payments.refundedCents} + ${amount} <= ${payments.amountCents}`))
    .returning({ id: payments.id });
  if (!claimed) throw new RefundError("ยอดคืนเงินเกินยอดที่ชำระ");
  const [refund] = await tx
    .insert(refunds)
    .values({
      orderId: input.orderId,
      paymentId: payment.id,
      amountCents: amount,
      kind: input.kind,
      reason: input.reason?.trim() || null,
      createdBy: input.createdBy ?? null,
    })
    .returning();
  return refund!;
}

/** Gateway confirmed the refund: mark it and take the money back from each party in the ledger. */
export async function completeRefund(tx: Exec, refundId: number) {
  const [refund] = await tx
    .update(refunds)
    .set({ status: "succeeded", processedAt: new Date(), providerRef: `DEMO-R${refundId}` })
    .where(and(eq(refunds.id, refundId), eq(refunds.status, "pending")))
    .returning();
  if (!refund) return null;
  await postRefund(tx, refund);
  return refund;
}

/**
 * Splits a refund between the parties of the order in proportion to what each one got from it
 * (store: goods − fee; platform: fees + shipping − discount). Rounding goes to the platform.
 */
async function postRefund(tx: Exec, refund: { id: number; orderId: number; amountCents: number }) {
  const shares = await tx
    .select({ storeId: ledgerEntries.storeId, net: sum(ledgerEntries.amountCents) })
    .from(ledgerEntries)
    .where(
      and(
        eq(ledgerEntries.orderId, refund.orderId),
        inArray(ledgerEntries.account, ["sale", "commission", "shipping", "discount", "suspense"]),
      ),
    )
    .groupBy(ledgerEntries.storeId);
  const total = shares.reduce((n, s) => n + Number(s.net ?? 0), 0);
  const rows: (typeof ledgerEntries.$inferInsert)[] = [];
  let given = 0;
  if (total > 0) {
    for (const s of shares) {
      if (s.storeId == null) continue;
      const part = multiplyDivide(refund.amountCents, Number(s.net ?? 0), total);
      if (part) rows.push({ orderId: refund.orderId, refundId: refund.id, storeId: s.storeId, account: "refund", amountCents: -part });
      given += part;
    }
  }
  if (refund.amountCents - given)
    rows.push({ orderId: refund.orderId, refundId: refund.id, storeId: null, account: "refund", amountCents: -(refund.amountCents - given) });
  await tx.insert(ledgerEntries).values(rows);
}

/** Balance of one store, or of the platform when storeId is null. */
export async function balanceOf(exec: Exec, storeId: number | null) {
  const [row] = await exec
    .select({ total: sum(ledgerEntries.amountCents) })
    .from(ledgerEntries)
    .where(storeId == null ? sql`${ledgerEntries.storeId} is null` : eq(ledgerEntries.storeId, storeId));
  return Number(row?.total ?? 0);
}

/** Totals per account for one store (or the platform). */
export async function accountTotals(exec: Exec, storeId: number | null) {
  const rows = await exec
    .select({ account: ledgerEntries.account, total: sum(ledgerEntries.amountCents) })
    .from(ledgerEntries)
    .where(storeId == null ? sql`${ledgerEntries.storeId} is null` : eq(ledgerEntries.storeId, storeId))
    .groupBy(ledgerEntries.account);
  const out = { sale: 0, commission: 0, shipping: 0, discount: 0, refund: 0, payout: 0, suspense: 0 };
  for (const r of rows) out[r.account] = Number(r.total ?? 0);
  return out;
}

/** Records money paid out to a store; it can never exceed the store's balance. */
export async function recordPayout(tx: Exec, storeId: number, amountCents: number, memo: string | null, createdBy: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(${7_000_000 + storeId})`);
  const balance = await balanceOf(tx, storeId);
  if (amountCents <= 0 || amountCents > balance) throw new RefundError(`จ่ายได้ไม่เกินยอดคงเหลือ ฿${(balance / 100).toFixed(2)}`);
  const [row] = await tx
    .insert(ledgerEntries)
    .values({ storeId, account: "payout", amountCents: -amountCents, memo: memo?.trim() || null, createdBy })
    .returning();
  return row!;
}

/** Orders paid before the ledger existed: payment captured + sale posted + refunds for cancelled ones. */
export async function backfillLedger(tx: Exec) {
  const paid = await tx
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(isNotNull(orders.paidAt));
  let posted = 0;
  for (const o of paid) {
    await capturePayment(tx, o.id);
    posted++;
    if (o.status === "cancelled") {
      const [already] = await tx.select({ id: refunds.id }).from(refunds).where(eq(refunds.orderId, o.id)).limit(1);
      if (already) continue;
      // The migration did not mark these as refunded; the refund does
      const r = await createRefund(tx, { orderId: o.id, kind: "cancel", reason: "ยกเลิกคำสั่งซื้อ (ย้อนหลัง)" }).catch(() => null);
      if (r) await completeRefund(tx, r.id);
    }
  }
  return { posted };
}

