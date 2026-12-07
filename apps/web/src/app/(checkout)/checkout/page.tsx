import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerifyEmailBanner } from "@/components/auth/password-forms";
import { CheckoutForm } from "@/components/store/checkout-form";
import { requireSession, serverApi } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import type { Address, Cart } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("orders");
  return { title: t("checkout.title") };
}

export default async function CheckoutPage() {
  const { user } = await requireSession("/checkout", { fresh: true });
  const [cart, addresses] = await Promise.all([serverApi<Cart>("/api/cart"), serverApi<Address[]>("/api/addresses")]);
  if (cart.groups.length === 0 || cart.issues > 0) redirect("/cart");
  return (
    <>
      {!user.emailVerified && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <VerifyEmailBanner email={user.email} />
        </div>
      )}
      <CheckoutForm cart={cart} addresses={addresses} />
    </>
  );
}
