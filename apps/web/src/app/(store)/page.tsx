import Link from "next/link";
import { marketplace } from "@repo/config";
import { ProductImage } from "@/components/store/product-card";
import { ProductRow } from "@/components/store/product-row";
import { RecentlyViewed } from "@/components/store/recently-viewed";
import { FlashDeals, type FlashDeal } from "@/components/store/flash-deals";
import { getSession, serverApi } from "@/lib/api";
import { categoryLabel } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import type { HomeData } from "@/lib/types";

export default async function HomePage() {
  const [home, session, { t, locale }, deals] = await Promise.all([
    serverApi<HomeData>("/api/home"), getSession(), getI18n("shop"), serverApi<FlashDeal[]>("/api/deals"),
  ]);

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="mx-5 mt-5 flex snap-x gap-4 overflow-x-auto rounded-2xl" role="region" aria-label={marketplace.name}>
        {home.banners.length ? home.banners.map((banner) => (
          <section key={banner.id} className="relative flex min-h-60 w-full shrink-0 snap-start items-center overflow-hidden rounded-2xl bg-nav p-8 text-white md:p-12">
            {banner.imageUrl && <img src={banner.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />}
            <div className="relative max-w-xl">
              <h2 className="text-3xl font-bold">{banner.title}</h2>
              {banner.description && <p className="mt-2">{banner.description}</p>}
              <Link href={banner.href} className="mt-5 inline-block rounded-lg bg-brand px-4 py-2 font-bold text-nav">{t("home.seeMore")}</Link>
            </div>
          </section>
        )) : (
          <section className="w-full rounded-2xl bg-gradient-to-br from-nav to-nav-3 px-8 py-12 text-white md:px-12">
            <h1 className="text-4xl font-bold tracking-tight">{marketplace.name}</h1>
            <Link href="/s" className="mt-5 inline-block rounded-lg bg-brand px-4 py-2 font-bold text-nav">{t("home.seeMore")}</Link>
          </section>
        )}
      </div>
      {/* Shop by category */}
      <div className="grid grid-cols-1 gap-5 px-5 pt-5 sm:grid-cols-2 lg:grid-cols-4">
        {home.categories.slice(0, 7).map((c) => (
          <div key={c.id} className="flex flex-col bg-white p-5">
            <h2 className="mb-3 text-xl font-bold">{categoryLabel(locale, c)}</h2>
            <div className="grid flex-1 grid-cols-2 gap-3">
              {c.products.map((p) => (
                <Link key={p.id} href={`/dp/${p.slug}`} className="flex flex-col gap-1">
                  <div className="aspect-square bg-[#f7f7f7] p-2">
                    <ProductImage src={p.imageUrl} alt={p.title} />
                  </div>
                  <span className="line-clamp-1 text-xs">{p.title}</span>
                </Link>
              ))}
            </div>
            <Link href={`/s?category=${c.slug}`} className="link mt-4 text-sm">
              {t("home.seeMore")}
            </Link>
          </div>
        ))}

        {/* Sign-in card */}
        <div className="flex flex-col gap-4 bg-white p-5">
          {session ? (
            <>
              <h2 className="text-xl font-bold">{t("home.hello", { name: session.user.name })}</h2>
              <p className="text-sm">{t("home.signedInBlurb")}</p>
              <Link href="/orders" className="rounded-full bg-cta py-2 text-center text-sm hover:bg-cta-hover">
                {t("home.viewOrders")}
              </Link>
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold">{t("home.signInTitle")}</h2>
              <Link href="/signin" className="rounded-full bg-cta py-2 text-center text-sm hover:bg-cta-hover">
                {t("home.signInSecurely")}
              </Link>
            </>
          )}
          <div className="mt-auto bg-gradient-to-br from-nav-2 to-nav-3 p-4 text-white">
            <p className="text-lg font-bold">{t("home.promoTitle")}</p>
            <p className="text-sm opacity-80">{t("home.promoText")}</p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-5 px-5">
        <FlashDeals deals={deals} />
        {home.recommended.length > 0 && <ProductRow title={t("home.recommended")} href="/s" products={home.recommended} />}
        <ProductRow title={t("home.bestSellers")} href="/s?sort=sales" products={home.bestSellers} />
        <ProductRow title={t("home.newest")} href="/s?sort=newest" products={home.newest} />
        <ProductRow title={t("home.topRated")} href="/s?sort=rating" products={home.topRated} />
        <RecentlyViewed />
      </div>
    </div>
  );
}
