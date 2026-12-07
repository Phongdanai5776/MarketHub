"use client";

import { AlertTriangle, CheckCircle2, Store, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";
import type { Cart, CartGroup, CartLine } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Price } from "./price";
import { ProductImage } from "./product-card";

export function CartView({ initial, signedIn }: { initial: Cart; signedIn: boolean }) {
  const router = useRouter();
  const { t, formatBaht } = useI18n("orders");
  const [cart, setCart] = useState(initial);
  const [pending, start] = useTransition();

  const mutate = (fn: () => Promise<Cart>) =>
    start(async () => {
      try {
        setCart(await fn());
        router.refresh(); // update header badge
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  // :id is the cart line (a product, or a product + option)
  const setQty = (lineId: number, quantity: number) =>
    mutate(() => clientApi<Cart>(`/api/cart/items/${lineId}`, { method: "PATCH", json: { quantity } }));
  const remove = (lineId: number) => mutate(() => clientApi<Cart>(`/api/cart/items/${lineId}`, { method: "DELETE" }));
  const ackPrices = () => mutate(() => clientApi<Cart>("/api/cart/ack-prices", { method: "POST" }));

  const empty = cart.groups.length === 0;

  const issueText = (l: CartLine) =>
    l.issue === "short" ? t("cart.issue.short", { count: l.available }) : l.issue ? t(`cart.issue.${l.issue}`) : null;

  const line = (l: CartLine) => {
    const { id, product: p, quantity, variant, unitPriceCents, available, previousPriceCents, issue } = l;
    const problem = issueText(l);
    return (
      <div key={id} className={cn("flex gap-4 border-b py-4 last:border-b-0", issue && "bg-deal/5")} data-testid="cart-line">
        <div className="size-32 shrink-0 bg-[#f7f7f7] p-2 sm:size-44">
          {issue === "unavailable" ? <ProductImage src={p.imageUrl} alt={p.title} /> : (
            <Link href={`/dp/${p.slug}`} className="block h-full"><ProductImage src={p.imageUrl} alt={p.title} /></Link>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex justify-between gap-4">
            {issue === "unavailable" ? <span className="text-lg">{p.title}</span> : (
              <Link href={`/dp/${p.slug}`} className="line-clamp-2 text-lg leading-snug hover:text-link-hover">{p.title}</Link>
            )}
            <div className="flex flex-col items-end">
              <Price cents={unitPriceCents} className="text-lg font-bold" />
              {previousPriceCents != null && (
                <span className={cn("text-xs", previousPriceCents > unitPriceCents ? "text-success" : "text-deal")} data-testid="price-changed">
                  {t("cart.priceChanged", { from: formatBaht(previousPriceCents) })}
                </span>
              )}
            </div>
          </div>
          {variant && <span className="text-sm">{t("cart.option")} <b>{variant.name}</b></span>}
          {problem ? (
            <span className="flex items-center gap-1 text-sm font-bold text-deal" data-testid="line-issue">
              <AlertTriangle className="size-4" /> {problem}
            </span>
          ) : (
            <span className="text-xs text-success">{t("cart.inStock")}</span>
          )}
          <div className="mt-2 flex items-center gap-3 text-sm">
            {issue !== "unavailable" && issue !== "out_of_stock" && (
              <>
                <select
                  value={quantity}
                  onChange={(e) => setQty(id, Number(e.target.value))}
                  className="rounded-lg border-2 border-cta bg-white px-2 py-1 shadow-sm"
                  aria-label={t("cart.quantity")}
                >
                  {Array.from({ length: Math.max(Math.min(available, 30), quantity) }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n} disabled={n > available}>{n}</option>
                  ))}
                </select>
                <span className="h-4 border-l" />
              </>
            )}
            <button onClick={() => remove(id)} className="flex items-center gap-1 text-link hover:underline">
              <Trash2 className="size-3.5" /> {t("cart.delete")}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const group = (g: CartGroup) => {
    const free = g.method?.freeOverCents;
    const more = free != null ? free - g.subtotalCents : null;
    return (
      <section key={g.key} className="mt-4 rounded-lg border" data-testid="cart-group">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-[#f7f7f7] px-4 py-2 text-sm">
          <span className="flex items-center gap-1.5">
            <Store className="size-4" />
            <b>{g.storeName}</b>
          </span>
          {more != null &&
            (more <= 0 ? (
              <span className="flex items-center gap-1 text-success"><CheckCircle2 className="size-4" />{t("cart.storeFree")}</span>
            ) : (
              <span>{t("cart.storeFreeHint", { amount: formatBaht(more) })}</span>
            ))}
        </header>
        <div className="px-4">{g.items.map(line)}</div>
        <footer className="flex justify-between border-t px-4 py-2 text-sm">
          <span>{g.method ? t("cart.shippingFrom", { method: g.method.name }) : t("cart.shippingTotal")}</span>
          <span>{g.shippingCents ? formatBaht(g.shippingCents) : t("checkout.free")}</span>
        </footer>
      </section>
    );
  };

  return (
    <div className="mx-auto grid max-w-[1500px] gap-5 p-5 lg:grid-cols-[1fr_300px]">
      <div className={cn("bg-white p-5", pending && "opacity-70")}>
        <div className="flex items-end justify-between border-b pb-2">
          <h1 className="text-3xl font-medium">{t("cart.title")}</h1>
          <span className="text-sm text-muted-foreground">{t("cart.price")}</span>
        </div>
        {!signedIn && !empty && <p className="mt-3 text-sm text-muted-foreground">{t("cart.guestNote")}</p>}
        {cart.priceChanges > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#f0c14b] bg-[#fffbea] p-3 text-sm" role="status">
            <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-[#c45500]" />{t("cart.priceBanner", { count: cart.priceChanges })}</span>
            <Button size="sm" variant="outline" onClick={ackPrices} disabled={pending}>{t("cart.ackPrices")}</Button>
          </div>
        )}
        {empty && (
          <div className="py-10">
            <p className="text-lg">{t("cart.empty")}</p>
            <Link href="/" className="link text-sm">{t("cart.continueShopping")}</Link>
            {!signedIn && (
              <div className="mt-4 flex gap-3">
                <Button asChild variant="cta"><Link href="/signin?redirect=/cart">{t("cart.signIn")}</Link></Button>
                <Button asChild variant="outline" className="rounded-full"><Link href="/register">{t("cart.register")}</Link></Button>
              </div>
            )}
          </div>
        )}
        {cart.groups.map(group)}
        {!empty && (
          <p className="pt-3 text-right text-lg">
            {t("cart.subtotal", { count: cart.count })} <b>{formatBaht(cart.subtotalCents)}</b>
          </p>
        )}
      </div>

      {!empty && (
        <aside className="flex h-fit flex-col gap-2 bg-white p-5 text-sm">
          <div className="flex justify-between"><span>{t("cart.subtotal", { count: cart.count })}</span><span>{formatBaht(cart.subtotalCents)}</span></div>
          <div className="flex justify-between"><span>{t("cart.shippingTotal")}</span><span>{cart.shippingCents ? formatBaht(cart.shippingCents) : t("checkout.free")}</span></div>
          <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>{t("cart.total")}</span><span data-testid="cart-total">{formatBaht(cart.totalCents)}</span></div>
          <p className="text-xs text-muted-foreground">{t("cart.shippingAtCheckout")}</p>
          {cart.issues > 0 && (
            <p className="flex gap-1 text-deal" role="alert"><AlertTriangle className="size-4 shrink-0" />{t("cart.blocked")}</p>
          )}
          {cart.issues > 0 ? (
            <Button variant="cta" disabled>{t("cart.checkout")}</Button>
          ) : (
            <Button asChild variant="cta">
              <Link href="/checkout">{t("cart.checkout")}</Link>
            </Button>
          )}
        </aside>
      )}
    </div>
  );
}
