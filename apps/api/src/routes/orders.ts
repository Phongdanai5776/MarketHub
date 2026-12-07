import {
  addresses,
  cancelOrderByCustomer,
  cartItems,
  claimCoupon,
  createPayment,
  createRefund,
  couponRedemptions,
  db,
  isMarketHubProduct,
  loadCartLines,
  memberCartId,
  orderItems,
  orders,
  paymentEvent,
  products,
  quoteLines,
  RESERVATION_TTL_MS,
  reserveLine,
  reviews,
  sellerOrders,
  stageJob,
  syncSoldCount,
  user as users,
} from "@repo/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import { demoCommerceEnabled } from "@repo/config/commerce";
import { Elysia, t } from "elysia";
import { authPlugin } from "../plugins/auth";

class CheckoutError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409,
    readonly code?: string,
    readonly quote?: unknown,
  ) {
    super(message);
  }
}

const addressBody = t.Object({
  fullName: t.String({ minLength: 1, maxLength: 120 }),
  phone: t.String({ minLength: 6, maxLength: 20 }),
  line1: t.String({ minLength: 1, maxLength: 200 }),
  line2: t.Optional(t.Nullable(t.String({ maxLength: 200 }))),
  district: t.String({ minLength: 1, maxLength: 100 }),
  province: t.String({ minLength: 1, maxLength: 100 }),
  postalCode: t.String({ pattern: "^[0-9]{5}$" }),
  isDefault: t.Optional(t.Boolean()),
});

