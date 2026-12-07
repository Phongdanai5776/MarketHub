import type { Metadata } from "next";
import { ProductCard } from "@/components/store/product-card";
import { requireSession, serverApi } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import type { ProductCard as P } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("shop");
  return { title: t("lists.title") };
}

export default async function ListsPage() {
  await requireSession("/lists");
  const [items, { t, locale }] = await Promise.all([
    serverApi<{ product: P; addedAt: string }[]>("/api/wishlist"),
    getI18n("shop"),
  ]);
  return (
    <div className="mx-auto max-w-[1500px] p-5">
      <h1 className="mb-4 text-3xl font-medium">{t("lists.title")}</h1>
      {items.length === 0 ? (
        <p className="rounded-lg bg-white p-8 text-center text-muted-foreground">{t("lists.empty")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {items.map(({ product }) => (
            <ProductCard key={product.id} product={product} locale={locale} />
          ))}
        </div>
      )}
    </div>
  );
}
