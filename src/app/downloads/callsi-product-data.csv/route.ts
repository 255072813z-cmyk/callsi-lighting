import { allSeries, categoryOf, section } from "@/lib/data";
import { SPEC_LABELS, VARIANT_ORDER } from "@/lib/specs";

export const dynamic = "force-static";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per model variant, English specs exactly as on the site. */
export function GET() {
  const vkeys = VARIANT_ORDER.filter((k) => k !== "lightColour" && k !== "control");
  const skeys = [...new Set(allSeries().flatMap((s) => s.specs.map((x) => x.key)))].filter((k) => !vkeys.includes(k));
  const rows: string[][] = [["Category", "Type", "Series", "Model", ...vkeys.map((k) => SPEC_LABELS[k]),
    ...skeys.map((k) => SPEC_LABELS[k] ?? k), "Power options", "Web page"]];
  for (const s of allSeries()) {
    const spec = (k: string) => s.specs.find((x) => x.key === k)?.value ?? "";
    for (const v of s.variants) {
      rows.push([section(s.section)?.title ?? s.section, categoryOf(s), s.name, v.model,
        ...vkeys.map((k) => v.specs[k] ?? spec(k)), ...skeys.map((k) => v.specs[k] ?? spec(k)),
        (s.powerOptions ?? []).join(" / "), `/products/${s.id}/`]);
    }
  }
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8" } });
}
