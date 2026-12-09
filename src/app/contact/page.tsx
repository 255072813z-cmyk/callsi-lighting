import { site, wechatQrs } from "@/lib/data";
import { config, whatsappLink } from "@/lib/config";
import { LeadForm } from "@/components/LeadForm";
import { Picture } from "@/components/Picture";
import { JsonLd } from "@/components/JsonLd";
import { meta, organizationLd } from "@/lib/seo";

export const metadata = meta({ title: "Contact", description: `Contact ${site.brand}: phone ${site.contact.phoneDisplay}, WeChat, or send us a message.`, path: "/contact/" });

export default function ContactPage() {
  const c = site.contact;
  const wa = whatsappLink("Hello CALLSI, I'd like to ask about your lighting products.");
  const qrs = wechatQrs();
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <JsonLd data={organizationLd()} />
      <h1 className="h-display">Contact.</h1>
      <p className="t-lead mt-4 max-w-[680px] text-balance">Tell us about your project — <b>we reply by e-mail.</b></p>

      <div className="mt-12 grid gap-10 sm:mt-16 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        <section className="tile p-6 sm:p-10" aria-labelledby="msg">
          <h2 id="msg" className="t-title">Send a message.</h2>
          <div className="mt-7"><LeadForm kind="contact" fields={["company", "country", "phone", "message"]} submitLabel="Send message" /></div>
        </section>
        <aside className="grid gap-4 self-start sm:gap-5">
          <div className="tile p-7 sm:p-9">
            <p className="eyebrow-sm">Phone</p>
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="num mt-2 block text-[26px] font-semibold tracking-[-0.022em] hover:underline">{c.phoneDisplay}</a>
            {config.email && <a href={`mailto:${config.email}`} className="link mt-2 block text-[17px]">{config.email}</a>}
            {wa && <a href={wa} target="_blank" rel="noopener" className="btn-secondary btn-sm mt-5">Chat on WhatsApp</a>}
          </div>
          {qrs.length > 0 && (
            <div className="tile p-7 sm:p-9">
              <p className="eyebrow-sm">WeChat</p>
              <p className="mt-2 text-[15px] text-muted">Scan with WeChat to talk to our team.</p>
              <div className="mt-5 flex flex-wrap gap-4">
                {qrs.map((q) => (
                  <Picture key={q.pic.src} pic={q.pic} sizes="136px" className="h-[136px] w-[136px] rounded-[16px] p-2.5" />
                ))}
              </div>
            </div>
          )}
          <div className="tile p-7 sm:p-9">
            <p className="eyebrow-sm">Office</p>
            <p className="mt-2 text-[17px] leading-snug">{c.office}</p>
            <p className="eyebrow-sm mt-6">Factory</p>
            <p className="mt-2 text-[17px] leading-snug">{c.factory}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
