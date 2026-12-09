import type { MetadataRoute } from "next";
import { allSeries } from "@/lib/data";
import { config } from "@/lib/config";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string) => `${config.siteUrl}${p}`;
  const page = (p: string, priority: number) => ({
    url: u(p), changeFrequency: "monthly" as const, priority,
    alternates: { languages: { en: u(p), "x-default": u(p) } },
  });
  return [
    page("/", 1), page("/products/", 0.9), page("/about/", 0.6), page("/contact/", 0.6), page("/downloads/", 0.5),
    ...allSeries().map((s) => page(`/products/${s.id}/`, 0.8)),
  ];
}
