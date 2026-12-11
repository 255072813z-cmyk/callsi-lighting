// Catalogue data in other languages: a lookup in src/i18n/data.json keyed by the English string. Printed values
// that are not in the table (numbers, units, model codes) pass through, with only the few words inside them
// ("to", "OD", "ID") translated by the language's valueWords rules.
import dataJson from "@/i18n/data.json";
import { UI } from "@/i18n/ui";
import type { Locale } from "./i18n";

const table = dataJson as unknown as Record<string, { zh?: string; ru?: string }>;

/** Translate a catalogue string (name, description, feature, section, company text). */
export function td(l: Locale, s: string): string;
export function td(l: Locale, s: string | null): string | null;
export function td(l: Locale, s: string | null): string | null {
  if (l === "en" || !s) return s;
  return table[s]?.[l] ?? s;
}

/** Translate a printed spec value. */
export function tv(l: Locale, v: string): string {
  if (l === "en" || !v) return v;
  const hit = table[v]?.[l];
  if (hit) return hit;
  return UI[l].valueWords.reduce((out, [re, rep]) => out.replace(re, rep), v);
}

/** Translate every string inside a JSON value (used for site.json). Keys starting with "_" are dropped. */
export function deepTd<T>(l: Locale, x: T): T {
  if (l === "en") return x;
  if (typeof x === "string") return td(l, x) as T;
  if (Array.isArray(x)) return x.map((y) => deepTd(l, y)) as T;
  if (x && typeof x === "object")
    return Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, deepTd(l, v)])) as T;
  return x;
}
