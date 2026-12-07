import type { Metadata } from "next";
import { CartView } from "@/components/store/cart-view";
import { getSession, serverApi } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import type { Cart } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("orders");
  return { title: t("cart.title") };
}

/** Guests have a cart too (cookie); it joins their account when they sign in */
export default async function CartPage() {
  const [session, cart] = await Promise.all([getSession(), serverApi<Cart>("/api/cart")]);
  return <CartView initial={cart} signedIn={!!session} />;
}
