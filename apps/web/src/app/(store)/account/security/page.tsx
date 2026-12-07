import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChangePasswordForm, VerifyEmailBanner } from "@/components/auth/password-forms";
import { requireSession } from "@/lib/api";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("account");
  return { title: t("security.title") };
}

export default async function SecurityPage() {
  const { user } = await requireSession("/account/security", { fresh: true });
  const { t } = await getI18n("account");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-5">
      <nav className="text-sm">
        <Link href="/account" className="link">{t("account.title")}</Link> › <span className="text-link-hover">{t("security.title")}</span>
      </nav>
      <h1 className="text-3xl font-medium">{t("security.title")}</h1>
      <div className="rounded-lg border bg-white p-5 text-sm">
        <h2 className="mb-1 font-bold">{t("security.email")}</h2>
        <p className="flex flex-wrap items-center gap-2">
          {user.email}
          {user.emailVerified && (
            <span className="flex items-center gap-1 font-bold text-success"><CheckCircle2 className="size-4" /> {t("security.verified")}</span>
          )}
        </p>
        {!user.emailVerified && <div className="mt-3"><VerifyEmailBanner email={user.email} /></div>}
      </div>
      <div className="rounded-lg border bg-white p-5 text-sm">
        <h2 className="mb-3 font-bold">{t("security.changePassword")}</h2>
        <ChangePasswordForm />
        <p className="mt-3 text-xs text-muted-foreground">
          {t("security.noPasswordPre")} <Link href="/forgot-password" className="link">{t("security.noPasswordLink")}</Link>{t("security.noPasswordPost")}
        </p>
      </div>
    </div>
  );
}
