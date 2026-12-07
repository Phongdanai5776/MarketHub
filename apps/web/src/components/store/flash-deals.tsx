"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

export type FlashDeal = {
  id: number; code: string; type: "percent" | "fixed"; value: number; description: string;
  minSubtotalCents: number; maxDiscountCents: number | null; endsAt: string;
};

export function FlashDeals({ deals }: { deals: FlashDeal[] }) {
  const [now, setNow] = useState<number>();
  const { locale, formatBaht, formatDate } = useI18n("shop");
  const th = locale === "th";

  useEffect(() => {
    if (deals.length === 0) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deals.length]);

  const visible = deals.filter((deal) => now === undefined || Date.parse(deal.endsAt) > now);
  if (!visible.length) return null;
  return (
    <section className="rounded-xl bg-white p-5">
      <h2 className="text-xl font-bold">Flash Deals</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((deal) => {
          const seconds = now === undefined ? null : Math.max(0, Math.ceil((Date.parse(deal.endsAt) - now) / 1000));
          const countdown = seconds === null ? null : [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map((part) => String(part).padStart(2, "0")).join(":");
          return (
            <div key={deal.id} className="rounded-lg border p-4">
              <p className="font-bold">{th ? "ลด" : "Save"} {deal.type === "percent" ? `${deal.value}%` : formatBaht(deal.value)}</p>
              <p className="mt-1">{th ? "ใช้โค้ดที่ Checkout" : "Use at checkout"} <code className="font-bold">{deal.code}</code></p>
              {deal.description && <p className="text-sm">{deal.description}</p>}
              {deal.minSubtotalCents > 0 && <p className="text-sm">{th ? "ยอดขั้นต่ำ" : "Minimum spend"} {formatBaht(deal.minSubtotalCents)}</p>}
              {deal.maxDiscountCents != null && <p className="text-sm">{th ? "ลดสูงสุด" : "Maximum discount"} {formatBaht(deal.maxDiscountCents)}</p>}
              <p className="mt-2 text-sm text-muted-foreground">
                {th ? "สิ้นสุด" : "Ends"} {formatDate(deal.endsAt, { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" })} (ICT)
              </p>
              {countdown && <p className="text-sm font-medium tabular-nums">{countdown}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
