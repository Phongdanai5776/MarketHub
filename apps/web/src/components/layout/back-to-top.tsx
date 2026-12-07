"use client";

import { useI18n } from "@/lib/i18n/client";

export function BackToTop() {
  const { t } = useI18n("common");
  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="w-full bg-nav-3 py-4 text-sm hover:bg-[#485769]"
    >
      {t("backToTop")}
    </button>
  );
}
