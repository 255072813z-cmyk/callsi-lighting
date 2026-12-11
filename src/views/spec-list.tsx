import { allCards, siteFor } from "@/lib/data";
import { dict, type Locale } from "@/lib/i18n";
import { config } from "@/lib/config";
import { SpecListView } from "@/components/SpecListView";
import { meta } from "@/lib/seo";

export const specListMeta = (l: Locale) => ({
  ...meta(l, { title: dict(l).list.title, description: dict(l).list.desc, path: "/spec-list/" }),
  robots: { index: false, follow: true } });

export function SpecListPage({ locale: l }: { locale: Locale }) {
  const t = dict(l).list;
  const site = siteFor(l);
  const cards = Object.fromEntries(allCards(l).map((c) => [c.id, c]));
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <h1 className="h-display no-print">{t.h1}</h1>
      <p className="t-lead no-print mt-4 max-w-[680px] text-balance">
        {t.lead[0]} <b>{t.lead[1]}</b>
      </p>
      <div className="mt-10 sm:mt-14">
        <SpecListView cards={cards} phone={site.contact.phoneDisplay} siteName={site.siteName}
          whatsapp={config.whatsapp ? `https://wa.me/${config.whatsapp}?text=` : null} />
      </div>
    </div>
  );
}
