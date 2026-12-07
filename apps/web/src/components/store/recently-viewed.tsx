"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { MiniProductCard } from "./product-card";
import type { ProductCard } from "@/lib/types";

const storageKey = "markethub.recentlyViewed";

function readViews(): ProductCard[] {
  try {
    const views: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(views) ? views.filter((item) => item && typeof item.id === "number" && typeof item.slug === "string" && !item.storeName).slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function RememberProduct({ product }: { product: ProductCard }) {
  useEffect(() => {
    try {
      // Keep display data only. The product page always reads the current price and stock.
      localStorage.setItem(storageKey, JSON.stringify([product, ...readViews().filter((item) => item.id !== product.id)].slice(0, 8)));
    } catch {
      // Browsers can disable local storage.
    }
  }, [product]);
  return null;
}

export function RecentlyViewed() {
  const { t } = useI18n("shop");
  const [views, setViews] = useState<ProductCard[]>([]);
  useEffect(() => { setViews(readViews()); }, []);
  if (!views.length) return null;
  return (
    <section className="bg-white p-5">
      <h2 className="mb-3 text-xl font-bold">{t("home.recent")}</h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {views.map((item) => <MiniProductCard key={item.id} product={item} />)}
      </div>
    </section>
  );
}
