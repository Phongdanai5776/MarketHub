import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import type { ProductCard } from "@/lib/types";
import { MiniProductCard } from "./product-card";

export async function ProductRow({ title, href, products }: { title: string; href?: string; products: ProductCard[] }) {
  if (!products.length) return null;
  const { t } = await getI18n("shop");
  return (
    <section className="bg-white p-5">
      <div className="mb-3 flex items-baseline gap-4">
        <h2 className="text-xl font-bold">{title}</h2>
        {href && (
          <Link href={href} className="link text-sm">
            {t("row.seeAll")}
          </Link>
        )}
      </div>
      <div className="scrollbar-none flex gap-4 overflow-x-auto pb-2">
        {products.map((p) => (
          <MiniProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
