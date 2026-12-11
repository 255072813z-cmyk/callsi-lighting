// Languages. English lives at the root URLs (/products/…), Chinese under /zh/ and Russian under /ru/.
import { UI, type Dict } from "@/i18n/ui";

export const LOCALES = ["en", "zh", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
/** Languages with a URL prefix (each gets its own copy of every page under app/[lang]). */
export const PREFIXED = ["zh", "ru"] as const;

export const isLocale = (s: string): s is Locale => (LOCALES as readonly string[]).includes(s);
export const asLocale = (s: string): Locale => (isLocale(s) ? s : "en");
export const dict = (l: Locale): Dict => UI[l];

/** "/products/" → "/zh/products/" (English keeps the bare path). */
export const lp = (l: Locale, path: string) => (l === "en" ? path : `/${l}${path === "/" ? "/" : path}`);

/** "/zh/products/x/" → { locale: "zh", rest: "/products/x/" } */
export function splitPath(pathname: string): { locale: Locale; rest: string } {
  const m = pathname.match(/^\/(zh|ru)(\/.*)?$/);
  return m ? { locale: m[1] as Locale, rest: m[2] || "/" } : { locale: "en", rest: pathname || "/" };
}

/** Short labels for the language switcher, each written in its own language. */
export const LANG_LABEL: Record<Locale, string> = { en: "EN", zh: "中文", ru: "RU" };
