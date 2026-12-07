import Link from "next/link";
import { marketplace } from "@repo/config";
import { DEFAULT_LOCALE, type Locale, makeI18n } from "@/lib/i18n/core";
import type { ProductCard as P } from "@/lib/types";

import { Price } from "./price";
import { RatingStars } from "./rating-stars";

export function ProductImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src ?? "/placeholder.svg"}
      alt={alt}
      loading="lazy"
      className={className ?? "h-full w-full object-contain mix-blend-multiply"}
    />
  );
}

/**
 * Grid card used on search results. This module is also imported by client components (for ProductImage),
 * so it cannot read the language cookie itself: server pages pass `locale`.
 */
export function ProductCard({ product, locale = DEFAULT_LOCALE }: { product: P; locale?: Locale }) {
  const { t, formatNumber } = makeI18n("shop", locale);
  return (
    <div className="group flex flex-col bg-white">
      <Link href={`/dp/${product.slug}`} className="relative flex aspect-square items-center justify-center bg-[#f7f7f7] p-4">
        <ProductImage src={product.imageUrl} alt={product.title} />
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <span className="text-xs text-muted-foreground">{product.brand}</span>
        <Link href={`/dp/${product.slug}`} className="line-clamp-3 text-[15px] leading-snug hover:text-link-hover">
          {product.title}
        </Link>
        <div className="flex items-center gap-1 text-sm">
          <span>{product.ratingAvg.toFixed(1)}</span>
          <RatingStars value={product.ratingAvg} size={14} locale={locale} />
          <span className="text-link">({formatNumber(product.ratingCount)})</span>
        </div>
        {product.soldCount > 100 && (
          <span className="text-xs text-muted-foreground">{t("card.sold", { count: formatNumber(product.soldCount) })}</span>
        )}
        <div className="flex items-baseline gap-2">
          <Price cents={product.priceCents} />
        </div>
        <span className="text-xs">{product.storeName ?? marketplace.name}</span>
        {product.stock === 0 && <span className="text-xs text-deal">{t("stock.out")}</span>}
      </div>
    </div>
  );
}

/** Compact card used in horizontal carousels */
export function MiniProductCard({ product }: { product: P }) {
  return (
    <Link href={`/dp/${product.slug}`} className="flex w-44 shrink-0 flex-col gap-1.5 sm:w-52">
      <div className="flex aspect-square items-center justify-center bg-[#f7f7f7] p-3">
        <ProductImage src={product.imageUrl} alt={product.title} />
      </div>
      <Price cents={product.priceCents} className="text-xl" />
      <span className="line-clamp-2 text-sm hover:text-link-hover">{product.title}</span>
    </Link>
  );
}
