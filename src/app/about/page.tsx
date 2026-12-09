import Link from "next/link";
import { site } from "@/lib/data";
import { JsonLd } from "@/components/JsonLd";
import { meta, organizationLd } from "@/lib/seo";

export const metadata = meta({ title: "About", description: `${site.brand}: founded 2014 in Guzhen, Zhongshan — design, R&D, production, sales and service of LED architectural lighting.`, path: "/about/" });

export default function AboutPage() {
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <JsonLd data={organizationLd()} />
      <p className="eyebrow">About {site.brand}</p>
      <h1 className="h-display mt-3 max-w-[16ch] text-balance">{site.slogan}</h1>

      <div className="mt-14 grid gap-12 sm:mt-20 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
        <div className="grid gap-6 text-[19px] leading-[1.55] tracking-[-0.014em] text-ink/90 sm:text-[21px]">
          {site.about.map((p) => <p key={p}>{p}</p>)}
        </div>
        <div className="tile self-start p-8 sm:p-10">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-8">
            {site.facts.map((f) => (
              <div key={f.label} className="@container flex flex-col-reverse">
                <dt className="mt-2 text-[14px] text-muted">{f.label}</dt>
                <dd className="num whitespace-nowrap text-[length:min(44px,20cqw)] font-semibold leading-none tracking-[-0.035em]">{f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-9 border-t border-line pt-7">
            <p className="eyebrow-sm">Certifications</p>
            <p className="mt-2 text-[24px] font-semibold tracking-[-0.022em]">{site.certifications.join(" · ")}</p>
            <p className="mt-5 eyebrow-sm">Warranty</p>
            <p className="mt-2 text-[24px] font-semibold tracking-[-0.022em]">{site.warranty}</p>
          </div>
        </div>
      </div>

      <section className="mt-24 sm:mt-32" aria-labelledby="pillars">
        <h2 id="pillars" className="t-headline">How we work.</h2>
        <div className="mt-10 grid gap-4 sm:gap-5 md:grid-cols-3">
          {site.pillars.map((p) => (
            <div key={p.title} className="tile reveal p-8 sm:p-10">
              <h3 className="t-title">{p.title}</h3>
              <p className="t-body mt-4">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-24 grid gap-4 sm:mt-32 sm:gap-5 md:grid-cols-2" aria-label="Locations">
        <div className="tile p-8 sm:p-10">
          <p className="eyebrow-sm">Office</p>
          <p className="mt-3 text-[21px] font-semibold leading-snug tracking-[-0.018em]">{site.contact.office}</p>
        </div>
        <div className="tile p-8 sm:p-10">
          <p className="eyebrow-sm">Factory</p>
          <p className="mt-3 text-[21px] font-semibold leading-snug tracking-[-0.018em]">{site.contact.factory}</p>
        </div>
      </section>
      <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4">
        <Link href="/contact/" className="btn-primary btn-lg">Contact us</Link>
        <Link href="/products/" className="link-more text-[19px]">Browse products</Link>
      </div>
    </div>
  );
}
