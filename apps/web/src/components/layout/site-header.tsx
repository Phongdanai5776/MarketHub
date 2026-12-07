import { ChevronDown, MapPin, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getSession, serverApi } from "@/lib/api";
import { categoryLabel } from "@/lib/i18n/core";
import { getI18n } from "@/lib/i18n/server";
import type { Cart, Category } from "@/lib/types";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";
import { NavDrawer } from "./nav-drawer";
import { SearchBar } from "./search-bar";
import { SignOutButton } from "./sign-out-button";

export async function SiteHeader() {
  const [session, categories, { t, locale }] = await Promise.all([
    getSession(),
    serverApi<Category[]>("/api/categories").catch(() => [] as Category[]),
    getI18n("common"),
  ]);
  // Guests have a cart too (cookie), so the badge shows for everyone
  const cart = await serverApi<Cart>("/api/cart").catch(() => null);
  const user = session?.user ?? null;
  const firstName = user?.name.split(" ")[0];

  return (
    <header className="sticky top-0 z-40 text-white">
      {/* Main bar */}
      <div className="flex h-[60px] items-center gap-1 bg-nav px-2 whitespace-nowrap sm:gap-2 sm:px-4">
        <Logo />

        <Link href="/account" className="hidden shrink-0 items-end gap-0.5 rounded-sm border border-transparent px-2 py-1 hover:border-white lg:flex">
          <MapPin className="mb-0.5 size-4" />
          <span className="flex flex-col leading-tight">
            <span className="text-xs text-[#ccc]">{t("header.deliverTo", { name: firstName ?? "" })}</span>
            <span className="text-sm font-bold">{t("header.location")}</span>
          </span>
        </Link>

        <div className="mx-1 flex-1 sm:mx-2">
          <Suspense>
            <SearchBar categories={categories} />
          </Suspense>
        </div>

        <LanguageSwitch className="hidden items-center gap-0.5 text-sm font-bold md:flex" />

        {/* Account & Lists with hover menu */}
        <div className="group relative">
          <Link
            href={user ? "/account" : "/signin"}
            className="flex flex-col rounded-sm border border-transparent px-2 py-1 leading-tight hover:border-white"
          >
            <span className="text-xs">{t("header.hello", { name: firstName ?? t("header.signIn") })}</span>
            <span className="flex items-center text-sm font-bold">
              {t("header.accountLists")} <ChevronDown className="size-3" />
            </span>
          </Link>
          <div className="invisible absolute top-full right-0 z-50 w-[min(420px,80vw)] rounded-sm bg-white p-5 text-foreground opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
            {!user && (
              <div className="mb-4 flex flex-col items-center gap-1 border-b pb-4">
                <Button asChild variant="cta" className="w-56">
                  <Link href="/signin">{t("header.signIn")}</Link>
                </Button>
                <span className="text-xs">
                  {t("header.newCustomer")}{" "}
                  <Link href="/register" className="link">
                    {t("header.startHere")}
                  </Link>
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-6 text-sm">
              <div className="flex flex-col gap-1.5">
                <h4 className="font-bold">{t("header.yourLists")}</h4>
                <Link href="/lists" className="hover:text-link-hover hover:underline">{t("header.wishlist")}</Link>
              </div>
              <div className="flex flex-col gap-1.5 border-l pl-6">
                <h4 className="font-bold">{t("header.yourAccount")}</h4>
                <Link href="/account" className="hover:text-link-hover hover:underline">{t("header.account")}</Link>
                <Link href="/orders" className="hover:text-link-hover hover:underline">{t("header.orders")}</Link>
                <Link href="/account/addresses" className="hover:text-link-hover hover:underline">{t("header.addresses")}</Link>
                {user?.role === "admin" && (
                  <Link href="/admin" className="hover:text-link-hover hover:underline">{t("header.admin")}</Link>
                )}
                {user && <SignOutButton className="text-left hover:text-link-hover hover:underline" />}
              </div>
            </div>
          </div>
        </div>

        <Link href="/orders" className="hidden flex-col rounded-sm border border-transparent px-2 py-1 leading-tight hover:border-white lg:flex">
          <span className="text-xs">{t("header.returns")}</span>
          <span className="text-sm font-bold">{t("header.andOrders")}</span>
        </Link>

        <Link href="/cart" className="flex items-end rounded-sm border border-transparent px-2 py-1 hover:border-white">
          <span className="relative">
            <ShoppingCart className="size-9" strokeWidth={1.5} />
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-base font-bold text-buy">{cart?.count ?? 0}</span>
          </span>
          <span className="hidden text-sm font-bold sm:inline">{t("header.cart")}</span>
        </Link>
      </div>

      {/* Sub navigation */}
      <nav className="scrollbar-none flex h-[39px] items-center gap-1 overflow-x-auto bg-nav-2 px-2 text-sm whitespace-nowrap">
        <NavDrawer categories={categories} user={user} />
        {categories.map((c) => (
          <Link key={c.id} href={`/s?category=${c.slug}`} className="rounded-sm border border-transparent px-2 py-1 hover:border-white">
            {categoryLabel(locale, c)}
          </Link>
        ))}
      </nav>
    </header>
  );
}
