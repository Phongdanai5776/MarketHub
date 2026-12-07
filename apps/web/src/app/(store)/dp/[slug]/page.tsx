import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { defaultCurrency, marketplace } from "@repo/config";
import { BuyBox } from "@/components/store/buy-box";
import { ImageGallery } from "@/components/store/image-gallery";
import { Price } from "@/components/store/price";
import { ProductRow } from "@/components/store/product-row";
import { RememberProduct } from "@/components/store/recently-viewed";
import { RatingStars } from "@/components/store/rating-stars";
import { ReviewForm } from "@/components/store/review-form";
import { Separator } from "@/components/ui/separator";
import { getSession, serverApi, serverApiOr404 } from "@/lib/api";
import { categoryLabel } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import type { Product, ProductCard, Review } from "@/lib/types";

type Detail = {
  product: Product;
  related: ProductCard[];
  histogram: { rating: number; count: number }[];
  specifications: { name: string; value: string }[];
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { product } = await serverApi<Detail>(`/api/products/${encodeURIComponent(decodeURIComponent(slug))}`);
    return { title: product.title, description: product.description.slice(0, 160) };
  } catch {
    const { t } = await getI18n("shop");
    return { title: t("product.notFound") };
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { product, related, histogram, specifications } = await serverApiOr404<Detail>(`/api/products/${encodeURIComponent(decodeURIComponent(slug))}`);
  const [{ items: reviews }, session, { t, locale, formatDate, formatNumber }] = await Promise.all([
    serverApi<{ items: Review[] }>(`/api/reviews/${product.id}`),
    getSession(),
    getI18n("shop"),
  ]);

  const images = product.images.length
    ? product.images
    : [{ id: 0, url: product.imageUrl, thumbUrl: product.imageUrl, position: 0, status: "ready" as const }];
  const reviewEligibility = session
    ? await serverApi<{ eligible: boolean }>(`/api/reviews/${product.id}/eligibility`)
    : null;
  const totalReviews = histogram.reduce((s, h) => s + h.count, 0);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    image: images.map((image) => image.url).filter((url) => url?.startsWith("http")),
    brand: { "@type": "Brand", name: product.brand },
    ...(product.status === "active" && {
      offers: {
        "@type": "Offer",
        price: (product.priceCents / 100).toFixed(2),
        priceCurrency: defaultCurrency,
        availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      },
    }),
  };

  return (
    <div className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      {product.status === "active" && <RememberProduct product={{
        id: product.id, slug: product.slug, title: product.title, brand: product.brand, priceCents: product.priceCents,
        imageUrl: product.imageUrl, ratingAvg: product.ratingAvg, ratingCount: product.ratingCount,
        soldCount: product.soldCount, stock: product.stock,
      }} />}
      <div className="mx-auto max-w-[1500px] px-4 py-3">
        {/* Breadcrumbs */}
        <nav className="mb-3 flex items-center gap-1 text-xs text-muted-foreground">
          <Link href="/" className="hover:underline">{t("product.home")}</Link>
          <ChevronRight className="size-3" />
          {product.category && (
            <Link href={`/s?category=${product.category.slug}`} className="hover:underline">
              {categoryLabel(locale, product.category)}
            </Link>
          )}
        </nav>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_260px]">
          <ImageGallery images={images} alt={product.title} />

          {/* Product info */}
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl leading-snug font-medium">{product.title}</h1>
            <span className="text-sm">
              {t("product.soldBy")}{" "}
              <b>{marketplace.name}</b>
              {" · "}
              <Link href={`/s?brand=${encodeURIComponent(product.brand)}`} className="link">
                {t("product.brandLink", { brand: product.brand })}
              </Link>
            </span>
            <a href="#reviews" className="flex items-center gap-2 text-sm">
              <span>{product.ratingAvg.toFixed(1)}</span>
              <RatingStars value={product.ratingAvg} locale={locale} />
              <span className="link">{t("product.ratings", { count: formatNumber(product.ratingCount) })}</span>
            </a>
            {product.soldCount > 100 && (
              <span className="text-sm">
                <b>{t("product.boughtCount", { count: formatNumber(product.soldCount) })}</b> {t("product.boughtPeriod")}
              </span>
            )}
            <Separator className="my-2" />
            {new Set((product.variants ?? []).map((v) => v.priceCents)).size > 1 && (
              <span className="text-sm text-muted-foreground">{t("product.priceFrom")}</span>
            )}
            <Price cents={product.priceCents} />
            <span className="text-sm text-muted-foreground">{t("product.vatIncluded")}</span>
            <Separator className="my-2" />
            <h2 className="font-bold">{t("product.about")}</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {product.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>

          <BuyBox product={product} signedIn={!!session} />
        </div>
        {specifications.length > 0 && (
          <table className="mt-6 w-full max-w-2xl text-sm">
            <caption className="mb-3 text-left text-xl font-bold">{locale === "th" ? "ข้อมูลจำเพาะสินค้า" : "Product specifications"}</caption>
            <tbody>
              {specifications.map(({ name, value }) => (
                <tr className="border-b" key={name}>
                  <th scope="row" className="w-1/3 bg-muted p-2 text-left font-medium">{name}</th>
                  <td className="p-2">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <Separator className="my-6" />
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("product.details")}</h2>
          <p className="max-w-4xl text-sm leading-relaxed whitespace-pre-line">{product.description}</p>
        </section>
      </div>

      <Separator />
      <div className="mx-auto max-w-[1500px] px-4">
        <ProductRow title={t("product.related")} products={related} />
      </div>
      <Separator />

      {/* Reviews */}
      <section id="reviews" className="mx-auto grid max-w-[1500px] gap-8 px-4 py-8 md:grid-cols-[300px_1fr]">
        <div className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold">{t("product.reviews")}</h2>
          <div className="flex items-center gap-2">
            <RatingStars value={product.ratingAvg} size={20} locale={locale} />
            <span className="text-lg">{t("product.outOf5", { rating: product.ratingAvg.toFixed(1) })}</span>
          </div>
          <span className="text-sm text-muted-foreground">{t("product.totalRatings", { count: formatNumber(totalReviews) })}</span>
          {[5, 4, 3, 2, 1].map((star) => {
            const c = histogram.find((h) => h.rating === star)?.count ?? 0;
            const pct = totalReviews ? Math.round((c / totalReviews) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-sm">
                <span className="w-12 text-link">{t("product.starRow", { star })}</span>
                <div className="h-5 flex-1 overflow-hidden rounded border border-[#e3e6e6] bg-[#f0f2f2]">
                  <div className="h-full bg-star" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-10 text-right text-link">{pct}%</span>
              </div>
            );
          })}
          <Separator className="my-3" />
          <h3 className="font-bold">{t("product.reviewThis")}</h3>
          <p className="text-sm">{t("product.shareThoughts")}</p>
          {reviewEligibility?.eligible ? (
            <ReviewForm productId={product.id} />
          ) : session ? (
            <p className="text-sm text-muted-foreground">{locale === "th" ? "เขียนรีวิวได้เมื่อได้รับสินค้าที่สั่งซื้อแล้ว" : "You can review this product after your order is delivered."}</p>
          ) : (
            <Link href={`/signin?redirect=/dp/${product.slug}`} className="rounded-full border py-1.5 text-center text-sm shadow-sm hover:bg-accent">
              {t("product.writeReview")}
            </Link>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {reviews.length === 0 && <p className="text-muted-foreground">{t("product.noReviews")}</p>}
          {reviews.map((r) => (
            <article key={r.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-sm">
                <span className="flex size-8 items-center justify-center rounded-full bg-muted font-bold text-muted-foreground">
                  {r.author.charAt(0)}
                </span>
                {r.author}
              </div>
              <div className="flex items-center gap-2">
                <RatingStars value={r.rating} locale={locale} />
                <span className="font-bold">{r.title}</span>
              </div>
              <span className="text-xs text-muted-foreground">{t("product.reviewedOn", { date: formatDate(r.createdAt, { dateStyle: "long" }) })}</span>
              {r.verifiedPurchase && <span className="text-xs font-bold text-[#c45500]">{t("product.verified")}</span>}
              <p className="text-sm whitespace-pre-line">{r.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
