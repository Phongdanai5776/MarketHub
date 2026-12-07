import { Heart, LayoutDashboard, MapPin, Package, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { VerifyEmailBanner } from "@/components/auth/password-forms";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { requireSession } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("account");
  return { title: t("account.title") };
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const { verified } = await searchParams;
  const { user } = await requireSession("/account", { fresh: true });
  const { t } = await getI18n("account");
  const tiles = [
    { href: "/orders", icon: Package, title: t("account.orders.title"), desc: t("account.orders.desc") },
    { href: "/account/addresses", icon: MapPin, title: t("account.addresses.title"), desc: t("account.addresses.desc") },
    { href: "/lists", icon: Heart, title: t("account.lists.title"), desc: t("account.lists.desc") },
    { href: "/account/security", icon: ShieldCheck, title: t("account.security.title"), desc: `${user.email}${user.emailVerified ? "" : t("account.security.unverified")}` },
    ...(user.role === "admin"
      ? [{ href: "/admin", icon: LayoutDashboard, title: t("account.admin.title"), desc: t("account.admin.desc") }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-5xl p-5">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-3xl font-medium">{t("account.title")}</h1>
        <SignOutButton />
      </div>
      {verified && user.emailVerified && (
        <div className="mb-4 rounded-lg border border-success/40 bg-white p-4 text-sm font-bold text-success">{t("account.verified")}</div>
      )}
      {!user.emailVerified && <div className="mb-4"><VerifyEmailBanner email={user.email} /></div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <Link key={tile.href} href={tile.href} className="flex gap-4 rounded-lg border bg-white p-5 hover:bg-accent">
            <tile.icon className="size-10 shrink-0 text-nav-3" strokeWidth={1.25} />
            <div>
              <h2 className="text-lg">{tile.title}</h2>
              <p className="text-sm text-muted-foreground">{tile.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
