import { Star } from "lucide-react";
import { DEFAULT_LOCALE, type Locale, makeI18n } from "@/lib/i18n/core";
import { cn } from "@/lib/utils";

/** Shared by server pages and modules that client components import, so the language comes in as an optional prop. */
export function RatingStars({
  value,
  className,
  size = 16,
  locale = DEFAULT_LOCALE,
}: {
  value: number;
  className?: string;
  size?: number;
  locale?: Locale;
}) {
  const { t } = makeI18n("shop", locale);
  return (
    <span className={cn("inline-flex items-center", className)} aria-label={t("stars.label", { rating: value.toFixed(1) })}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i)) * 100;
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star className="absolute inset-0 text-star" style={{ width: size, height: size }} strokeWidth={1.5} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill}%` }}>
              <Star className="text-star fill-star" style={{ width: size, height: size }} strokeWidth={1.5} />
            </span>
          </span>
        );
      })}
    </span>
  );
}
