import { allCards, site } from "@/lib/data";
import { config } from "@/lib/config";
import { SpecListView } from "@/components/SpecListView";
import { meta } from "@/lib/seo";

export const metadata = { ...meta({ title: "Spec list", description: "Your selected products — print, copy or send for a quotation.", path: "/spec-list/" }),
  robots: { index: false, follow: true } };

export default function SpecListPage() {
  const cards = Object.fromEntries(allCards().map((c) => [c.id, c]));
  return (
    <div className="container-x pt-[clamp(40px,6vw,80px)]">
      <h1 className="h-display no-print">Your spec list.</h1>
      <p className="t-lead no-print mt-4 max-w-[680px] text-balance">
        Print it as an A4 sheet, copy it, or <b>send it to us for a quotation.</b>
      </p>
      <div className="mt-10 sm:mt-14">
        <SpecListView cards={cards} phone={site.contact.phoneDisplay} siteName={site.siteName}
          whatsapp={config.whatsapp ? `https://wa.me/${config.whatsapp}?text=` : null} />
      </div>
    </div>
  );
}
