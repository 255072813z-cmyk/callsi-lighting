import { siteFor, wechatQrs } from "@/lib/data";
import { config, whatsappLink } from "@/lib/config";
import { dict, type Locale } from "@/lib/i18n";
import { LeadForm } from "@/components/LeadForm";
import { Picture } from "@/components/Picture";
import { JsonLd } from "@/components/JsonLd";
import { meta, organizationLd } from "@/lib/seo";

export const contactMeta = (l: Locale) => meta(l, { title: dict(l).contact.title,
  description: dict(l).contact.desc(siteFor(l).brand, siteFor(l).contact.phoneDisplay), path: "/contact/" });

export function ContactPage({ locale: l }: { locale: Locale }) {
  const t = dict(l).contact;
  const c = siteFor(l).contact;
  const wa = whatsappLink(t.hello);
  const qrs = wechatQrs(l);
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <JsonLd data={organizationLd(l)} />
      <h1 className="h-display">{t.h1}</h1>
      <p className="t-lead mt-4 max-w-[680px] text-balance">{t.lead[0]} <b>{t.lead[1]}</b></p>

      <div className="mt-12 grid gap-10 sm:mt-16 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        <section className="tile p-6 sm:p-10" aria-labelledby="msg">
          <h2 id="msg" className="t-title">{t.send}</h2>
          <div className="mt-7"><LeadForm kind="contact" fields={["company", "country", "phone", "message"]} submitLabel={t.sendBtn} /></div>
        </section>
        <aside className="grid gap-4 self-start sm:gap-5">
          <div className="tile p-7 sm:p-9">
            <p className="eyebrow-sm">{t.phone}</p>
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="num mt-2 block text-[26px] font-semibold tracking-[-0.022em] hover:underline">{c.phoneDisplay}</a>
            {config.email && <a href={`mailto:${config.email}`} className="link mt-2 block text-[17px]">{config.email}</a>}
            {wa && <a href={wa} target="_blank" rel="noopener" className="btn-secondary btn-sm mt-5">{t.whatsapp}</a>}
          </div>
          {qrs.length > 0 && (
            <div className="tile p-7 sm:p-9">
              <p className="eyebrow-sm">{t.wechat}</p>
              <p className="mt-2 text-[15px] text-muted">{t.scan}</p>
              <div className="mt-5 flex flex-wrap gap-4">
                {qrs.map((q) => (
                  <Picture key={q.pic.src} pic={q.pic} sizes="136px" className="h-[136px] w-[136px] rounded-[16px] p-2.5" />
                ))}
              </div>
            </div>
          )}
          <div className="tile p-7 sm:p-9">
            <p className="eyebrow-sm">{t.office}</p>
            <p className="mt-2 text-[17px] leading-snug">{c.office}</p>
            <p className="eyebrow-sm mt-6">{t.factory}</p>
            <p className="mt-2 text-[17px] leading-snug">{c.factory}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
