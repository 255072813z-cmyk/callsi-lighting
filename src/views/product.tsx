import Link from "next/link";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { allSeries, card, categoryOf, getSeries, heroImage, section, siteFor, splitName } from "@/lib/data";
import { dict, lp, type Locale } from "@/lib/i18n";
import { pic } from "@/lib/assets";
import { config } from "@/lib/config";
import { Gallery } from "@/components/Gallery";
import { ProductView } from "@/components/ProductView";
import { Picture } from "@/components/Picture";
import { ProductCard } from "@/components/ProductGrid";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, meta } from "@/lib/seo";

export const productParams = () => allSeries().map((s) => ({ id: s.id }));

function describe(id: string, l: Locale) {
  const s = getSeries(id, l)!;
  const bits = [s.specs.find((x) => x.key === "power")?.value, s.specs.find((x) => x.key === "ipRating")?.value,
    s.specs.find((x) => x.key === "voltage")?.value].filter(Boolean).join(", ");
  return s.description ?? dict(l).product.describe(s.name, s.models.join(", "), siteFor(l).brand, bits);
}

export function productMeta(l: Locale, id: string) {
  const s = getSeries(id, l);
  if (!s) return {};
  const h = heroImage(s);
  return meta(l, { title: `${s.name} ${s.models[0]}`, description: describe(id, l), path: `/products/${id}/`,
    image: h ? pic(h, s.name, 1600).src : undefined });
}

