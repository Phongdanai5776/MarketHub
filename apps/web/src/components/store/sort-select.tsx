"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";

const options = [
  { value: "relevance", label: "sort.relevance" },
  { value: "price-asc", label: "sort.priceAsc" },
  { value: "price-desc", label: "sort.priceDesc" },
  { value: "rating", label: "sort.rating" },
  { value: "newest", label: "sort.newest" },
  { value: "sales", label: "sort.sales" },
] as const;

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useI18n("shop");
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("sort.label")}</span>
      <select
        value={value}
        onChange={(e) => {
          const p = new URLSearchParams(params.toString());
          p.set("sort", e.target.value);
          p.delete("page");
          router.push(`/s?${p.toString()}`);
        }}
        className="cursor-pointer rounded-lg border bg-secondary px-2 py-1 shadow-sm outline-none hover:bg-[#e3e6e6]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {t(o.label)}
          </option>
        ))}
      </select>
    </label>
  );
}
