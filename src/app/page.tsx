import Link from "next/link";
import { allSeries, getSeries, heroImage, sections, site, splitName, stats } from "@/lib/data";
import { pic } from "@/lib/assets";
import { Picture } from "@/components/Picture";
import { CctSlider } from "@/components/CctSlider";
import { JsonLd } from "@/components/JsonLd";
import { Nobr } from "@/components/Nobr";
import { meta, organizationLd } from "@/lib/seo";

export const metadata = meta({ description: site.summary, path: "/" });

const HERO_ID = "jls-tgf011";
const PATENT_ID = "jls-xt2223a48";
const CONTROL_IDS = ["jls-plc24v-400w", "jls-4g-plc10kw"];
// Category bento on six columns, 2 + 3 + 2 tiles: long luminaires get half-width tiles, the middle row thirds.
// On two columns (tablet) the two compact categories share a row.
const THIRDS = new Set(["chain-lights-floodlights", "window-tree-wall-lights", "pixel-dots"]);
const NARROW = new Set(["window-tree-wall-lights", "pixel-dots"]);

export default function Home() {
  const st = stats();
  const all = allSeries();
  const hero = getSeries(HERO_ID) ?? all[0];
  const heroImg = heroImage(hero);
  const patent = getSeries(PATENT_ID);
  const patentImg = patent ? heroImage(patent) : null;
  const control = CONTROL_IDS.map((id) => getSeries(id)).filter((s): s is NonNullable<typeof s> => !!s);
  const secs = sections().map((sec) => {
    const members = all.filter((s) => s.section === sec.slug);
    const lead = members.find((s) => heroImage(s)?.presentation === "cutout") ?? members[0];
    const img = lead && heroImage(lead);
    return { sec, count: members.length, narrow: NARROW.has(sec.slug), third: THIRDS.has(sec.slug),
      pic: img ? pic(img, `${sec.title} — ${lead.name}`, 1600) : null };
  });

  return (
    <>
      <JsonLd data={organizationLd()} />

      {/* ------------------------------------------------------------------ hero */}
      <section className="relative overflow-hidden" aria-labelledby="hero-title">
        <div aria-hidden="true" className="bloom pointer-events-none absolute inset-x-0 top-0 h-[min(1200px,140vw)]
          bg-[radial-gradient(55%_42%_at_50%_68%,rgb(255_176_102/0.20),rgb(255_176_102/0.05)_55%,transparent_75%)]" />
        <div className="container-x relative pt-[clamp(44px,7.5vw,104px)] text-center">
          <p className="eyebrow rise">{site.siteName}</p>
          <h1 id="hero-title" className="t-hero text-gradient rise rise-1 mx-auto mt-3 max-w-[15ch] text-balance pb-1">
            LED architectural &amp; landscape lighting.
          </h1>
          <p className="t-lead rise rise-2 mx-auto mt-6 max-w-[700px] text-balance">
            Linear lights, wall washers, floodlights, pixel dots, underwater, inground, tunnel and high bay lights —{" "}
            <b>designed, developed and manufactured in Guzhen, Zhongshan.</b>
          </p>
          <div className="rise rise-3 mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            <Link href="/products/" className="btn-primary btn-lg">Browse products</Link>
            <Link href="/spec-list/" className="link-more text-[19px]">Build a spec list</Link>
          </div>
        </div>
        {heroImg && (
          <div className="bloom relative mx-auto mt-4 h-[clamp(300px,48vw,620px)] w-full max-w-[1040px] px-6 sm:mt-8">
            <Picture pic={pic(heroImg, `${hero.name} ${hero.models[0]}`, 1600)} stage="none" eager
              sizes="(min-width: 1024px) 720px, 90vw" className="h-full w-full"
              imgClassName="[filter:drop-shadow(0_50px_60px_rgb(0_0_0/0.7))]" />
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------------ highlights bento */}
      <section className="container-x pb-[clamp(72px,9vw,128px)] pt-[clamp(56px,7vw,96px)]" aria-labelledby="hl">
        <h2 id="hl" className="t-headline reveal">Highlights.</h2>
        <div className="mt-8 grid gap-4 sm:mt-12 sm:gap-5 md:grid-cols-2 lg:grid-cols-12">
          <div className="tile reveal p-6 sm:p-10 md:col-span-2 lg:col-span-8 lg:row-span-2"><CctSlider /></div>

          <div className="tile reveal flex min-h-[240px] flex-col justify-between p-8 sm:p-10 lg:col-span-4">
            <p className="eyebrow-sm">The range</p>
            <div>
              <p className="num text-gradient pb-1 text-[clamp(80px,9vw,120px)] font-semibold leading-[0.95] tracking-[-0.045em]">{st.series}</p>
              <p className="mt-2 text-[21px] font-semibold tracking-[-0.018em]">product series</p>
              <p className="mt-1 text-[15px] text-muted">{st.models} models in {st.sections} categories</p>
            </div>
          </div>

          <div className="tile reveal flex min-h-[240px] flex-col justify-between p-8 sm:p-10 lg:col-span-4">
            <p className="eyebrow-sm">Certified</p>
            <div>
              <p className="grid grid-cols-[auto_auto] justify-start gap-x-7 gap-y-1 text-[clamp(30px,3.1vw,40px)] font-semibold leading-[1.12] tracking-[-0.03em]">
                {site.certifications.map((c) => <span key={c} className="whitespace-nowrap">{c}</span>)}
              </p>
              <p className="mt-4 text-[15px] text-muted">Warranty <span className="text-ink">{site.warranty}</span></p>
            </div>
          </div>

          {patent && patentImg && (
            <Link href={`/products/${patent.id}/`} className="tile stage-dark group reveal grid min-h-[320px] md:col-span-2 lg:col-span-6 sm:grid-cols-[1fr_1.15fr]">
              <div className="relative z-10 flex flex-col justify-between gap-8 p-8 sm:p-10">
                <p className="eyebrow-sm text-new">Patented design</p>
                <div>
                  <p className="t-title">{patent.name}</p>
                  <p className="model mt-1 text-[17px] text-muted">{patent.models[0]}</p>
                  <p className="mt-4 text-[13px] leading-snug text-subtle">
                    {patent.patent?.label} <span className="num whitespace-nowrap">{patent.patent?.number}</span>
                  </p>
                  <span className="link-more mt-5 text-[17px]">Learn more</span>
                </div>
              </div>
              <Picture pic={pic(patentImg, `${patent.name} ${patent.models[0]}`, 1600)} stage="none"
                sizes="(min-width: 1024px) 360px, 90vw" className="relative -mt-6 h-[200px] sm:mt-0 sm:h-auto"
                imgClassName="scale-[1.2] transition-transform duration-700 ease-[var(--ease-hig)] group-hover:scale-[1.28]" />
            </Link>
          )}

          <div className="tile reveal flex flex-col justify-between p-8 sm:p-10 md:col-span-2 lg:col-span-6">
            <p className="eyebrow-sm">The factory</p>
            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8">
              {site.facts.map((f) => (
                <div key={f.label} className="@container flex flex-col-reverse">
                  <dt className="mt-2 text-[14px] leading-snug text-muted">{f.label}</dt>
                  <dd className="num whitespace-nowrap text-[length:min(46px,20cqw)] font-semibold leading-none tracking-[-0.035em]">{f.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 text-[14px] text-subtle">Guzhen, Zhongshan, Guangdong, China</p>
          </div>

          {control.length > 0 && (
            <div className="tile reveal grid items-center gap-8 p-6 sm:p-10 md:col-span-2 lg:col-span-12 lg:grid-cols-[1fr_1.35fr] lg:gap-12">
              <div className="px-2 sm:px-0">
                <p className="eyebrow-sm">Power supply &amp; control</p>
                <p className="t-title mt-3 text-balance">Two-wire full-CCT dimming and colour tuning.</p>
                <p className="t-body mt-4 max-w-md">
                  Over the mains power line, with no separate signal cabling — scenes, schedules and 4G remote control from a mobile app.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {control.map((s) => {
                  const img = heroImage(s);
                  const [title] = splitName(s.name);
                  return (
                    <Link key={s.id} href={`/products/${s.id}/`} className="group overflow-hidden rounded-[20px] bg-surface-2 transition-colors duration-300 hover:bg-surface-3">
                      {img && (
                        <Picture pic={pic(img, `${s.name} ${s.models[0]}`, 800)} sizes="(min-width: 1024px) 300px, 90vw"
                          className="aspect-[16/10] p-6" imgClassName="transition-transform duration-500 group-hover:scale-[1.04]" />
                      )}
                      <div className="p-5">
                        <p className="text-[17px] font-semibold leading-snug tracking-[-0.016em]">{title}</p>
                        <p className="model mt-0.5 text-[14px] text-muted">{s.models[0]}</p>
                        <span className="link-more mt-3 text-[15px]">Learn more</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ categories */}
      <section className="container-x pb-[clamp(72px,9vw,128px)]" aria-labelledby="range">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h2 id="range" className="t-headline reveal">Explore the range.</h2>
          <Link href="/products/" className="link-more text-[17px] sm:text-[19px]">All products</Link>
        </div>
        <div className="mt-8 grid gap-4 sm:mt-12 sm:gap-5 md:grid-cols-2 lg:grid-cols-6">
          {secs.map(({ sec, count, narrow, third, pic: p }) => (
            <Link key={sec.slug} href={`/products/?cat=${sec.slug}`}
              className={`tile stage-dark group reveal flex min-h-[300px] flex-col sm:min-h-[360px] ${narrow ? "" : "md:col-span-2"} ${third ? "lg:col-span-2" : "lg:col-span-3"}`}>
              <div className="relative z-10 flex items-start justify-between gap-4 p-7 pb-0 sm:p-9 sm:pb-0">
                <div>
                  <p className="text-balance text-[24px] font-semibold leading-[1.12] tracking-[-0.022em] sm:text-[28px]"><Nobr text={sec.title} /></p>
                  <p className="mt-1.5 text-[15px] text-muted">{count} series</p>
                </div>
                <span aria-hidden="true" className="mt-1 hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[20px] leading-none transition-colors duration-300 group-hover:bg-white/20 sm:flex">›</span>
              </div>
              {p && (
                <Picture pic={p} stage="none" sizes={third ? "(min-width: 1024px) 360px, 90vw" : "(min-width: 1024px) 560px, 90vw"}
                  className="relative min-h-[180px] flex-1 px-8 pb-8 pt-4"
                  imgClassName="transition-transform duration-700 ease-[var(--ease-hig)] group-hover:scale-[1.04]" />
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ closing call to action */}
      <section className="container-x" aria-labelledby="cta">
        <div className="tile reveal px-6 py-16 text-center sm:px-10 sm:py-24">
          <h2 id="cta" className="t-headline">Planning a project?</h2>
          <p className="t-lead mx-auto mt-5 max-w-[640px] text-balance">
            Add models to your spec list, print it as an A4 sheet, or <b>send it to us for a quotation.</b>
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            <Link href="/products/" className="btn-primary btn-lg">Start a spec list</Link>
            <Link href="/contact/" className="link-more text-[19px]">Contact us</Link>
          </div>
        </div>
      </section>
    </>
  );
}