/** Customers can ask to return a delivered order within this many ms. */
const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const orderRoutes = new Elysia({ prefix: "/api" })
  .use(authPlugin)

  /* ---------------- Addresses ---------------- */
  .guard({ auth: true, detail: { tags: ["Addresses"] } }, (app) =>
    app
      .get("/addresses", ({ user }) =>
        db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault), desc(addresses.id)),
      )
      .post(
        "/addresses",
        async ({ user, body }) => {
          return db.transaction(async (tx) => {
            const existing = await tx.select({ id: addresses.id }).from(addresses).where(eq(addresses.userId, user.id));
            const isDefault = body.isDefault ?? existing.length === 0;
            if (isDefault) await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user.id));
            const [row] = await tx.insert(addresses).values({ ...body, userId: user.id, isDefault }).returning();
            return row;
          });
        },
        { body: addressBody },
      )
      .delete(
        "/addresses/:id",
        async ({ user, params }) => {
          await db.delete(addresses).where(and(eq(addresses.id, params.id), eq(addresses.userId, user.id)));
          return { ok: true };
        },
        { params: t.Object({ id: t.Numeric() }) },
      ),
  )

  /* ---------------- Orders ---------------- */
  .guard({ auth: true, detail: { tags: ["Orders"] } }, (app) =>
    app
      .post(
        "/orders",
        async ({ user, body, status }) => {
          if (!demoCommerceEnabled(process.env))
            return status(503, { message: "ยังไม่เปิดรับชำระเงินในสภาพแวดล้อมนี้" });
          const key = body.idempotencyKey ?? null;
          const existing = async () =>
            key
              ? (await db.select().from(orders).where(and(eq(orders.userId, user.id), eq(orders.idempotencyKey, key))))[0]
              : undefined;
          // Same checkout submitted twice (double click, retry) → same order, no second charge
          const already = await existing();
          if (already) return already;

          // Read from the database, not the session cache, so a link clicked a moment ago counts
          const [me] = await db.select({ verified: users.emailVerified }).from(users).where(eq(users.id, user.id));
          if (!me?.verified) return status(403, { message: "กรุณายืนยันอีเมลก่อนสั่งซื้อ", code: "EMAIL_NOT_VERIFIED" });

          try {
            const order = await db.transaction(async (tx) => {
              const [address] = await tx
                .select()
                .from(addresses)
                .where(and(eq(addresses.id, body.addressId), eq(addresses.userId, user.id)));
              if (!address) throw new CheckoutError("ไม่พบที่อยู่จัดส่ง", 400);

              const cartId = await memberCartId(tx, user.id, false);
              const lines = cartId ? await loadCartLines(tx, cartId) : [];
              if (lines.length === 0) throw new CheckoutError("ตะกร้าสินค้าว่างเปล่า", 400);
              const bad = lines.find((l) => l.issue);
              if (bad)
                throw new CheckoutError(
                  bad.issue === "unavailable" ? `"${bad.product.title}" ไม่พร้อมจำหน่าย` : `"${bad.product.title}" มีสินค้าไม่เพียงพอ`,
                  409,
                );

              // Same rules as the cart and checkout pages (packages/db/src/pricing.ts)
              const quote = await quoteLines(tx, lines, { userId: user.id, couponCode: body.couponCode, shipping: body.shipping });
              if (body.couponCode?.trim() && !quote.coupon) throw new CheckoutError(quote.couponError ?? "ไม่พบโค้ดส่วนลดนี้", 400);
              if (quote.groups.some((g) => !g.method)) throw new CheckoutError("ร้านนี้ยังไม่มีวิธีจัดส่ง", 409);
              // The customer agreed to a total; if anything moved since, show them the new one first
              if (body.expectedTotalCents != null && body.expectedTotalCents !== quote.totalCents)
                throw new CheckoutError("ราคาหรือค่าส่งเปลี่ยนแปลง กรุณาตรวจสอบยอดใหม่", 409, "PRICE_CHANGED", quote);
              const { id: _id, userId: _u, isDefault: _d, createdAt: _c, ...shippingAddress } = address;

              const [created] = await tx
                .insert(orders)
                .values({
                  userId: user.id,
                  subtotalCents: quote.subtotalCents,
                  shippingCents: quote.shippingCents,
                  discountCents: quote.discountCents,
                  taxCents: quote.taxCents,
                  couponCode: quote.coupon?.code ?? null,
                  totalCents: quote.totalCents,
                  shippingAddress,
                  paymentMethod: body.paymentMethod ?? "card",
                  idempotencyKey: key,
                })
                .returning();

              // Hold the stock until payment; unpaid orders release it when the reservation expires
              const expiresAt = new Date(Date.now() + RESERVATION_TTL_MS);
              for (const l of lines) {
                const ok = await reserveLine(
                  tx,
                  { orderId: created!.id, productId: l.product.id, variantId: l.variant?.id ?? null, quantity: l.quantity },
                  expiresAt,
                );
                if (!ok) throw new CheckoutError(`"${l.product.title}${l.variant ? ` (${l.variant.name})` : ""}" มีสินค้าไม่เพียงพอ`, 409);
              }

              if (quote.coupon) {
                if (!(await claimCoupon(tx, quote.coupon.id))) throw new CheckoutError("โค้ดนี้ถูกใช้ครบจำนวนแล้ว", 409);
                await tx
                  .insert(couponRedemptions)
                  .values({ couponId: quote.coupon.id, orderId: created!.id, userId: user.id, discountCents: quote.discountCents });
              }

              // One seller order per store with its own delivery, discount share and VAT
              const parts = await tx
                .insert(sellerOrders)
                .values(
                  quote.groups.map((g) => ({
                    orderId: created!.id,
                    storeId: g.storeId,
                    storeName: g.storeName,
                    subtotalCents: g.subtotalCents,
                    shippingMethodId: g.method!.id,
                    shippingMethodName: g.method!.name,
                    shippingCents: g.shippingCents,
                    discountCents: g.discountCents,
                    taxCents: g.taxCents,
                  })),
                )
                .returning({ id: sellerOrders.id, storeId: sellerOrders.storeId });
              const partFor = new Map(parts.map((p) => [p.storeId, p.id]));

              await tx.insert(orderItems).values(
                lines.map((l) => ({
                  orderId: created!.id,
                  sellerOrderId: partFor.get(l.storeId)!,
                  productId: l.product.id,
                  variantId: l.variant?.id ?? null,
                  variantName: l.variant?.name ?? null,
                  sku: l.variant?.sku ?? null,
                  title: l.product.title,
                  slug: l.product.slug,
                  imageUrl: l.product.imageUrl,
                  priceCents: l.unitPriceCents,
                  quantity: l.quantity,
                })),
              );
              await createPayment(tx, created!);
              await paymentEvent(tx, created!.id, "created", { amountCents: created!.totalCents });
              await tx.delete(cartItems).where(eq(cartItems.cartId, cartId!));
              await stageJob(tx, { queue: "orders", name: "process-payment", data: { orderId: created!.id }, delay: 3_000 });
              await stageJob(tx, {
                queue: "emails",
                name: "order-confirmation",
                data: {
                  type: "order-confirmation", to: user.email, name: user.name,
                  orderId: created!.id, totalCents: created!.totalCents,
                },
              });
              return created!;
            });
            return order;
          } catch (err) {
            if (err instanceof CheckoutError) return status(err.status, { message: err.message, code: err.code, quote: err.quote });
            // Two requests with the same key raced: the loser returns the winner's order
            const raced = await existing();
            if (raced) return raced;
            throw err;
          }
        },
        {
          body: t.Object({
            addressId: t.Integer(),
            paymentMethod: t.Optional(t.UnionEnum(["card", "promptpay", "banking", "cod"])),
            couponCode: t.Optional(t.String({ maxLength: 40 })),
            /** storeKey ("0" = brand2.store) → shipping method id */
            shipping: t.Optional(t.Record(t.String(), t.Integer())),
            /** Total shown to the customer; a different server total → 409 PRICE_CHANGED with the new quote */
            expectedTotalCents: t.Optional(t.Integer()),
            idempotencyKey: t.Optional(t.String({ minLength: 8, maxLength: 80 })),
          }),
        },
      )

      .get("/orders", ({ user }) =>
        db.query.orders.findMany({
          where: eq(orders.userId, user.id),
          with: { items: true },
          orderBy: desc(orders.createdAt),
          limit: 50,
        }),
      )

      .get(
        "/orders/:id",
        async ({ user, params, status }) => {
          const order = await db.query.orders.findFirst({
            where: and(eq(orders.id, params.id), eq(orders.userId, user.id)),
            with: {
              items: true,
              sellerOrders: { with: { shipments: true } },
              payment: true,
              refunds: { orderBy: (r, { asc }) => asc(r.createdAt) },
            },
          });
          if (!order) return status(404, { message: "Order not found" });

          const productIds = [...new Set(order.items.flatMap((item) => item.productId == null ? [] : [item.productId]))];
          const reviewProducts = order.status === "delivered" && productIds.length > 0
            ? await db
                .select({
                  productId: products.id,
                  review: { rating: reviews.rating, title: reviews.title, body: reviews.body },
                })
                .from(products)
                .leftJoin(reviews, and(eq(reviews.productId, products.id), eq(reviews.userId, user.id)))
                .where(and(inArray(products.id, productIds), eq(products.status, "active"), isMarketHubProduct))
            : [];

          return { ...order, reviewProducts };
        },
        { params: t.Object({ id: t.Numeric() }) },
      )

      .post(
        "/orders/:id/return",
        async ({ user, params, body, status }) => {
          const [order] = await db
            .select({ status: orders.status, deliveredAt: orders.deliveredAt, returnRequestedAt: orders.returnRequestedAt })
            .from(orders)
            .where(and(eq(orders.id, params.id), eq(orders.userId, user.id)));
          if (!order) return status(404, { message: "Order not found" });
          if (order.status !== "delivered" || !order.deliveredAt) return status(409, { message: "คืนสินค้าได้เมื่อจัดส่งสำเร็จแล้วเท่านั้น" });
          if (order.returnRequestedAt) return status(409, { message: "ส่งคำขอคืนสินค้าไปแล้ว" });
          if (Date.now() - order.deliveredAt.getTime() > RETURN_WINDOW_MS) return status(409, { message: "เลยกำหนดคืนสินค้า 7 วันแล้ว" });
          const [updated] = await db
            .update(orders)
            .set({ returnRequestedAt: new Date(), returnReason: body.reason?.trim() || null, returnStatus: "requested" })
            .where(and(eq(orders.id, params.id), eq(orders.userId, user.id)))
            .returning();
          return updated;
        },
        { params: t.Object({ id: t.Numeric() }), body: t.Object({ reason: t.Optional(t.String({ maxLength: 500 })) }) },
      )

      .post(
        "/orders/:id/cancel",
        async ({ user, params, status }) => {
          const result = await db.transaction(async (tx) => {
            const [mine] = await tx
              .select({ id: orders.id })
              .from(orders)
              .where(and(eq(orders.id, params.id), eq(orders.userId, user.id)))
              .for("update");
            if (!mine) return null;
            // Once a store has sent its parcel the order can only be returned, not cancelled
            const [sent] = await tx
              .select({ id: sellerOrders.id })
              .from(sellerOrders)
              .where(and(eq(sellerOrders.orderId, mine.id), inArray(sellerOrders.fulfillmentStatus, ["shipped", "delivered"])))
              .limit(1);
            if (sent) return null;
            const order = await cancelOrderByCustomer(tx, mine.id);
            if (!order) return null;
            const items = await tx.select({ productId: orderItems.productId }).from(orderItems).where(eq(orderItems.orderId, order.id));
            // A cancelled paid order no longer counts as sold
            await syncSoldCount(tx, items.map((i) => i.productId));
            // Paid → full refund through the gateway; unpaid → nothing was charged
            const refund = order.paidAt
              ? await createRefund(tx, { orderId: order.id, kind: "cancel", reason: "ลูกค้ายกเลิกคำสั่งซื้อ", createdBy: user.id })
              : null;
            if (refund) {
              await paymentEvent(tx, order.id, "refund_requested", { refundId: refund.id, amountCents: refund.amountCents });
              await stageJob(tx, { queue: "orders", name: "process-refund", data: { orderId: order.id, refundId: refund.id }, delay: 2_000 });
            }
            await stageJob(tx, {
              queue: "emails", name: "order-cancelled",
              data: { type: "order-cancelled", to: user.email, name: user.name, orderId: order.id, refund: !!refund },
            });
            return order;
          });
          if (!result) return status(409, { message: "ไม่สามารถยกเลิกคำสั่งซื้อนี้ได้" });
          return result;
        },
        { params: t.Object({ id: t.Numeric() }) },
      ),
  );
