"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";

export function CancelOrderButton({ orderId }: { orderId: number }) {
  const router = useRouter();
  const { t } = useI18n("orders");
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full"
      disabled={pending}
      onClick={() => {
        if (!confirm(t("cancel.confirm"))) return;
        start(async () => {
          try {
            await clientApi(`/api/orders/${orderId}/cancel`, { method: "POST" });
            toast.success(t("cancel.done"));
            router.refresh();
          } catch (e) {
            toast.error((e as Error).message);
          }
        });
      }}
    >
      {t("cancel.button")}
    </Button>
  );
}
