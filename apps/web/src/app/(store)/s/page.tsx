import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/store/product-card";
import { RatingStars } from "@/components/store/rating-stars";
import { SortSelect } from "@/components/store/sort-select";
import { serverApi } from "@/lib/api";
import { categoryLabel } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import type { Category, SearchResult } from "@/lib/types";
import { cn, qs } from "@/lib/utils";

type SP = Record<string, string | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const [sp, { t }] = await Promise.all([searchParams, getI18n("shop")]);
  return { title: sp.q ? t("search.metaResults", { q: sp.q }) : t("search.metaTitle") };
}

/** Bounds are whole baht, as the API expects */
const priceRanges: { min?: number; max?: number }[] = [
  { max: 500 },
  { min: 500, max: 1000 },
  { min: 1000, max: 5000 },
  { min: 5000, max: 10000 },
  { min: 10000 },
];

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const raw = await searchParams;
  const sp: SP = Object.fromEntries(Object.entries(raw).filter(([key, value]) => key !== "store" && typeof value === "string"));
  const query = new URLSearchParams(sp as Record<string, string>).toString();

  const [result, categories, { t, locale, formatNumber }] = await Promise.all([
    serverApi<SearchResult>(`/api/products?${query}`),
    serverApi<Category[]>("/api/categories"),
    getI18n("shop"),
  ]);
  const baht = (n: number) => `฿${formatNumber(n)}`;
  const rangeLabel = ({ min, max }: { min?: number; max?: number }) =>
    min === undefined
      ? t("search.priceUnder", { amount: baht(max!) })
      : max === undefined
        ? t("search.priceOver", { amount: baht(min) })
        : `${baht(min)} - ${baht(max)}`;
  const selectedBrands = sp.brand?.split(",") ?? [];
  const from = (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);

  const toggleBrand = (b: string) => {
    const next = selectedBrands.includes(b) ? selectedBrands.filter((x) => x !== b) : [...selectedBrands, b];
    return qs(sp, { brand: next.join(",") || undefined, page: undefined });
  };

  const filters = (
    <div className="flex flex-col gap-5 text-sm">
          <section>
            <h3 className="mb-1 font-bold">{t("search.stock")}</h3>
            <ul className="space-y-1">
              {(["in", "out"] as const).map((stock) => (
                <li key={stock}>
                  <Link className="link" aria-current={sp.stock === stock ? "true" : undefined}
                    href={qs(sp, { stock: sp.stock === stock ? undefined : stock, page: undefined })}>
                    {t(`search.stock.${stock}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="mb-1 font-bold">{t("search.category")}</h3>
            <ul className="flex flex-col gap-1">
              {sp.category && (
                <li>
                  <Link href={qs(sp, { category: undefined, page: undefined })} className="flex items-center text-muted-foreground hover:text-link-hover">
                    <ChevronLeft className="size-4" /> {t("search.allCategories")}
                  </Link>
                </li>
              )}
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={qs(sp, { category: c.slug, page: undefined, brand: undefined })}
                    className={cn("hover:text-link-hover", sp.category === c.slug && "font-bold")}
                  >
                    {categoryLabel(locale, c)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-1 font-bold">{t("search.rating")}</h3>
            {[4, 3, 2].map((r) => (
              <Link key={r} href={qs(sp, { rating: sp.rating === String(r) ? undefined : String(r), page: undefined })} className={cn("flex items-center gap-1 py-0.5 hover:text-link-hover", sp.rating === String(r) && "font-bold")}>
                <RatingStars value={r} size={16} locale={locale} /> {t("search.andUp")}
              </Link>
            ))}
          </section>

          {result.facets.brands.length > 0 && (
            <section>
              <h3 className="mb-1 font-bold">{t("search.brand")}</h3>
              <ul className="flex flex-col gap-1">
                {result.facets.brands.map((b) => (
                  <li key={b.brand}>
                    <Link href={toggleBrand(b.brand)} className="flex items-center gap-2 hover:text-link-hover">
                      <span aria-hidden="true">{selectedBrands.includes(b.brand) ? "☑" : "☐"}</span>
                      {b.brand} <span className="text-muted-foreground">({b.count})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-1 font-bold">{t("search.price")}</h3>
            <ul className="flex flex-col gap-1">
              {priceRanges.map((r) => {
                const min = r.min?.toString();
                const max = r.max?.toString();
                const active = sp.minPrice === min && sp.maxPrice === max;
                return (
                  <li key={`${min}-${max}`}>
                    <Link
                      href={qs(sp, active ? { minPrice: undefined, maxPrice: undefined } : { minPrice: min, maxPrice: max, page: undefined })}
                      className={cn("hover:text-link-hover", active && "font-bold")}
                    >
                      {rangeLabel(r)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
    </div>
  );

  return (
    <div className="bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 shadow-sm">
        <p className="text-sm">
          {result.total > 0 ? t("search.summary", { from, to, total: formatNumber(result.total) }) : t("search.noProducts")}
          {sp.q && <> {t("search.for")} <span className="font-bold text-link-hover">&quot;{sp.q}&quot;</span></>}
          {result.category && <> {t("search.in")} <b>{categoryLabel(locale, result.category)}</b></>}
        </p>
        <SortSelect value={sp.sort ?? "relevance"} />
      </div>
      <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-4 py-4 md:flex-row">
        <details className="rounded-lg border p-3 md:hidden">
          <summary className="cursor-pointer font-medium">{t("search.filters")}</summary>
          <div className="mt-3">{filters}</div>
        </details>
        <aside className="hidden w-60 shrink-0 md:block">{filters}</aside>
        {/* Results */}
        <div className="flex-1">
          <h2 className="mb-1 text-xl font-bold">{t("search.results")}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t("search.resultsHint")}</p>
          {result.items.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-lg font-bold">{t("search.emptyTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("search.emptyHint")}</p>
              <Link href="/s" className="link mt-3 inline-block">{t("search.clearFilters")}</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {result.items.map((p, i) => (
                <ProductCard key={p.id} product={p} locale={locale} />
              ))}
            </div>
          )}

          {result.totalPages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-1 text-sm">
              <PageLink disabled={result.page <= 1} href={qs(sp, { page: String(result.page - 1) })}>
                <ChevronLeft className="size-4" /> {t("search.prev")}
              </PageLink>
              {Array.from({ length: result.totalPages }, (_, i) => i + 1)
                .filter((n) => Math.abs(n - result.page) <= 2 || n === 1 || n === result.totalPages)
                .map((n) => (
                  <PageLink key={n} href={qs(sp, { page: String(n) })} active={n === result.page}>
                    {n}
                  </PageLink>
                ))}
              <PageLink disabled={result.page >= result.totalPages} href={qs(sp, { page: String(result.page + 1) })}>
                {t("search.next")} <ChevronRight className="size-4" />
              </PageLink>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

function PageLink({ href, children, active, disabled }: { href: string; children: React.ReactNode; active?: boolean; disabled?: boolean }) {
  if (disabled) return <span className="flex items-center gap-1 rounded-md border px-3 py-2 text-muted-foreground">{children}</span>;
  return (
    <Link href={href} className={cn("flex items-center gap-1 rounded-md border px-3 py-2 hover:bg-accent", active && "border-foreground font-bold")}>
      {children}
    </Link>
  );
}
