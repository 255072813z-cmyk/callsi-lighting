import type { Metadata } from "next";
import { config } from "./config";
import siteJson from "@/data/site.json";

/** Page metadata with canonical + hreflang (the site is English-only: en and x-default point to the same URL). */
export function meta({ title, description, path, image }:
  { title?: string; description: string; path: string; image?: string }): Metadata {
  const url = `${config.siteUrl}${path}`;
  return {
    ...(title ? { title } : {}), description,
    alternates: { canonical: url, languages: { en: url, "x-default": url } },
    openGraph: { type: "website", url, siteName: siteJson.siteName, title: title ?? siteJson.siteName, description,
      locale: "en_US", images: image ? [{ url: image }] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title: title ?? siteJson.siteName, description,
      images: image ? [image] : undefined },
  };
}

export function organizationLd() {
  const c = siteJson.contact;
  return {
    "@context": "https://schema.org", "@type": "Organization", name: siteJson.siteName, brand: siteJson.brand,
    url: config.siteUrl, telephone: c.phone, foundingDate: "2014-06",
    ...(config.email ? { email: config.email } : {}),
    address: { "@type": "PostalAddress", streetAddress: "32F, Huayi Plaza, Guzhen Town", addressLocality: "Zhongshan",
      addressRegion: "Guangdong", addressCountry: "CN" },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${config.siteUrl}${it.path}` })),
  };
}
