// Build-time data access (server components only). Everything comes from src/data, which holds English,
// site-safe data only (Chinese originals and review notes live in reports/source, never here). Other languages
// are the same records passed through src/i18n/data.json (see lib/translate.ts); filters (voltages, controls,
// power ranges) are always derived from the English record so every language filters the same way.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import catalogJson from "@/data/catalog.json";
import siteJson from "@/data/site.json";
import siteMediaJson from "@/data/site-media.json";
import { pic } from "./assets";
import type { Locale } from "./i18n";
import { deepTd, td, tv } from "./translate";
import { UI } from "@/i18n/ui";
import type { Category, Section, Series, SeriesCard } from "./types";

export const site = siteJson;
const siteCache: Partial<Record<Locale, typeof siteJson>> = {};
/** Company facts in a given language (certifications, phone and figures stay as they are). */
export const siteFor = (l: Locale) => (siteCache[l] ??= deepTd(l, siteJson));

const DIR = path.join(process.cwd(), "src", "data", "products");
const order = (catalogJson as { series: Record<string, { order: number }> }).series;

let cache: Series[] | null = null;
function englishSeries(): Series[] {
  if (!cache) {
    cache = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as Series)
      .sort((a, b) => (order[a.id]?.order ?? 0) - (order[b.id]?.order ?? 0));
  }
  return cache;
}

const mapVals = (o: Record<string, string>, f: (v: string) => string) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));

function localize(s: Series, l: Locale): Series {
  if (l === "en") return s;
  const labels = UI[l].specLabels;
  return {
    ...s, name: td(l, s.name), description: td(l, s.description), features: s.features.map((f) => td(l, f)),
    specs: s.specs.map((x) => ({ ...x, label: labels[x.key] ?? td(l, x.label), value: tv(l, x.value) })),
    variants: s.variants.map((v) => ({ ...v, specs: mapVals(v.specs, (x) => tv(l, x)) })),
    powerOptions: s.powerOptions?.map((p) => tv(l, p)) ?? null,
    images: s.images.map((i) => ({ ...i, label: td(l, i.label) })),
    patent: s.patent && { ...s.patent, label: td(l, s.patent.label) },
  };
}

const seriesCache: Partial<Record<Locale, Series[]>> = {};
export function allSeries(l: Locale = "en"): Series[] {
  return (seriesCache[l] ??= englishSeries().map((s) => localize(s, l)));
}

export function getSeries(id: string, l: Locale = "en"): Series | undefined {
  return allSeries(l).find((s) => s.id === id);
}

export function sections(l: Locale = "en"): Section[] {
  const s = (catalogJson as { sections: Record<string, Section> }).sections;
  const used = new Set(englishSeries().map((x) => x.section));
  return Object.values(s).filter((x) => used.has(x.slug)).sort((a, b) => a.order - b.order)
    .map((x) => l === "en" ? x : { ...x, title: td(l, x.title),
      categories: x.categories.map((c) => ({ ...c, name: td(l, c.name), blurb: td(l, c.blurb) })) });
}

export function section(slug: string, l: Locale = "en"): Section | undefined {
  return sections(l).find((s) => s.slug === slug);
}

const pageNo = (p: string) => Number(p.replace(/\D/g, "")) || 0;

/** The catalogue category a series sits under: the last category heading printed at or before its page. */
export function categoryOf(s: Series, l: Locale = "en"): string {
  if (s.productType === "power-supply" || s.productType === "controller") return td(l, "Power Supply & Control");
  const cats: Category[] = section(s.section, l)?.categories ?? [];
  let best: Category | undefined;
  for (const c of [...cats].sort((a, b) => pageNo(a.page) - pageNo(b.page)))
    if (pageNo(c.page) <= pageNo(s.catalogPage.pageId)) best = c;
  return best?.name ?? cats[0]?.name ?? section(s.section, l)?.title ?? "";
}

export function specValue(s: Series, key: string): string | null {
  return s.specs.find((x) => x.key === key)?.value ?? null;
}

const tokens = (v: string | null, re: RegExp) => (v ? [...new Set((v.match(re) ?? []).map((t) => t.toUpperCase()))] : []);

