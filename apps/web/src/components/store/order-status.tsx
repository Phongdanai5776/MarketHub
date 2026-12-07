import type { Key } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import type { Order, OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Thai labels for the back office (admin and seller pages). Customer pages use OrderStatusBadge, which follows the visitor's language. */

export const statusLabel: Record<OrderStatus, string> = {
  pending: "รอชำระเงิน",
  paid: "ชำระเงินแล้ว · กำลังเตรียมจัดส่ง",
  shipped: "อยู่ระหว่างจัดส่ง",
  delivered: "จัดส่งสำเร็จ",
  cancelled: "ยกเลิกแล้ว",
};

export async function OrderStatusBadge({ order }: { order: Order }) {
  const { t } = await getI18n("orders");
  return (
    <p className={cn("text-lg font-bold", order.status === "cancelled" ? "text-deal" : order.status === "delivered" ? "text-success" : "")}>
      {t(`status.${order.status}`)}
    </p>
  );
}

const steps: { key: OrderStatus; label: Key<"orders">; at: keyof Order }[] = [
  { key: "pending", label: "timeline.pending", at: "createdAt" },
  { key: "paid", label: "timeline.paid", at: "paidAt" },
  { key: "shipped", label: "timeline.shipped", at: "shippedAt" },
  { key: "delivered", label: "timeline.delivered", at: "deliveredAt" },
];

export async function OrderTimeline({ order }: { order: Order }) {
  const { t, formatDate } = await getI18n("orders");
  if (order.status === "cancelled") {
    return (
      <p className="text-sm text-deal">
        {t("timeline.cancelledAt", { date: order.cancelledAt ? formatDate(order.cancelledAt, { dateStyle: "medium", timeStyle: "short" }) : "" })}
      </p>
    );
  }
  const current = steps.findIndex((s) => s.key === order.status);
  return (
    <ol className="grid grid-cols-4">
      {steps.map((s, i) => {
        const done = i <= current;
        const at = order[s.at] as string | null;
        return (
          <li key={s.key} className="flex flex-col items-center gap-1 text-center text-xs">
            <div className="flex w-full items-center">
              <div className={cn("h-1 flex-1", i === 0 ? "invisible" : done ? "bg-success" : "bg-border")} />
              <div className={cn("size-4 rounded-full border-2", done ? "border-success bg-success" : "border-border bg-white")} />
              <div className={cn("h-1 flex-1", i === steps.length - 1 ? "invisible" : i < current ? "bg-success" : "bg-border")} />
            </div>
            <span className={cn("font-bold", done ? "text-success" : "text-muted-foreground")}>{t(s.label)}</span>
            {at && <span className="text-muted-foreground">{formatDate(at, { dateStyle: "short", timeStyle: "short" })}</span>}
          </li>
        );
      })}
    </ol>
  );
}
