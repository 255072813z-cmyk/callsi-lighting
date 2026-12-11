import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/cyrillic-400.css";
import "@fontsource/inter/cyrillic-500.css";
import "@fontsource/inter/cyrillic-600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@/app/globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LocaleProvider } from "@/components/LocaleProvider";
import { siteFor } from "@/lib/data";
import { config } from "@/lib/config";
import { dict, type Locale } from "@/lib/i18n";

/** Root metadata for one language (each language has its own root layout so <html lang> is right). */
export function shellMeta(l: Locale): Metadata {
  const site = siteFor(l);
  return {
    metadataBase: new URL(config.siteUrl),
    title: { default: `${site.siteName} — ${dict(l).home.title}`, template: `%s · ${site.siteName}` },
    description: site.summary,
    applicationName: site.siteName,
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark", width: "device-width", initialScale: 1 };

export function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = dict(locale);
  return (
    <html lang={t.htmlLang}>
      <body>
        <LocaleProvider locale={locale}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{t.skip}</a>
          <SiteHeader brand={siteFor(locale).brand} />
          <main id="main">{children}</main>
          <SiteFooter locale={locale} />
        </LocaleProvider>
      </body>
    </html>
  );
}
