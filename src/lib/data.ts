// Build-time data access (server components only). Everything comes from src/data, which holds English,
// site-safe data only (Chinese originals and review notes live in reports/source, never here).
import "server-only";
import fs from "node:fs";
import path from "node:path";
import catalogJson from "@/data/catalog.json";
import siteJson from "@/data/site.json";
import siteMediaJson from "@/data/site-media.json";
import { pic } from "./assets";
import type { Category, Section, Series, SeriesCard } from "./types";

export const site = siteJson;

const DIR = path.join(process.cwd(), "src", "data", "products");
const order = (catalogJson as { series: Record<string, { order: number }> }).series;

let cache: Series[] | null = null;
export function allSeries(): Series[] {
  if (!cache) {
    cache = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as Series)
      .sort((a, b) => (order[a.id]?.order ?? 0) - (order[b.id]?.order ?? 0));
  }
  return cache;
}

export function getSeries(id: string): Series | undefined {
  return allSeries().find((s) => s.id === id);
}

export function sections(): Section[] {
  const s = (catalogJson as { sections: Record<string, Section> }).sections;
  const used = new Set(allSeries().map((x) => x.section));
  return Object.values(s).filter((x) => used.has(x.slug)).sort((a, b) => a.order - b.order);
}

export function section(slug: string): Section | undefined {
  return sections().find((s) => s.slug === slug);
}

const pageNo = (p: string) => Number(p.replace(/\D/g, "")) || 0;

/** The catalogue category a series sits under: the last category heading printed at or before its page. */
export function categoryOf(s: Series): string {
  if (s.productType === "power-supply" || s.productType === "controller") return "Power Supply & Control";
  const cats: Category[] = section(s.section)?.categories ?? [];
  let best: Category | undefined;
  for (const c of [...cats].sort((a, b) => pageNo(a.page) - pageNo(b.page)))
    if (pageNo(c.page) <= pageNo(s.catalogPage.pageId)) best = c;
  return best?.name ?? cats[0]?.name ?? section(s.section)?.title ?? "";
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

export function variantSummary(v: Series["variants"][number]): string {
  return [v.specs.power, v.specs.dimensions, v.specs.cutout && `cut-out ${v.specs.cutout}`, v.specs.beamAngle]
    .filter(Boolean).join(" · ");
}

export function card(s: Series): SeriesCard {
  const h = heroImage(s);
  const sec = section(s.section);
  return {
    id: s.id, name: s.name, section: s.section, sectionTitle: sec?.title ?? s.section, category: categoryOf(s),
    productType: s.productType, models: s.models, ip: specValue(s, "ipRating"), voltages: voltagesOf(s),
    controls: controlsOf(s), powerRange: powerRangeOf(s),
    variants: s.variants.map((v) => ({ id: v.id, model: v.model, summary: variantSummary(v) })),
    powerOptions: s.powerOptions, pic: h ? pic(h, `${s.name} ${s.models.join(" / ")}`, 800) : null,
    patent: !!s.patent,
  };
}

export function allCards(): SeriesCard[] {
  return allSeries().map(card);
}

export function wechatQrs() {
  const media = siteMediaJson as Record<string, { width: number; height: number; files: { w: number; h: number; path: string }[] }>;
  return site.contact.wechatQr.map((q) => {
    const m = media[q.key];
    return m ? { label: q.label, pic: pic({ ...m, presentation: "studio-frame" }, q.label, 400) } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
}

export const stats = () => {
  const s = allSeries();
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
