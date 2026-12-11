import { allSeries, categoryOf, section } from "@/lib/data";
import { VARIANT_ORDER } from "@/lib/specs";
import { dict, lp, type Locale } from "@/lib/i18n";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per model variant, specs exactly as on the site in that language. */
export function productCsv(l: Locale) {
  const t = dict(l);
  const SPEC_LABELS = t.specLabels;
  const vkeys = VARIANT_ORDER.filter((k) => k !== "lightColour" && k !== "control");
  const skeys = [...new Set(allSeries(l).flatMap((s) => s.specs.map((x) => x.key)))].filter((k) => !vkeys.includes(k));
  const rows: string[][] = [[t.csv.category, t.csv.type, t.csv.series, t.csv.model, ...vkeys.map((k) => SPEC_LABELS[k]),
    ...skeys.map((k) => SPEC_LABELS[k] ?? k), t.csv.powerOptions, t.csv.page]];
  for (const s of allSeries(l)) {
    const spec = (k: string) => s.specs.find((x) => x.key === k)?.value ?? "";
    for (const v of s.variants) {
      rows.push([section(s.section, l)?.title ?? s.section, categoryOf(s, l), s.name, v.model,
        ...vkeys.map((k) => v.specs[k] ?? spec(k)), ...skeys.map((k) => v.specs[k] ?? spec(k)),
        (s.powerOptions ?? []).join(" / "), lp(l, `/products/${s.id}/`)]);
    }
  }
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8" } });
}
