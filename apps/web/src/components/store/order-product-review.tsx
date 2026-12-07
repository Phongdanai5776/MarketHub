"use client";

import { Star, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";
import type { ProductReviewDraft } from "@/lib/types";
import { ReviewForm } from "./review-form";

export function OrderProductReview({
  productId,
  title,
  review,
}: {
  productId: number;
  title: string;
  review: ProductReviewDraft | null;
}) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n("orders");
  const action = t(review ? "order.review.edit" : "order.review.write");
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
        {review && <span className="text-xs text-success">{t("order.review.posted", { rating: review.rating })}</span>}
        <Dialog.Trigger asChild>
          <Button type="button" variant="outline" size="sm" className="rounded-full" aria-label={`${action} · ${title}`}>
            <Star aria-hidden="true" /> {action}
          </Button>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="text-lg font-bold">{action}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">{title}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t("order.review.close")}><X aria-hidden="true" /></Button>
            </Dialog.Close>
          </div>
          <ReviewForm productId={productId} initialReview={review} onSaved={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
