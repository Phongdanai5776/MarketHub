"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo } from "react";
import { DEFAULT_LOCALE, type Locale, LOCALE_COOKIE, makeI18n } from "./core";
import type { Namespace } from "./messages";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Set once in the root layout from the cookie, so client components render in the same language. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** For client components: `const { t, formatBaht } = useI18n("shop")` */
export function useI18n<N extends Namespace>(ns: N) {
  const locale = useContext(LocaleContext);
  return useMemo(() => makeI18n(ns, locale), [ns, locale]);
}

/** Saves the choice for a year and re-renders the page on the server in the new language. */
export function useSetLocale() {
  const router = useRouter();
  return useCallback(
    (l: Locale) => {
      document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = l;
      router.refresh();
    },
    [router],
  );
}
