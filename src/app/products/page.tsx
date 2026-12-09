import { Suspense } from "react";
import { allCards, allSeries, heroImage, sections, site } from "@/lib/data";
import { pic } from "@/lib/assets";
import { ProductBrowser, type SectionOpt } from "@/components/ProductBrowser";
import { ProductGrid } from "@/components/ProductGrid";
import { meta } from "@/lib/seo";

export const metadata = meta({
  title: "Products",
  description: `All ${site.brand} LED lighting series — linear lights, wall washers, floodlights, pixel dots, underwater, inground, tunnel and high bay lights, with full technical specifications.`,
  path: "/products/",
});

export default function ProductsPage() {
  const cards = allCards();
  const all = allSeries();
  const secs: SectionOpt[] = sections().map((sec) => {
    const members = all.filter((s) => s.section === sec.slug);
    const lead = members.find((s) => heroImage(s)?.presentation === "cutout") ?? members[0];
    const img = lead && heroImage(lead);
    return { value: sec.slug, label: sec.title, count: members.length, pic: img ? pic(img, sec.title, 400) : null };
  });
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <h1 className="h-display">Products.</h1>
      <p className="t-lead mt-4 max-w-[720px] text-balance">
        Every series and model from the {site.brand} catalogue — <b>with specifications as printed.</b>
      </p>
      <div className="mt-10 sm:mt-12">
        {/* Static HTML shows the full list (good for search engines); filters take over in the browser. */}
        <Suspense fallback={<ProductGrid cards={cards} />}>
          <ProductBrowser cards={cards} sections={secs} />
        </Suspense>
      </div>
    </div>
  );
}
