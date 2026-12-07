import { and, eq, ne, sql } from "drizzle-orm";
import { couponRedemptions, coupons, orders } from "./schema";
import type { Exec } from "./stock";

export type Coupon = typeof coupons.$inferSelect;

export const normalizeCode = (code: string) => code.trim().toUpperCase();

import { multiplyDivide } from "./money";

/** The discount a coupon gives on a subtotal (before shipping). */
export function discountFor(c: Pick<Coupon, "type" | "value" | "maxDiscountCents">, subtotalCents: number) {
  const raw = c.type === "percent" ? multiplyDivide(subtotalCents, c.value, 100) : c.value;
  const capped = c.type === "percent" && c.maxDiscountCents != null ? Math.min(raw, c.maxDiscountCents) : raw;
  return Math.max(0, Math.min(capped, subtotalCents));
}

const baht = (cents: number) => `฿${(cents / 100).toLocaleString("th-TH")}`;

export type CouponQuote = { error: string } | { coupon: Coupon; discountCents: number };

/**
 * Checks a code for this customer and subtotal. Returns the coupon and discount,
 * or a message the customer can read.
 */
export async function quoteCoupon(exec: Exec, rawCode: string, userId: string, subtotalCents: number): Promise<CouponQuote> {
  const code = normalizeCode(rawCode);
  const [c] = await exec.select().from(coupons).where(eq(coupons.code, code));
  const now = new Date();
  if (!c || !c.active) return { error: "ไม่พบโค้ดส่วนลดนี้" };
  if (c.startsAt && c.startsAt > now) return { error: "โค้ดนี้ยังไม่เริ่มใช้งาน" };
  if (c.endsAt && c.endsAt < now) return { error: "โค้ดนี้หมดอายุแล้ว" };
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return { error: "โค้ดนี้ถูกใช้ครบจำนวนแล้ว" };
  if (subtotalCents < c.minSubtotalCents) return { error: `ใช้ได้เมื่อซื้อครบ ${baht(c.minSubtotalCents)}` };
  const [mine] = await exec
    .select({ n: sql<number>`count(*)::int` })
    .from(couponRedemptions)
    .innerJoin(orders, eq(orders.id, couponRedemptions.orderId))
    .where(and(eq(couponRedemptions.couponId, c.id), eq(couponRedemptions.userId, userId), ne(orders.status, "cancelled")));
  if ((mine?.n ?? 0) >= c.perUserLimit) return { error: "คุณใช้โค้ดนี้ครบสิทธิ์แล้ว" };
  return { coupon: c, discountCents: discountFor(c, subtotalCents) };
}

/** Counts one use; false when the last use was taken by someone else in the meantime. */
export async function claimCoupon(tx: Exec, couponId: number) {
  const rows = await tx
    .update(coupons)
    .set({ usedCount: sql`${coupons.usedCount} + 1` })
    .where(and(eq(coupons.id, couponId), sql`(${coupons.usageLimit} is null or ${coupons.usedCount} < ${coupons.usageLimit})`))
    .returning({ id: coupons.id });
  return rows.length > 0;
}

/** A cancelled or expired order gives its coupon use back. */
export async function releaseCoupon(tx: Exec, orderId: number) {
  const gone = await tx.delete(couponRedemptions).where(eq(couponRedemptions.orderId, orderId)).returning();
  for (const r of gone)
    await tx
      .update(coupons)
      .set({ usedCount: sql`greatest(${coupons.usedCount} - 1, 0)` })
      .where(eq(coupons.id, r.couponId));
}