/** Voltages as printed, split into tokens: "DC12/24V/AC220V" → DC12V, DC24V, AC220V. A printed range stays a
 *  range ("AC185-265V"), never just its lower end. */
export function voltagesOf(s: Series): string[] {
  const v = specValue(s, "voltage") ?? specValue(s, "inputVoltageRange");
  if (!v) return [];
  const out = new Set<string>();
  for (const part of v.split("/")) {
    const m = part.trim().match(/^(AC|DC)?\s*(\d+(?:-\d+)?)V?$/i);
    if (m) {
      const kind = (m[1] ?? [...out].at(-1)?.slice(0, 2) ?? "").toUpperCase();
      out.add(`${kind}${m[2]}V`);
    } else if (/AC\d/.test(part)) out.add(part.trim().toUpperCase());
  }
  return [...out];
}

export function controlsOf(s: Series): string[] {
  const vals = [specValue(s, "control"), ...s.variants.map((v) => v.specs.control ?? null)];
  return [...new Set(vals.flatMap((v) => tokens(v, /On\/Off|DMX512/gi)))].map((t) => (t === "ON/OFF" ? "On/Off" : t));
}

/** "3W – 1000W" from the printed powers (series and variants). */
export function powerRangeOf(s: Series): string | null {
  const vals = [specValue(s, "power"), ...s.variants.map((v) => v.specs.power ?? null), ...(s.powerOptions ?? [])]
    .filter(Boolean).join(" ");
  const nums = (vals.match(/\d+(?:\.\d+)?(?=\s*W\b|\s*\/)/g) ?? []).map(Number).filter((n) => n > 0);
  if (!nums.length) return null;
  const lo = Math.min(...nums), hi = Math.max(...nums);
  return lo === hi ? `${lo}W` : `${lo}W – ${hi}W`;
}

export function heroImage(s: Series) {
  return s.images.find((i) => i.role === "product") ?? s.images.find((i) => i.role === "detail") ?? null;
}

export function variantSummary(v: Series["variants"][number], l: Locale = "en"): string {
  return [v.specs.power, v.specs.dimensions, v.specs.cutout && UI[l].product.cutout(v.specs.cutout), v.specs.beamAngle]
    .filter(Boolean).join(" · ");
}

/** Card for a series (s may be in any language; filters always come from the English record). */
export function card(s: Series, l: Locale = "en"): SeriesCard {
  const en = englishSeries().find((x) => x.id === s.id) ?? s;
  const h = heroImage(s);
  const sec = section(s.section, l);
  return {
    id: s.id, name: s.name, section: s.section, sectionTitle: sec?.title ?? s.section, category: categoryOf(s, l),
    productType: s.productType, models: s.models, ip: specValue(en, "ipRating"), voltages: voltagesOf(en),
    controls: controlsOf(en).map((c) => td(l, c)), powerRange: powerRangeOf(en),
    variants: s.variants.map((v) => ({ id: v.id, model: v.model, summary: variantSummary(v, l) })),
    powerOptions: s.powerOptions, pic: h ? pic(h, `${s.name} ${s.models.join(" / ")}`, 800) : null,
    patent: !!s.patent,
  };
}

export function allCards(l: Locale = "en"): SeriesCard[] {
  return allSeries(l).map((s) => card(s, l));
}

export function wechatQrs(l: Locale = "en") {
  const media = siteMediaJson as Record<string, { width: number; height: number; files: { w: number; h: number; path: string }[] }>;
  return siteFor(l).contact.wechatQr.map((q) => {
    const m = media[q.key];
    return m ? { label: q.label, pic: pic({ ...m, presentation: "studio-frame" }, q.label, 400) } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
}

export const stats = () => {
  const s = englishSeries();
  return {
    series: s.length,
    variants: s.reduce((a, x) => a + x.variants.length, 0),
    models: new Set(s.flatMap((x) => x.variants.map((v) => v.model))).size,
    sections: sections().length,
  };
};

/** "Full-CCT Dimming Power Supply — Dimming & Colour-Tuning Series" → ["Full-CCT Dimming Power Supply", "Dimming & …"] */
export function splitName(name: string): [string, string | null] {
  const i = name.indexOf(" — ");
  return i > 0 ? [name.slice(0, i), name.slice(i + 3)] : [name, null];
}
