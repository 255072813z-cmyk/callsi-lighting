import Link from "next/link";
import { allSeries, sections, site, splitName, stats } from "@/lib/data";
import { dict, lp, type Locale } from "@/lib/i18n";
import { DownloadGate } from "@/components/DownloadGate";
import { meta } from "@/lib/seo";

export const downloadsMeta = (l: Locale) =>
  meta(l, { title: dict(l).downloads.title, description: dict(l).downloads.desc(site.brand), path: "/downloads/" });

export function DownloadsPage({ locale: l }: { locale: Locale }) {
  const t = dict(l).downloads;
  const all = allSeries(l);
  const st = stats();
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <h1 className="h-display">{t.h1}</h1>
      <p className="t-lead mt-4 max-w-[720px] text-balance">
        {t.lead[0]} <b>{t.lead[1]}</b>
      </p>
      <div className="mt-12 sm:mt-16">
        <DownloadGate>
          <a href={lp(l, "/downloads/callsi-product-data.csv")} download
            className="tile group flex flex-col gap-6 p-7 transition-colors duration-300 hover:bg-surface-2 sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div className="flex items-center gap-5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-ok/15 text-ok" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="3" width="18" height="18" rx="3.5" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M3 9h18M3 15h18M9 9v12M15 9v12" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </span>
              <div>
                <p className="text-[21px] font-semibold tracking-[-0.018em]">{t.data}</p>
                <p className="mt-0.5 text-[15px] text-muted">{t.dataMeta(st.series, st.models, st.variants)}</p>
              </div>
            </div>
            <span className="btn-primary shrink-0 self-start sm:self-auto">{t.csv}</span>
          </a>

          <h2 className="t-title mt-20 sm:mt-24">{t.sheets}</h2>
          <p className="t-body mt-2">{t.sheetsText}</p>
          <div className="mt-8 grid gap-5">
            {sections(l).map((sec) => {
              const members = all.filter((s) => s.section === sec.slug);
              return (
                <section key={sec.slug} className="tile p-6 sm:p-9" aria-labelledby={`dl-${sec.slug}`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 id={`dl-${sec.slug}`} className="text-[21px] font-semibold tracking-[-0.018em] sm:text-[24px]">{sec.title}</h3>
                    <span className="shrink-0 text-[14px] text-subtle">{t.count(members.length)}</span>
                  </div>
                  <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
                    {members.map((s) => (
                      <li key={s.id} className="border-t border-line">
                        <Link href={lp(l, `/products/${s.id}/sheet/`)} className="group flex items-center justify-between gap-4 py-3.5">
                          <span className="min-w-0">
                            <span className="model block text-[16px] font-semibold tracking-[-0.012em]">{s.models[0]}</span>
                            <span className="block truncate text-[13px] text-muted">{splitName(s.name)[0]}</span>
                          </span>
                          <span className="link-more shrink-0 text-[14px] group-hover:underline">{t.view}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </DownloadGate>
      </div>
    </div>
  );
}
