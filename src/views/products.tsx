import { Suspense } from "react";
import { allCards, allSeries, heroImage, sections, site } from "@/lib/data";
import { dict, type Locale } from "@/lib/i18n";
import { pic } from "@/lib/assets";
import { ProductBrowser, type SectionOpt } from "@/components/ProductBrowser";
import { ProductGrid } from "@/components/ProductGrid";
import { meta } from "@/lib/seo";

export const productsMeta = (l: Locale) => meta(l, {
  title: dict(l).products.title, description: dict(l).products.desc(site.brand), path: "/products/",
});

export function ProductsPage({ locale: l }: { locale: Locale }) {
  const t = dict(l).products;
  const cards = allCards(l);
  const all = allSeries(l);
  const secs: SectionOpt[] = sections(l).map((sec) => {
    const members = all.filter((s) => s.section === sec.slug);
    const lead = members.find((s) => heroImage(s)?.presentation === "cutout") ?? members[0];
    const img = lead && heroImage(lead);
    return { value: sec.slug, label: sec.title, count: members.length, pic: img ? pic(img, sec.title, 400) : null };
  });
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <h1 className="h-display">{t.h1}</h1>
      <p className="t-lead mt-4 max-w-[720px] text-balance">
        {t.lead(site.brand)[0]} <b>{t.lead(site.brand)[1]}</b>
      </p>
      <div className="mt-10 sm:mt-12">
        {/* Static HTML shows the full list (good for search engines); filters take over in the browser. */}
        <Suspense fallback={<ProductGrid cards={cards} locale={l} />}>
          <ProductBrowser cards={cards} sections={secs} />
        </Suspense>
      </div>
    </div>
  );
}
