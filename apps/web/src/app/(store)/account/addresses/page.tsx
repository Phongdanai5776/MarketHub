import type { Metadata } from "next";
import Link from "next/link";
import { AddressBook } from "@/components/store/address-book";
import { requireSession, serverApi } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";
import type { Address } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("account");
  return { title: t("addresses.title") };
}

export default async function AddressesPage() {
  await requireSession("/account/addresses");
  const [addresses, { t }] = await Promise.all([serverApi<Address[]>("/api/addresses"), getI18n("account")]);
  return (
    <div className="mx-auto max-w-5xl p-5">
      <nav className="mb-2 text-sm">
        <Link href="/account" className="link">{t("account.title")}</Link> › <span className="text-link-hover">{t("addresses.title")}</span>
      </nav>
      <h1 className="mb-4 text-3xl font-medium">{t("addresses.title")}</h1>
      <AddressBook initial={addresses} />
    </div>
  );
}
