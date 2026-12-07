"use client";

import { ChevronRight, CircleUserRound, Menu } from "lucide-react";
import Link from "next/link";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n/client";
import { categoryLabel } from "@/lib/i18n/core";
import type { Category, SessionUser } from "@/lib/types";
import { LanguageSwitch } from "./language-switch";

export function NavDrawer({ categories, user }: { categories: Category[]; user: SessionUser | null }) {
  const { t, locale } = useI18n("common");
  const item = (href: string, label: string) => (
    <SheetClose asChild key={href}>
      <Link href={href} className="flex items-center justify-between px-8 py-3 text-sm hover:bg-accent">
        {label}
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
    </SheetClose>
  );

  return (
    <Sheet>
      <SheetTrigger className="flex items-center gap-1 rounded-sm border border-transparent px-2 py-1 text-sm font-bold hover:border-white">
        <Menu className="size-5" /> {t("nav.all")}
      </SheetTrigger>
      <SheetContent side="left" className="overflow-y-auto">
        <SheetTitle className="flex items-center gap-3 bg-nav-2 px-8 py-3 text-lg text-white">
          <CircleUserRound className="size-7" />
          {t("header.hello", { name: user ? user.name : t("header.signIn") })}
        </SheetTitle>
        <div className="py-2">
          <h3 className="px-8 pt-3 pb-1 text-lg font-bold">{t("nav.popular")}</h3>
          {item("/s?sort=relevance", t("nav.bestSellers"))}
          {item("/s?sort=newest", t("nav.newArrivals"))}
          {item("/s?sort=rating", t("nav.topRated"))}
        </div>
        <hr />
        <div className="py-2">
          <h3 className="px-8 pt-3 pb-1 text-lg font-bold">{t("nav.byCategory")}</h3>
          {categories.map((c) => item(`/s?category=${c.slug}`, categoryLabel(locale, c)))}
        </div>
        <hr />
        <div className="py-2">
          <h3 className="px-8 pt-3 pb-1 text-lg font-bold">{t("nav.helpSettings")}</h3>
          {item("/account", t("nav.yourAccount"))}
          {item("/orders", t("nav.orders"))}
          {user?.role === "admin" && item("/admin", t("header.admin"))}
          {!user && item("/signin", t("header.signIn"))}
          <div className="flex items-center justify-between px-8 py-3 text-sm">
            {t("header.language")}
            <LanguageSwitch className="flex gap-1 font-bold [&>button]:border-border" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
