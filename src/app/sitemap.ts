import type { MetadataRoute } from "next";
import { allSeries } from "@/lib/data";
import { config } from "@/lib/config";
import { LOCALES, lp } from "@/lib/i18n";
import { alternates } from "@/lib/seo";

export const dynamic = "force-static";

/** Every page in every language, each listing its other-language versions (hreflang). */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [string, number][] = [
    ["/", 1], ["/products/", 0.9], ["/about/", 0.6], ["/contact/", 0.6], ["/downloads/", 0.5],
    ...allSeries().map((s): [string, number] => [`/products/${s.id}/`, 0.8]),
  ];
  return LOCALES.flatMap((l) => pages.map(([p, priority]) => ({
    url: `${config.siteUrl}${lp(l, p)}`, changeFrequency: "monthly" as const, priority,
    alternates: { languages: alternates(p) },
  })));
}
