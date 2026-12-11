import Link from "next/link";
import { sections, siteFor } from "@/lib/data";
import { config } from "@/lib/config";
import { dict, lp, type Locale } from "@/lib/i18n";

/** Apple-style footer: small type, quiet colour, hairline dividers. */
export function SiteFooter({ locale: l }: { locale: Locale }) {
  const site = siteFor(l);
  const t = dict(l);
  const c = site.contact;
  const h = "text-[12px] font-semibold text-ink/90";
  const a = "transition-colors hover:text-ink hover:underline underline-offset-2";
  return (
    <footer className="site-footer mt-28 bg-surface text-[12px] leading-[1.65] text-subtle sm:mt-36">
      <div className="container-x">
        <p className="border-b border-line py-5">{t.footer.note(site.brand, site.certifications.join(", "), site.warranty)}</p>
        <div className="grid gap-x-8 gap-y-8 py-9 sm:grid-cols-2 lg:grid-cols-4">
          <nav aria-label={t.footer.categories}>
            <h2 className={h}>{t.nav.products}</h2>
            <ul className="mt-2.5 space-y-2">
              {sections(l).map((s) => <li key={s.slug}><Link className={a} href={`${lp(l, "/products/")}?cat=${s.slug}`}>{s.title}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label={t.footer.company}>
            <h2 className={h}>{t.footer.company}</h2>
            <ul className="mt-2.5 space-y-2">
              <li><Link className={a} href={lp(l, "/about/")}>{t.footer.aboutBrand(site.brand)}</Link></li>
              <li><Link className={a} href={lp(l, "/downloads/")}>{t.nav.downloads}</Link></li>
              <li><Link className={a} href={lp(l, "/spec-list/")}>{t.nav.specList}</Link></li>
              <li><Link className={a} href={lp(l, "/contact/")}>{t.nav.contact}</Link></li>
            </ul>
          </nav>
          <div>
            <h2 className={h}>{t.footer.contact}</h2>
            <ul className="mt-2.5 space-y-2">
              <li><a className={`num ${a}`} href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phoneDisplay}</a></li>
              {config.email && <li><a className={a} href={`mailto:${config.email}`}>{config.email}</a></li>}
              <li>{c.website}</li>
            </ul>
          </div>
          <address className="not-italic">
            <h2 className={h}>{t.footer.office}</h2>
            <p className="mt-2.5">{c.office}</p>
            <h2 className={`${h} mt-5`}>{t.footer.factory}</h2>
            <p className="mt-2.5">{c.factory}</p>
          </address>
        </div>
        <div className="flex flex-col gap-1 border-t border-line py-5 sm:flex-row sm:justify-between">
          <p>{t.footer.copyright(new Date().getFullYear(), site.siteName)}</p>
          <p>{site.slogan}</p>
        </div>
      </div>
    </footer>
  );
}
