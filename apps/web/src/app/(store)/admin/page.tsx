import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/store/auto-refresh";
import { statusLabel } from "@/components/store/order-status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { serverApi } from "@/lib/api";
import { orderRefundStageLabels, type OrderRefundStage } from "@/lib/payment";
import type { OrderStatus } from "@/lib/types";
import { formatBaht } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin" };

type Stats = {
  orders: number;
  revenueCents: number;
  users: number;
  products: number;
  itemsSold: number;
  ordersByStatus: { status: OrderStatus; count: number }[];
  refundsByStage: { stage: OrderRefundStage; count: number }[];
};

export default async function AdminDashboard() {
  const s = await serverApi<Stats>("/api/admin/stats");
  const refundCounts = new Map(s.refundsByStage.map(({ stage, count }) => [stage, count]));
  const refundStages: OrderRefundStage[] = ["requested", "pending", "succeeded", "failed", "rejected"];
  const kpis = [
    { label: "ยอดขาย (ชำระแล้ว)", value: formatBaht(s.revenueCents) },
    { label: "ขายแล้ว (ชิ้น)", value: s.itemsSold.toLocaleString() },
    { label: "คำสั่งซื้อ", value: s.orders.toLocaleString() },
    { label: "ลูกค้า", value: s.users.toLocaleString() },
    { label: "สินค้า", value: s.products.toLocaleString() },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh intervalMs={5000} />
      <h1 className="text-3xl font-medium">ภาพรวมร้านค้า</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {kpis.map((k, i) => (
          <Card key={k.label} className={`rounded-lg border ${i === 0 ? "sm:col-span-2" : ""}`}>
            <span className="text-sm text-muted-foreground">{k.label}</span>
            <span className="text-3xl font-bold tabular-nums">{k.value}</span>
          </Card>
        ))}
      </div>

      <Card className="rounded-lg border">
        <CardHeader><CardTitle className="text-lg">สถานะคำสั่งซื้อ</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {s.ordersByStatus.length === 0 && <p className="text-muted-foreground">ยังไม่มีคำสั่งซื้อ</p>}
          {s.ordersByStatus.map((o) => (
            <div key={o.status} className="flex justify-between border-b pb-1">
              <span>{statusLabel[o.status]}</span>
              <b className="tabular-nums">{o.count}</b>
            </div>
          ))}
          <h3 className="mt-3 font-bold">คำขอคืนสินค้าและคืนเงิน</h3>
          {refundStages.map((stage) => {
            const count = refundCounts.get(stage) ?? 0;
            if (count === 0 && (stage === "failed" || stage === "rejected")) return null;
            return (
              <div key={stage} className="flex items-center justify-between gap-2 border-b pb-1">
                {count > 0 ? (
                  <Link className="link" href={`/admin/orders?refundStage=${stage}`}>{orderRefundStageLabels[stage]}</Link>
                ) : <span>{orderRefundStageLabels[stage]}</span>}
                <b className={stage === "requested" && count > 0 ? "tabular-nums text-deal" : "tabular-nums"}>{count}</b>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
