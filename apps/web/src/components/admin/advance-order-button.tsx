"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/client-api";
import type { OrderStatus } from "@/lib/types";

const nextLabel: Partial<Record<OrderStatus, string>> = { pending: "ยืนยันชำระ", paid: "จัดส่ง", shipped: "ส่งถึงแล้ว" };

/** Manually enqueue the next fulfilment job instead of waiting for the delay. */
export function AdvanceOrderButton({ orderId, status }: { orderId: number; status: OrderStatus }) {
  const router = useRouter();
  const label = nextLabel[status];
  if (!label) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          const r = await clientApi<{ queued: string }>(`/api/admin/orders/${orderId}/advance`, { method: "POST" });
          toast.success(`เพิ่มงาน "${r.queued}" เข้าคิวแล้ว`);
          setTimeout(() => router.refresh(), 1000);
        } catch (e) {
          toast.error((e as Error).message);
        }
      }}
    >
      {label}
    </Button>
  );
}
