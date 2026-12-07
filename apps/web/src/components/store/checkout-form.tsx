"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ApiError, clientApi } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/client";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/payment";
import type { Address, Cart, Order } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AddressForm } from "./address-form";
import { ProductImage } from "./product-card";

export function CheckoutForm({ cart: initialCart, addresses: initial }: { cart: Cart; addresses: Address[] }) {
  const router = useRouter();
  const { t, formatBaht } = useI18n("orders");
  const [addresses, setAddresses] = useState(initial);
  const [selected, setSelected] = useState<number | null>(initial.find((a) => a.isDefault)?.id ?? initial[0]?.id ?? null);
  const [adding, setAdding] = useState(initial.length === 0);
  const [pending, start] = useTransition();
  const [payment, setPayment] = useState<PaymentMethod>("card");
  // One key per visit to this page: a double click or retry returns the same order instead of a second one
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [codeInput, setCodeInput] = useState("");
  // The server prices everything; this is its latest answer for the choices below
  const [cart, setCart] = useState(initialCart);
  const [shipping, setShipping] = useState<Record<string, number>>(() =>
    Object.fromEntries(initialCart.groups.filter((g) => g.method).map((g) => [g.key, g.method!.id])),
  );
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();

  const requote = (next: { shipping?: Record<string, number>; couponCode?: string | null }) =>
    startCheck(async () => {
      const body = { shipping: next.shipping ?? shipping, couponCode: next.couponCode === undefined ? couponCode : next.couponCode };
      try {
        const q = await clientApi<Cart>("/api/checkout/quote", { method: "POST", json: body });
        setCart(q);
        setShipping(body.shipping);
        if (body.couponCode && !q.coupon) {
          toast.error(q.couponError ?? t("checkout.couponInvalid"));
          setCouponCode(null);
          return;
        }
        setCouponCode(body.couponCode);
        if (next.couponCode && q.coupon) toast.success(t("checkout.couponApplied", { code: q.coupon.code, amount: formatBaht(q.discountCents) }));
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  const applyCoupon = () => {
    if (codeInput.trim()) requote({ couponCode: codeInput.trim() });
  };
  const coupon = cart.coupon;
  const discount = cart.discountCents;

  const placeOrder = () =>
    start(async () => {
      if (!selected) {
        toast.error(t("checkout.selectAddress"));
        return;
      }
      try {
        const order = await clientApi<Order>("/api/orders", {
          method: "POST",
          json: {
            addressId: selected,
            paymentMethod: payment,
            couponCode: couponCode ?? undefined,
            shipping,
            expectedTotalCents: cart.totalCents,
            idempotencyKey,
          },
        });
        router.push(`/orders/${order.id}?placed=1`);
        router.refresh();
      } catch (e) {
        // Prices or delivery moved since this page loaded: show the new total, the customer confirms again
        if (e instanceof ApiError && e.data?.code === "PRICE_CHANGED" && e.data.quote) {
          const q = e.data.quote as Cart;
          setCart(q);
          toast.warning(t("checkout.priceChanged", { amount: formatBaht(q.totalCents) }));
          return;
        }
        toast.error((e as Error).message);
      }
    });

  const summary = (
    <div className="flex flex-col gap-2 text-sm">
      <Button variant="cta" onClick={placeOrder} disabled={pending || checking || !selected || cart.issues > 0}>
        {t("checkout.placeOrder")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {t("checkout.terms")}
      </p>
      <Separator />
      <h3 className="text-lg font-bold">{t("checkout.summary")}</h3>
      <div className="flex justify-between"><span>{t("checkout.items", { count: cart.count })}</span><span>{formatBaht(cart.subtotalCents)}</span></div>
      <div className="flex justify-between"><span>{t("checkout.shipping")}</span><span data-testid="checkout-shipping">{cart.shippingCents ? formatBaht(cart.shippingCents) : t("checkout.free")}</span></div>
      {discount > 0 && (
        <div className="flex justify-between text-success"><span>{t("checkout.discount", { code: coupon?.code ?? "" })}</span><span>−{formatBaht(discount)}</span></div>
      )}
      <Separator />
      <div className="flex justify-between text-lg font-bold text-deal"><span>{t("checkout.orderTotal")}</span><span data-testid="checkout-total">{formatBaht(cart.totalCents)}</span></div>
      <Separator />
      <h4 className="font-bold">{t("checkout.coupon")}</h4>
      {coupon ? (
        <div className="flex items-center justify-between rounded-md border border-success/40 bg-success/5 p-2">
          <span>
            <b>{coupon.code}</b>
            {coupon.description && <span className="block text-xs text-muted-foreground">{coupon.description}</span>}
          </span>
          <button
            type="button"
            className="link text-xs"
            onClick={() => {
              setCodeInput("");
              requote({ couponCode: null });
            }}
          >
            {t("checkout.couponRemove")}
          </button>
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            applyCoupon();
          }}
        >
          <Input value={codeInput} onChange={(e) => setCodeInput(e.target.value)} placeholder={t("checkout.couponPlaceholder")} className="h-8 uppercase" aria-label={t("checkout.coupon")} />
          <Button type="submit" size="sm" variant="outline" disabled={checking || !codeInput.trim()}>
            {t("checkout.couponApply")}
          </Button>
        </form>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-white">
      <div className="flex items-center justify-between border-b bg-gradient-to-b from-white to-[#f3f3f3] px-6 py-3">
        <Logo dark />
        <h1 className="text-2xl font-medium">{t("checkout.title")}</h1>
        <Lock className="size-5 text-muted-foreground" />
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 p-5 md:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-4">
          <section className="rounded-lg border p-4">
            <h2 className="mb-3 text-lg font-bold">{t("checkout.step.address")}</h2>
            <div className="flex flex-col gap-2">
              {addresses.map((a) => (
                <label key={a.id} className={cn("flex cursor-pointer gap-3 rounded-md border p-3 text-sm", selected === a.id && "border-[#fbd8b4] bg-[#fcf5ee]")}>
                  <input type="radio" name="address" checked={selected === a.id} onChange={() => setSelected(a.id)} className="mt-1 accent-[#e77600]" />
                  <span>
                    <b>{a.fullName}</b> {a.line1} {a.line2} {a.district} {a.province} {a.postalCode} · {t("checkout.phone", { phone: a.phone })}
                  </span>
                </label>
              ))}
            </div>
            {adding ? (
              <div className="mt-4">
                <AddressForm
                  onSaved={(a) => {
                    setAddresses((list) => [a, ...list]);
                    setSelected(a.id);
                    setAdding(false);
                  }}
                />
              </div>
            ) : (
              <button onClick={() => setAdding(true)} className="link mt-3 text-sm">{t("checkout.addAddress")}</button>
            )}
          </section>

          <section className="rounded-lg border p-4">
            <h2 className="mb-3 text-lg font-bold">{t("checkout.step.payment")}</h2>
            <div className="flex flex-col gap-2">
              {PAYMENT_METHODS.map((m) => (
                <label
                  key={m.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm",
                    payment === m.id && "border-[#fbd8b4] bg-[#fcf5ee]",
                  )}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={m.id}
                    checked={payment === m.id}
                    onChange={() => setPayment(m.id)}
                    className="accent-[#e77600]"
                  />
                  <span className="flex flex-col">
                    <span className="font-medium">{t(`payment.${m.id}`)}</span>
                    <span className="text-xs text-muted-foreground">{t(`payment.${m.id}.hint`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("checkout.demoNote")}
            </p>
          </section>

          <section className="rounded-lg border p-4">
            <h2 className="mb-3 text-lg font-bold">{t("checkout.step.review")}</h2>
            <div className="flex flex-col gap-4">
              {cart.groups.map((g) => (
                <div key={g.key} className="rounded-md border" data-testid="checkout-group">
                  <div className="flex justify-between border-b bg-[#f7f7f7] px-3 py-2 text-sm">
                    <b>{g.storeName}</b>
                    <span>{formatBaht(g.subtotalCents)}</span>
                  </div>
                  <div className="flex flex-col gap-3 p-3">
                    {g.items.map(({ id, product: p, quantity, variant, unitPriceCents }) => (
                      <div key={id} className="flex gap-3 text-sm">
                        <div className="size-20 shrink-0 bg-[#f7f7f7] p-1">
                          <ProductImage src={p.imageUrl} alt={p.title} />
                        </div>
                        <div>
                          <p className="line-clamp-2 font-bold">{p.title}</p>
                          {variant && <p>{t("checkout.option", { name: variant.name })}</p>}
                          <p className="font-bold text-deal">{formatBaht(unitPriceCents)}</p>
                          <p>{t("checkout.quantity", { count: quantity })}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <fieldset className="border-t p-3 text-sm">
                    <legend className="sr-only">{t("checkout.deliveryFor", { store: g.storeName })}</legend>
                    <p className="mb-2 font-bold">{t("checkout.deliveryFor", { store: g.storeName })}</p>
                    <div className="flex flex-col gap-1.5">
                      {g.options.map((o) => (
                        <label key={o.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border p-2", g.method?.id === o.id && "border-[#fbd8b4] bg-[#fcf5ee]")}>
                          <input
                            type="radio"
                            name={`ship-${g.key}`}
                            checked={g.method?.id === o.id}
                            disabled={checking}
                            onChange={() => requote({ shipping: { ...shipping, [g.key]: o.id } })}
                            className="accent-[#e77600]"
                          />
                          <span className="flex-1">
                            <span className="font-medium">{o.name}</span>{" "}
                            <span className="text-muted-foreground">{t("checkout.days", { min: o.minDays, max: o.maxDays })}</span>
                          </span>
                          <span className={cn("font-bold", !o.chargeCents && "text-success")}>{o.chargeCents ? formatBaht(o.chargeCents) : t("checkout.free")}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="h-fit rounded-lg border p-4 md:sticky md:top-4">{summary}</aside>
      </div>
    </div>
  );
}
