import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { marketplace } from "@repo/config";
import type { CSSProperties } from "react";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/lib/i18n/client";
import { getI18n, getLocale } from "@/lib/i18n/server";
import "./globals.css";

const thai = Noto_Sans_Thai({ subsets: ["thai", "latin"], variable: "--font-thai", weight: ["400", "500", "700", "800"] });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n("common");
  return { title: { default: t("site.title"), template: `%s | ${marketplace.name}` }, description: t("site.description") };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={thai.variable} style={marketplace.colors as CSSProperties}>
      <body className="min-h-screen">
        <I18nProvider locale={locale}>
          {children}
          <Toaster />
        </I18nProvider>
      </body>
    </html>
  );
}
