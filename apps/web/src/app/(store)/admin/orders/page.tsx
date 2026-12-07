import Link from "next/link";
import { AdvanceOrderButton } from "@/components/admin/advance-order-button";
import { ReturnActions } from "@/components/admin/finance-actions";
import { statusLabel } from "@/components/store/order-status";
import { serverApi } from "@/lib/api";
import { fulfillmentLabel, orderRefundStageLabels, paymentLabel, paymentStatusLabel, refundKindLabel, refundStatusLabel, type OrderRefundStage } from "@/lib/payment";
import type { Order } from "@/lib/types";
import { formatBaht, formatDate } from "@/lib/utils";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ refundStage?: string | string[] }> }) {
  const { refundStage } = await searchParams;
  const stage = typeof refundStage === "string" && Object.hasOwn(orderRefundStageLabels, refundStage)
    ? refundStage as OrderRefundStage
    : null;
  const orders = await serverApi<Order[]>(stage ? `/api/admin/orders?refundStage=${stage}` : "/api/admin/orders");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-medium">{stage ? orderRefundStageLabels[stage] : "คำสั่งซื้อล่าสุด"}</h1>
        {stage && <Link className="link text-sm" href="/admin/orders">ดูคำสั่งซื้อทั้งหมด</Link>}
      </div>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr><th className="p-3">#</th><th>ลูกค้า</th><th>วันที่</th><th>รายการ</th><th>ที่อยู่จัดส่ง</th><th>ยอดรวม</th><th>ชำระเงิน</th><th>สถานะ</th><th /></tr>
          </thead>
          <tbody>
            {orders.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">ไม่มีคำสั่งซื้อในสถานะนี้</td></tr>}
            {orders.map((o) => (
              <tr key={o.id} className="border-t">
                <td className="p-3 font-mono">{o.id}</td>
                <td>{o.user?.name}<br /><span className="text-xs text-muted-foreground">{o.user?.email}</span></td>
                <td className="whitespace-nowrap pr-3">{formatDate(o.createdAt, { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="py-2 pr-3">
                  {(o.sellerOrders?.length ? o.sellerOrders : [null]).map((part) => (
                    <div key={part?.id ?? 0} className="mb-1">
                      {o.sellerOrders && o.sellerOrders.length > 1 && <span className="text-xs font-bold">{part?.storeName}</span>}
                      {o.items
                        .filter((i) => !part || i.sellerOrderId === part.id)
                        .map((i) => (
                          <Link key={i.id} href={`/dp/${i.slug}`} className="link line-clamp-1 max-w-xs">{i.quantity}× {i.title}{i.variantName ? ` (${i.variantName})` : ""}</Link>
                        ))}
                      {part && (
                        <span className="block text-xs text-muted-foreground">
                          {part.shippingMethodName ?? "-"} · {fulfillmentLabel[part.fulfillmentStatus]}
                          {part.shipments?.filter((s) => s.trackingNumber).map((s) => (
                            <span key={s.id} className="block text-success">{s.carrier} {s.trackingNumber}</span>
                          ))}
                        </span>
                      )}
                    </div>
                  ))}
                </td>
                <td className="min-w-48 max-w-64 py-2 pr-3 text-xs leading-relaxed">
                  <b className="text-sm">{o.shippingAddress.fullName}</b> · {o.shippingAddress.phone}
                  <br />
                  {[o.shippingAddress.line1, o.shippingAddress.line2, o.shippingAddress.district, o.shippingAddress.province, o.shippingAddress.postalCode]
                    .filter(Boolean)
                    .join(" ")}
                </td>
                <td className="whitespace-nowrap pr-3 tabular-nums">
                  {formatBaht(o.totalCents)}
                  {o.discountCents > 0 && <span className="block text-xs text-success">{o.couponCode} −{formatBaht(o.discountCents)}</span>}
                </td>
                <td className="whitespace-nowrap py-2 pr-3">
                  {paymentLabel(o.paymentMethod)}
                  {o.payment && (
                    <span className={`block text-xs ${o.payment.status === "succeeded" ? "text-success" : "text-muted-foreground"}`}>
                      {paymentStatusLabel[o.payment.status]}
                    </span>
                  )}
                  {o.refunds?.map((r) => (
                    <span key={r.id} className={`block text-xs ${r.status === "succeeded" ? "text-deal" : "text-muted-foreground"}`}>
                      {refundStatusLabel[r.status]} −{formatBaht(r.amountCents)} ({refundKindLabel[r.kind]})
                    </span>
                  ))}
                </td>
                <td className="pr-3">
                  {statusLabel[o.status]}
                  {o.returnRequestedAt && (
                    <span
                      className={`mt-1 block max-w-60 text-xs font-bold ${o.returnStatus === "requested" ? "text-deal" : "text-muted-foreground"}`}
                      title={o.returnReason ?? undefined}
                    >
                      {o.returnStatus === "approved" ? "คืนสินค้าแล้ว" : o.returnStatus === "rejected" ? "ปฏิเสธคืนสินค้า" : "ขอคืนสินค้า"}
                      {o.returnReason ? `: ${o.returnReason}` : ""}
                    </span>
                  )}
                  {o.returnStatus === "requested" && (
                    <ReturnActions orderId={o.id} refundableCents={(o.payment?.amountCents ?? 0) - (o.payment?.refundedCents ?? 0)} />
                  )}
                </td>
                <td className="pr-3"><AdvanceOrderButton orderId={o.id} status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
