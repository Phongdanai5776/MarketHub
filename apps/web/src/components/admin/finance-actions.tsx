"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi } from "@/lib/client-api";
import { formatBaht } from "@/lib/utils";

const toCents = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100);

/**
 * A pending return: approve (refund up to what is left, optionally put the goods back in stock)
 * or reject with a note the customer sees.
 */
export function ReturnActions({ orderId, refundableCents }: { orderId: number; refundableCents: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const send = (json: Record<string, unknown>, done: string) =>
    start(async () => {
      try {
        await clientApi(`/api/admin/orders/${orderId}/return`, { method: "POST", json });
        toast.success(done);
        setOpen(false);
        setTimeout(() => router.refresh(), 2500);
        router.refresh();
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  if (!open)
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        พิจารณาคืนสินค้า
      </Button>
    );

  return (
    <form
      className="mt-2 flex w-60 flex-col gap-2 rounded-md border bg-muted/40 p-2 text-xs"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const amountCents = toCents(fd.get("amount"));
        send(
          { action: "approve", amountCents, restock: fd.get("restock") === "on", note: String(fd.get("note") ?? "") },
          `อนุมัติคืนสินค้า คืนเงิน ${formatBaht(amountCents)}`,
        );
      }}
    >
      <label className="flex flex-col gap-1">
        ยอดคืนเงิน (บาท) · คืนได้สูงสุด {formatBaht(refundableCents)}
        <Input name="amount" type="number" step="0.01" min={0.01} max={refundableCents / 100} required defaultValue={refundableCents / 100} className="h-8" />
      </label>
      <label className="flex items-center gap-2">
        <input name="restock" type="checkbox" defaultChecked className="size-4 accent-[#e77600]" /> นำสินค้ากลับเข้าสต็อก
      </label>
      <Input name="note" maxLength={500} placeholder="ข้อความถึงลูกค้า (ไม่บังคับ)" className="h-8" />
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="cta" disabled={pending}>อนุมัติ + คืนเงิน</Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={(e) => {
            const note = new FormData(e.currentTarget.form!).get("note");
            if (!confirm("ปฏิเสธคำขอคืนสินค้านี้?")) return;
            send({ action: "reject", note: String(note ?? "") }, "ปฏิเสธคำขอคืนสินค้าแล้ว");
          }}
        >
          ปฏิเสธ
        </Button>
      </div>
      <button type="button" className="link self-start" onClick={() => setOpen(false)}>ยกเลิก</button>
    </form>
  );
}
