"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";
import type { ProductReviewDraft } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ReviewForm({
  productId,
  initialReview,
  onSaved,
}: {
  productId: number;
  initialReview?: ProductReviewDraft | null;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(initialReview?.rating ?? 5);
  const [hover, setHover] = useState(0);
  const [pending, start] = useTransition();
  const { t } = useI18n("shop");

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          try {
            await clientApi(`/api/reviews/${productId}`, {
              method: "POST",
              json: { rating, title: fd.get("title"), body: fd.get("body") },
            });
            toast.success(t("reviewForm.thanks"));
            form.reset();
            onSaved?.();
            router.refresh();
          } catch (err) {
            toast.error((err as Error).message);
          }
        });
      }}
    >
      <div className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)} aria-label={t("reviewForm.stars", { n })} aria-pressed={rating === n}>
            <Star className={cn("size-7 text-star", n <= (hover || rating) && "fill-star")} strokeWidth={1.5} />
          </button>
        ))}
      </div>
      <Input name="title" aria-label={t("reviewForm.titlePlaceholder")} placeholder={t("reviewForm.titlePlaceholder")} defaultValue={initialReview?.title} required maxLength={120} />
      <Textarea name="body" aria-label={t("reviewForm.bodyPlaceholder")} placeholder={t("reviewForm.bodyPlaceholder")} defaultValue={initialReview?.body} required maxLength={5000} />
      <Button type="submit" variant="outline" className="rounded-full" disabled={pending}>
        {t("reviewForm.submit")}
      </Button>
    </form>
  );
}
