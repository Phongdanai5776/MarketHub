import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/store/auto-refresh";
import { CancelOrderButton } from "@/components/store/cancel-order-button";
import { ReturnOrderButton } from "@/components/store/return-order-button";
import { OrderStatusBadge, OrderTimeline } from "@/components/store/order-status";
import { OrderProductReview } from "@/components/store/order-product-review";
import { ProductImage } from "@/components/store/product-card";
import { requireSession, serverApiOr404 } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import { PAYMENT_METHODS } from "@/lib/payment";
import type { Order } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("orders");
  return { title: t("order.title") };
}

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ placed?: string }>;
}) {
  const { id } = await params;
  const { placed } = await searchParams;
  await requireSession(`/orders/${id}`);
  const [order, { t, formatBaht, formatDate }] = await Promise.all([serverApiOr404<Order>(`/api/orders/${id}`), getI18n("orders")]);
  // Older orders (before the choice existed) have no payment method
  const method = PAYMENT_METHODS.find((m) => m.id === order.paymentMethod);
  const refunds = order.refunds ?? [];
  // Keep refreshing while the order moves along or a refund is still with the gateway
  const live = (order.status !== "delivered" && order.status !== "cancelled") || refunds.some((r) => r.status === "pending");
  const a = order.shippingAddress;
  // Items grouped by the store that ships them (older orders may have no parts)
  const parts = order.sellerOrders?.length ? order.sellerOrders : [null];
  const reviewProducts = new Map(order.reviewProducts?.map((product) => [product.productId, product]));
  const firstLineForProduct = new Map<number, number>();
  for (const item of order.items) {
    if (item.productId !== null && !firstLineForProduct.has(item.productId)) firstLineForProduct.set(item.productId, item.id);
  }
  // Returns: within 7 days of delivery, once per order (same rule as the API)
  const canReturn =
    order.status === "delivered" &&
    !order.returnRequestedAt &&
    !!order.deliveredAt &&
    Date.now() - new Date(order.deliveredAt).getTime() <= 7 * 24 * 60 * 60 * 1000;

  return (
    <div className="mx-auto max-w-4xl p-5">
      {live && <AutoRefresh intervalMs={5000} />}
      {placed && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-success/40 bg-white p-4">
          <CheckCircle2 className="size-6 text-success" />
          <div>
            <p className="text-lg font-bold text-success">{t("order.placedTitle")}</p>
            <p className="text-sm">{t("order.placedText")}</p>
          </div>
        </div>
      )}
      <nav className="mb-2 text-sm">
        <Link href="/orders" className="link">{t("orders.title")}</Link> › <span className="text-link-hover">#{String(order.id).padStart(8, "0")}</span>
      </nav>
      <h1 className="mb-1 text-3xl font-medium">{t("order.title")}</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        {t("order.placedOn", {
          date: formatDate(order.createdAt, { dateStyle: "long", timeStyle: "short" }),
          id: String(order.id).padStart(8, "0"),
        })}
      </p>

      <div className="mb-4 grid gap-6 rounded-lg border bg-white p-5 text-sm sm:grid-cols-3">
        <div>
          <h3 className="mb-1 font-bold">{t("order.shippingAddress")}</h3>
          <p>{a.fullName}<br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.district} {a.province} {a.postalCode}<br />{t("order.phone", { phone: a.phone })}</p>
        </div>
        <div>
          <h3 className="mb-1 font-bold">{t("order.paymentMethod")}</h3>
          <p>{method ? t(`payment.${method.id}`) : t("payment.online")}</p>
          {order.paidAt ? (
            <p className="mt-1 flex items-center gap-1 font-bold text-success">
              <CheckCircle2 className="size-4" /> {t("order.paid")}
            </p>
          ) : order.status === "pending" ? (
            <p className="mt-1 text-muted-foreground">{t("order.awaitingPayment")}</p>
          ) : null}
          {order.paidAt && (
            <p className="text-xs text-muted-foreground">
              {formatDate(order.paidAt, { dateStyle: "medium", timeStyle: "short" })}
              {order.payment?.providerRef && <> · {t("order.reference", { ref: order.payment.providerRef })}</>}
            </p>
          )}
          {order.status === "cancelled" && !order.paidAt && <p className="mt-1 text-muted-foreground">{t("order.notCharged")}</p>}
          {order.status === "cancelled" && order.cancelReason === "expired" && <p className="mt-1 text-xs text-muted-foreground">{t("order.expired")}</p>}
          {refunds.map((r) => (
            <p key={r.id} className={`mt-2 ${r.status === "succeeded" ? "text-success" : "text-muted-foreground"}`}>
              <b>{t(`refund.${r.status}`)} {formatBaht(r.amountCents)}</b>
              <span className="block text-xs">
                {t(`refundKind.${r.kind}`)} · {formatDate(r.processedAt ?? r.createdAt, { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </p>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="mb-1 font-bold">{t("order.summary")}</h3>
          <div className="flex justify-between"><span>{t("order.items")}</span><span>{formatBaht(order.subtotalCents)}</span></div>
          <div className="flex justify-between"><span>{t("order.shipping")}</span><span>{order.shippingCents ? formatBaht(order.shippingCents) : t("order.free")}</span></div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-success"><span>{t("order.discount", { code: order.couponCode ?? "" })}</span><span>−{formatBaht(order.discountCents)}</span></div>
          )}
          <div className="flex justify-between font-bold"><span>{t("order.total")}</span><span>{formatBaht(order.totalCents)}</span></div>
          {order.taxCents > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground"><span>{t("order.vat")}</span><span>{formatBaht(order.taxCents)}</span></div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5 rounded-lg border bg-white p-5">
        <div className="flex items-center justify-between">
          <OrderStatusBadge order={order} />
          {(order.status === "pending" || order.status === "paid") &&
            !order.sellerOrders?.some((p) => p.fulfillmentStatus === "shipped" || p.fulfillmentStatus === "delivered") && <CancelOrderButton orderId={order.id} />}
          {canReturn && <ReturnOrderButton orderId={order.id} />}
        </div>
        {order.returnRequestedAt && (
          <div
            className={`rounded-md border p-3 text-sm ${
              order.returnStatus === "approved"
                ? "border-success/40 bg-success/5"
                : order.returnStatus === "rejected"
                  ? "border-deal/40 bg-deal/5"
                  : "border-[#fbd8b4] bg-[#fcf5ee]"
            }`}
          >
            <p className="font-bold">
              {order.returnStatus === "approved"
                ? t("order.return.approved")
                : order.returnStatus === "rejected"
                  ? t("order.return.rejected")
                  : t("order.return.requested")}
              {" · "}
              {formatDate(order.returnResolvedAt ?? order.returnRequestedAt, { dateStyle: "medium", timeStyle: "short" })}
            </p>
            {order.returnReason && <p>{t("order.return.reason", { reason: order.returnReason })}</p>}
            {order.returnNote && <p>{t("order.return.note", { note: order.returnNote })}</p>}
            {order.returnStatus === "requested" && <p className="text-muted-foreground">{t("order.return.reviewing")}</p>}
            {order.returnStatus === "approved" && <p className="text-muted-foreground">{t("order.return.refundShown")}</p>}
          </div>
        )}
        <OrderTimeline order={order} />
        {parts.map((part) => (
          <div key={part?.id ?? 0} className="flex flex-col gap-4 border-t pt-4">
            {part && (
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span>
                  {t("order.shipsFrom")}{" "}
                  <b>{part.storeName}</b>
                </span>
                <span className="flex flex-col items-end text-right" data-testid="part-status">
                  <span className={part.fulfillmentStatus === "shipped" || part.fulfillmentStatus === "delivered" ? "font-bold text-success" : "text-muted-foreground"}>
                    {t(`fulfillment.${part.fulfillmentStatus}`)}
                    {part.shippingMethodName && <> · {t("order.delivery", { method: part.shippingMethodName })}</>}
                  </span>
                  {part.shipments?.map((s) =>
                    s.trackingNumber ? (
                      <span key={s.id} className="font-bold text-success">{s.carrier} · {t("order.tracking", { number: s.trackingNumber })}</span>
                    ) : null,
                  )}
                </span>
              </div>
            )}
            {order.items
              .filter((i) => !part || i.sellerOrderId === part.id)
              .map((i) => {
                const reviewProduct = i.productId !== null && firstLineForProduct.get(i.productId) === i.id
                  ? reviewProducts.get(i.productId)
                  : undefined;
                return (
                  <div key={i.id} className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
                    <div className="size-24 shrink-0 bg-[#f7f7f7] p-1"><ProductImage src={i.imageUrl} alt={i.title} /></div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                      {part?.storeId != null || i.productId == null
                        ? <span>{i.title}</span>
                        : <Link href={`/dp/${i.slug}`} className="link">{i.title}</Link>}
                      {i.variantName && <span>{t("order.option", { name: i.variantName })}</span>}
                      <span className="font-bold text-deal">{formatBaht(i.priceCents)}</span>
                      <span>{t("order.quantity", { count: i.quantity })}</span>
                    </div>
                    {reviewProduct && <OrderProductReview productId={reviewProduct.productId} title={i.title} review={reviewProduct.review} />}
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
