/**
 * Tiny i18n: Thai (default) and English for the storefront. The back office stays Thai.
 * Messages live in ./messages/<namespace>.ts; each namespace has a th and an en dictionary with the same keys.
 * Product data (titles, descriptions, reviews) is shown as entered.
 */
import { dictionaries, type Namespace } from "./messages";
import { currencies, defaultCurrency, marketplace } from "@repo/config";

export const LOCALES = ["th", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "th";
/** Cookie the language switch writes; read on the server for every request */
export const LOCALE_COOKIE = "lang";

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** BCP-47 tag for Intl: Thai uses the Buddhist calendar, English the Gregorian one */
export const intlLocale = (l: Locale) => (l === "th" ? "th-TH" : "en-GB");

/** Placeholders look like {name}. */
export type Vars = Record<string, string | number>;

export type Key<N extends Namespace> = keyof (typeof dictionaries)[N]["th"] & string;
export type Translate<N extends Namespace> = (key: Key<N>, vars?: Vars) => string;

export function translator<N extends Namespace>(ns: N, locale: Locale): Translate<N> {
  const dict = dictionaries[ns][locale] as Record<string, string>;
  const fallback = dictionaries[ns].th as Record<string, string>;
  return (key, vars) => {
    let s = (dict[key] ?? fallback[key] ?? key).replaceAll("{marketplace}", marketplace.name);
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

/** Money, dates and numbers in the visitor's language (prices are always in baht). */
export function formatters(locale: Locale) {
  const tag = intlLocale(locale);
  const money = new Intl.NumberFormat(tag, { style: "currency", currency: defaultCurrency, currencyDisplay: "narrowSymbol" });
  const minorUnits = 10 ** currencies[defaultCurrency].minorUnitDigits;
  return {
    formatBaht: (cents: number) => money.format(cents / minorUnits),
    formatDate: (d: string | Date, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) =>
      new Intl.DateTimeFormat(tag, opts).format(new Date(d)),
    formatNumber: (n: number) => n.toLocaleString(tag),
  };
}

export type I18n<N extends Namespace> = { locale: Locale; t: Translate<N> } & ReturnType<typeof formatters>;

export function makeI18n<N extends Namespace>(ns: N, locale: Locale): I18n<N> {
  return { locale, t: translator(ns, locale), ...formatters(locale) };
}

/** Label for a category: English by slug when the visitor reads English, else the name from the database. */
export function categoryLabel(locale: Locale, c: { slug: string; name: string }) {
  if (locale === "th") return c.name;
  return (dictionaries.common.en as Record<string, string>)[`cat.${c.slug}`] ?? c.name;
}
