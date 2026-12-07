"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";

/** Asks to return a delivered order. Only a request: the shop handles the return itself. */
export function ReturnOrderButton({ orderId }: { orderId: number }) {
  const router = useRouter();
  const { t } = useI18n("orders");
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const id = useId();

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="rounded-full" onClick={() => setOpen(true)}>
        {t("return.button")}
      </Button>
    );
  }

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          try {
            await clientApi(`/api/orders/${orderId}/return`, { method: "POST", json: { reason } });
            toast.success(t("return.done"));
            setOpen(false);
            setReason("");
            router.refresh();
          } catch (err) {
            toast.error((err as Error).message);
          }
        });
      }}
    >
      <label htmlFor={id} className="font-bold">
        {t("return.reasonLabel")}
      </label>
      <textarea
        id={id}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        autoFocus
        className="rounded-md border px-3 py-2 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />
      <div className="flex gap-2">
        <Button type="submit" variant="cta" size="sm" disabled={pending}>
          {pending ? t("return.sending") : t("return.submit")}
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={pending} onClick={() => setOpen(false)}>
          {t("return.cancel")}
        </Button>
      </div>
    </form>
  );
}
