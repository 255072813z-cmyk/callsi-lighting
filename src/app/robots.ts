import type { MetadataRoute } from "next";
import { config } from "@/lib/config";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/spec-list/", "/zh/spec-list/", "/ru/spec-list/", "/zh/404/", "/ru/404/"] }],
    sitemap: `${config.siteUrl}/sitemap.xml`,
  };
}
