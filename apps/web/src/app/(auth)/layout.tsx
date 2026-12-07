import { marketplace } from "@repo/config";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { getI18n } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getI18n("common");
  return (
    <div className="flex min-h-screen flex-col items-center bg-white px-4 py-4">
      <Logo dark className="mb-4 text-3xl" />
      <div className="w-full max-w-[350px]">{children}</div>
      <div className="mt-auto w-full border-t pt-6 text-center text-xs text-muted-foreground">
        <div className="mb-2 flex justify-center gap-6 text-link">
          <Link href="/">{t("footer.terms")}</Link>
          <Link href="/">{t("footer.privacy")}</Link>
          <Link href="/">{t("footer.helpCenter")}</Link>
        </div>
        © {new Date().getFullYear()} {marketplace.companyName}
      </div>
    </div>
  );
}