export function ProductPage({ locale: l, id }: { locale: Locale; id: string }) {
  const t = dict(l).product;
  const site = siteFor(l);
  const s = getSeries(id, l);
  if (!s) notFound();
  const sec = section(s.section, l);
  const [title, subtitle] = splitName(s.name);
  const category = categoryOf(s, l);
  const P = (p: string) => lp(l, p);
  const alt = `${s.name} ${s.models.join(" / ")}`;
  const order = ["product", "detail", "dimension-drawing"];
  const gallery = s.images.filter((i) => order.includes(i.role))
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
    .map((i) => ({ ...pic(i, `${alt} — ${t.kind[i.role] ?? i.role}`, 1600), kind: i.role }));
  const swatches = s.images.filter((i) => i.role === "cct-swatch");
  const related = allSeries(l).filter((x) => x.section === s.section && x.id !== s.id).slice(0, 4).map((x) => card(x, l));
  const h = heroImage(s);
  const wa = config.whatsapp ? `https://wa.me/${config.whatsapp}?text=` : null;

  const productLd = {
    "@context": "https://schema.org", "@type": "Product", name: `${s.name} ${s.models[0]}`, sku: s.models[0],
    mpn: s.models[0], brand: { "@type": "Brand", name: site.brand }, category,
    description: describe(id, l), url: `${config.siteUrl}${P(`/products/${s.id}/`)}`,
    image: gallery.slice(0, 4).map((g) => g.src),
    additionalProperty: s.specs.map((x) => ({ "@type": "PropertyValue", name: x.label, value: x.value })),
  };

  const info = (
    <div>
      <p className="eyebrow">{category !== title ? category : sec?.title}</p>
      <h1 className="mt-2 text-[clamp(34px,4.2vw,52px)] font-semibold leading-[1.06] tracking-[-0.032em] text-balance">{title}</h1>
      {subtitle && <p className="mt-2 text-[19px] font-semibold tracking-[-0.016em] text-subtle">{subtitle}</p>}
      <p className="model mt-3 text-[17px] text-muted">{s.models.join(" · ")}</p>
      {s.patent && (
        <p className="mt-5 inline-flex flex-wrap items-center gap-x-2 rounded-full bg-white/[0.07] px-4 py-1.5 text-[13px]">
          <span className="font-semibold text-new">{s.patent.label}</span>
          <span className="num whitespace-nowrap text-muted">{s.patent.number}</span>
        </p>
      )}
    </div>
  );

  // Long copy lives in its own section below the selection, so the buying steps stay in the first screen.
  const overview = s.description || s.features.length > 0 ? (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      {s.description && (
        <p className="text-[19px] leading-[1.6] tracking-[-0.014em] text-ink/85 sm:text-[21px]">{s.description}</p>
      )}
      {s.features.length > 0 && (
        <ul className={`self-start border-b border-line ${s.description ? "" : "lg:col-span-2 sm:columns-2 sm:gap-x-10"}`}>
          {s.features.map((f) => (
            <li key={f} className="flex break-inside-avoid gap-3 border-t border-line py-3.5 text-[17px] leading-snug text-ink/90">
              <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" className="mt-[2px] shrink-0 text-accent">
                <path d="M3.2 8.4l3 2.9 6.6-6.8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

  const galleryNode = (
    <div>
      <Gallery pics={gallery} />
      {swatches.length > 0 && (
        <div className="mt-8">
          <p className="eyebrow-sm">{t.cctChart}</p>
          {/* one even row where there is room (13 chips), two rows of 7 where there is not */}
          <div style={{ "--n": Math.min(swatches.length, 13) } as CSSProperties}
            className="mt-3 grid grid-cols-7 gap-x-1.5 gap-y-3 sm:grid-cols-[repeat(var(--n),minmax(0,1fr))] lg:grid-cols-7 xl:grid-cols-[repeat(var(--n),minmax(0,1fr))]">
            {swatches.map((w) => (
              <figure key={w.key} className="min-w-0 text-center">
                <Picture pic={pic(w, w.label ?? t.cctAlt, 400)} sizes="64px" stage="none"
                  className="aspect-[3/4] overflow-hidden rounded-[8px]" imgClassName="object-cover" />
                {w.label && <figcaption className="num mt-1.5 text-[10px] tracking-[-0.01em] text-subtle">{w.label}</figcaption>}
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <JsonLd data={productLd} />
      <JsonLd data={breadcrumbLd([{ name: dict(l).nav.products, path: P("/products/") },
        { name: sec?.title ?? s.section, path: `${P("/products/")}?cat=${s.section}` }, { name: s.name, path: P(`/products/${s.id}/`) }])} />

      {/* local nav — sticks while the global nav scrolls away (as on apple.com product pages) */}
      <div className="local-nav glass sticky top-0 z-40 border-b border-white/[0.08]">
        <div className="container-x flex h-[52px] items-center justify-between gap-4">
          <p className="min-w-0 truncate text-[19px] font-semibold tracking-[-0.02em] sm:text-[21px]">
            {title} <span className="model ml-1 hidden text-[15px] font-normal text-subtle sm:inline">{s.models[0]}</span>
          </p>
          <nav aria-label={t.local} className="flex shrink-0 items-center gap-6 text-[12px]">
            <a href={overview ? "#overview" : "#top"} className="hidden text-ink/80 hover:text-ink md:inline">{t.overview}</a>
            <a href="#specs" className="hidden text-ink/80 hover:text-ink sm:inline">{t.techSpecs}</a>
            {s.variants.length > 1 && <a href="#compare" className="hidden text-ink/80 hover:text-ink md:inline">{t.compare}</a>}
            <a href="#buy" className="btn-primary btn-xs">{t.addToList}</a>
          </nav>
        </div>
      </div>

      <div className="container-x pt-6 sm:pt-8">
        <nav aria-label={t.breadcrumb} className="mb-6 text-[13px] text-subtle sm:mb-8">
          <Link href={P("/products/")} className="hover:text-ink">{dict(l).nav.products}</Link>
          <span className="mx-2 text-faint" aria-hidden="true">›</span>
          <Link href={`${P("/products/")}?cat=${s.section}`} className="hover:text-ink">{sec?.title}</Link>
        </nav>

        <ProductView seriesId={s.id} name={s.name} variants={s.variants} powerOptions={s.powerOptions} specs={s.specs}
          whatsapp={wa} thumb={h ? pic(h, alt, 400) : null} gallery={galleryNode} info={info} overview={overview}
          footnote={t.footnote(site.brand, site.certifications.join(", "), site.warranty)} />

        {related.length > 0 && (
          <section className="mt-24 sm:mt-32" aria-labelledby="more">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 id="more" className="t-title">{t.moreIn(sec?.title ?? "")}</h2>
              <Link href={`${P("/products/")}?cat=${s.section}`} className="link-more text-[17px]">{t.seeAll}</Link>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {related.map((c) => <ProductCard key={c.id} c={c} locale={l} sizes="(min-width: 1024px) 280px, 46vw" />)}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
