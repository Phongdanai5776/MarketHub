"use client";

import { marketplace } from "@repo/config";

import { Heart, Lock, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";
import type { Product, Variant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Price } from "./price";

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** Colour / size chips. A chip that has no stock in any matching option is crossed out. */
function OptionChips({
  label,
  values,
  selected,
  onPick,
  available,
}: {
  label: string;
  values: string[];
  selected: string | null;
  onPick: (v: string) => void;
  available: (v: string) => boolean;
}) {
  const { t } = useI18n("shop");
  if (values.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span>
        {label}: <b>{selected ?? t("buyBox.pleaseChoose")}</b>
      </span>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onPick(v)}
            aria-pressed={selected === v}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm",
              selected === v ? "border-[#e77600] bg-[#fcf5ee] font-bold ring-1 ring-[#e77600]" : "bg-white hover:bg-accent",
              !available(v) && "text-muted-foreground line-through",
            )}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BuyBox({ product, signedIn }: { product: Product; signedIn: boolean }) {
  const router = useRouter();
  const { t, formatDate } = useI18n("shop");
  const [qty, setQty] = useState(1);
  const [pending, startTransition] = useTransition();
  const variants = product.variants ?? [];
  const colors = uniq(variants.map((v) => v.color));
  const sizes = uniq(variants.map((v) => v.size));
  // Pre-select when there is only one choice
  const [color, setColor] = useState<string | null>(colors.length === 1 ? colors[0]! : null);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0]! : null);

  const chosen: Variant | null = useMemo(() => {
    if (variants.length === 0) return null;
    return (
      variants.find((v) => (colors.length === 0 || v.color === color) && (sizes.length === 0 || v.size === size)) ?? null
    );
  }, [variants, colors.length, sizes.length, color, size]);

  const needsChoice = variants.length > 0 && !chosen;
  const stock = variants.length ? (chosen?.stock ?? 0) : product.stock;
  const price = chosen?.priceCents ?? product.priceCents;
  const inStock = needsChoice ? variants.some((v) => v.stock > 0) : stock > 0;
  const seller = marketplace.name;
  const deliveryDate = new Date();
  deliveryDate.setDate(deliveryDate.getDate() + 3);

  const requireLogin = () => {
    if (signedIn) return false;
    router.push(`/signin?redirect=/dp/${product.slug}`);
    return true;
  };

  // Guests can fill a cart (kept in a cookie); checkout asks them to sign in and merges it
  const addToCart = (thenCheckout = false) =>
    startTransition(async () => {
      if (needsChoice) {
        toast.error(t("buyBox.chooseOption"));
        return;
      }
      try {
        await clientApi("/api/cart/items", {
          method: "POST",
          json: { productId: product.id, variantId: chosen?.id ?? null, quantity: Math.min(qty, stock) },
        });
        if (thenCheckout) {
          router.push("/checkout");
        } else {
          toast.success(t("buyBox.added"), { action: { label: t("buyBox.goToCart"), onClick: () => router.push("/cart") } });
          router.refresh();
        }
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  const addToList = () =>
    startTransition(async () => {
      if (requireLogin()) return;
      try {
        await clientApi(`/api/wishlist/${product.id}`, { method: "POST" });
        toast.success(t("buyBox.addedToList"));
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  return (
    <div className="flex h-fit flex-col gap-3 rounded-lg border p-4 text-sm">
      <Price cents={price} />
      <p>
        {t("buyBox.delivery")} <b>{formatDate(deliveryDate, { weekday: "long", day: "numeric", month: "long" })}</b> · {t("buyBox.freeShipping")}
      </p>
      <p className="flex items-center gap-1 text-link">
        <MapPin className="size-4" /> {t("buyBox.deliverTo")}
      </p>

      <OptionChips
        label={t("buyBox.color")}
        values={colors}
        selected={color}
        onPick={(c) => {
          setColor(c);
          setQty(1);
        }}
        available={(c) => variants.some((v) => v.color === c && v.stock > 0 && (!size || sizes.length === 0 || v.size === size))}
      />
      <OptionChips
        label={t("buyBox.size")}
        values={sizes}
        selected={size}
        onPick={(s) => {
          setSize(s);
          setQty(1);
        }}
        available={(s) => variants.some((v) => v.size === s && v.stock > 0 && (!color || colors.length === 0 || v.color === color))}
      />
      {chosen && <span className="text-xs text-muted-foreground">SKU: {chosen.sku}</span>}

      {needsChoice ? (
        <p className="text-muted-foreground">{inStock ? t("buyBox.chooseToSeeStock") : t("stock.out")}</p>
      ) : inStock ? (
        <p className="text-lg text-success">{stock < 10 ? t("buyBox.onlyLeft", { count: stock }) : t("buyBox.inStock")}</p>
      ) : (
        <p className="text-lg text-deal">{variants.length ? t("buyBox.optionOut") : t("stock.out")}</p>
      )}

      {inStock && (
        <>
          {!needsChoice && (
            <label className="flex w-fit items-center gap-2 rounded-lg border bg-secondary px-2 py-1 shadow-sm">
              {t("buyBox.quantity")}
              <select value={qty} onChange={(e) => setQty(Number(e.target.value))} className="bg-transparent outline-none">
                {Array.from({ length: Math.min(stock, 30) }, (_, i) => i + 1).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          <Button variant="cta" disabled={pending || (!needsChoice && stock < 1)} onClick={() => addToCart(false)}>
            {t("buyBox.addToCart")}
          </Button>
          <Button variant="buy" disabled={pending || (!needsChoice && stock < 1)} onClick={() => addToCart(true)}>
            {t("buyBox.buyNow")}
          </Button>
        </>
      )}

      <p className="flex items-center gap-1 text-link">
        <Lock className="size-3.5" /> {t("buyBox.secure")}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        <dt className="text-muted-foreground">{t("buyBox.shipsFrom")}</dt>
        <dd>{seller}</dd>
        <dt className="text-muted-foreground">{t("buyBox.soldBy")}</dt>
        <dd>{seller}</dd>
        <dt className="text-muted-foreground">{t("buyBox.returns")}</dt>
        <dd className="text-link">{t("buyBox.returnPolicy")}</dd>
      </dl>
      <hr />
      <Button variant="outline" size="sm" disabled={pending} onClick={addToList}>
        <Heart /> {t("buyBox.addToList")}
      </Button>
    </div>
  );
}
