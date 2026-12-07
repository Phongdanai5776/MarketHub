import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, isLocale, type Locale, LOCALE_COOKIE, makeI18n } from "./core";
import type { Namespace } from "./messages";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** For server components: `const { t, formatBaht, formatDate } = await getI18n("shop")` */
export async function getI18n<N extends Namespace>(ns: N) {
  return makeI18n(ns, await getLocale());
}
