import type { Metadata } from "next";
import { config } from "./config";
import { dict, LOCALES, lp, type Locale } from "./i18n";
import { td } from "./translate";
import siteJson from "@/data/site.json";

/** Every language version of a path, for hreflang (x-default = English). */
export function alternates(path: string) {
  const u = (l: Locale) => `${config.siteUrl}${lp(l, path)}`;
  return {
    ...Object.fromEntries(LOCALES.map((l) => [dict(l).htmlLang, u(l)])),
    "x-default": u("en"),
  } as Record<string, string>;
}

/** Page metadata with canonical + hreflang links to the other languages. `path` is the English path. */
export function meta(l: Locale, { title, description, path, image }:
  { title?: string; description: string; path: string; image?: string }): Metadata {
  const url = `${config.siteUrl}${lp(l, path)}`;
  const siteName = td(l, siteJson.siteName);
  return {
    ...(title ? { title } : {}), description,
    alternates: { canonical: url, languages: alternates(path) },
    openGraph: { type: "website", url, siteName, title: title ?? siteName, description,
      locale: dict(l).ogLocale, images: image ? [{ url: image }] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title: title ?? siteName, description,
      images: image ? [image] : undefined },
  };
}

export function organizationLd(l: Locale = "en") {
  const c = siteJson.contact;
  return {
    "@context": "https://schema.org", "@type": "Organization", name: td(l, siteJson.siteName), brand: siteJson.brand,
    url: `${config.siteUrl}${lp(l, "/")}`, telephone: c.phone, foundingDate: "2014-06",
    ...(config.email ? { email: config.email } : {}),
    address: { "@type": "PostalAddress", streetAddress: "32F, Huayi Plaza, Guzhen Town", addressLocality: "Zhongshan",
      addressRegion: "Guangdong", addressCountry: "CN" },
  };
}

/** `path` values here are already language-prefixed. */
export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${config.siteUrl}${it.path}` })),
  };
}
