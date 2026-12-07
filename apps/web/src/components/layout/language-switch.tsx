"use client";

import { useI18n, useSetLocale } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/core";

const label = { th: "ไทย", en: "English" } as const;

/** TH / EN toggle in the header; the choice is stored in a cookie. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { locale, t } = useI18n("common");
  const setLocale = useSetLocale();
  return (
    <div role="group" aria-label={t("header.language")} className={className ?? "flex items-center gap-0.5 text-sm font-bold"}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={locale === l}
          title={label[l]}
          onClick={() => locale !== l && setLocale(l)}
          className={`rounded-sm border px-1.5 py-1 ${locale === l ? "border-white" : "border-transparent opacity-70 hover:opacity-100"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
