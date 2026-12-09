import Link from "next/link";
import { sections, site } from "@/lib/data";
import { config } from "@/lib/config";

/** Apple-style footer: small type, quiet colour, hairline dividers. */
export function SiteFooter() {
  const c = site.contact;
  const h = "text-[12px] font-semibold text-ink/90";
  const a = "transition-colors hover:text-ink hover:underline underline-offset-2";
  return (
    <footer className="site-footer mt-28 bg-surface text-[12px] leading-[1.65] text-subtle sm:mt-36">
      <div className="container-x">
        <p className="border-b border-line py-5">
          Specifications and images are taken from the {site.brand} catalogue. Certifications: {site.certifications.join(", ")}.
          {" "}Warranty {site.warranty}.
        </p>
        <div className="grid gap-x-8 gap-y-8 py-9 sm:grid-cols-2 lg:grid-cols-4">
          <nav aria-label="Product categories">
            <h2 className={h}>Products</h2>
            <ul className="mt-2.5 space-y-2">
              {sections().map((s) => <li key={s.slug}><Link className={a} href={`/products/?cat=${s.slug}`}>{s.title}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label="Company">
            <h2 className={h}>Company</h2>
            <ul className="mt-2.5 space-y-2">
              <li><Link className={a} href="/about/">About {site.brand}</Link></li>
              <li><Link className={a} href="/downloads/">Downloads</Link></li>
              <li><Link className={a} href="/spec-list/">Spec List</Link></li>
              <li><Link className={a} href="/contact/">Contact</Link></li>
            </ul>
          </nav>
          <div>
            <h2 className={h}>Contact</h2>
            <ul className="mt-2.5 space-y-2">
              <li><a className={`num ${a}`} href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phoneDisplay}</a></li>
              {config.email && <li><a className={a} href={`mailto:${config.email}`}>{config.email}</a></li>}
              <li>{c.website}</li>
            </ul>
          </div>
          <address className="not-italic">
            <h2 className={h}>Office</h2>
            <p className="mt-2.5">{c.office}</p>
            <h2 className={`${h} mt-5`}>Factory</h2>
            <p className="mt-2.5">{c.factory}</p>
          </address>
        </div>
        <div className="flex flex-col gap-1 border-t border-line py-5 sm:flex-row sm:justify-between">
          <p>Copyright © {new Date().getFullYear()} {site.siteName}.</p>
          <p>{site.slogan}</p>
        </div>
      </div>
    </footer>
  );
}
