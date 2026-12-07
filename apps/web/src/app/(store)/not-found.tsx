import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n("shop");
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 p-16 text-center">
      <h1 className="text-3xl font-bold">{t("notFound.title")}</h1>
      <p className="text-muted-foreground">{t("notFound.hint")}</p>
      <Link href="/" className="link">{t("notFound.home")}</Link>
    </div>
  );
}
