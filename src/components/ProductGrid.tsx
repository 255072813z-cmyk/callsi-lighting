import Link from "next/link";
import type { SeriesCard } from "@/lib/types";
import { Picture } from "./Picture";
import type { Locale } from "@/lib/i18n";
import { lp } from "@/lib/i18n";
import { UI } from "@/i18n/ui";

/** Store tile: product on a light plinth, model code as the title (series names repeat across the range). */
export function ProductCard({ c, sizes, locale: l }: { c: SeriesCard; sizes?: string; locale: Locale }) {
  const more = c.models.length > 1 ? `+${c.models.length - 1}` : null;
  const head = [c.powerRange, c.ip].filter(Boolean).join(" · ");
  const volts = c.voltages.join(" / ");
  return (
    <Link href={lp(l, `/products/${c.id}/`)}
      className="group flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-surface transition-colors duration-300 hover:bg-surface-2">
      {c.pic ? (
        <Picture pic={c.pic} sizes={sizes ?? "(min-width: 1280px) 280px, (min-width: 768px) 30vw, 46vw"}
          className="aspect-square p-[11%]"
          imgClassName="transition-transform duration-500 ease-[var(--ease-hig)] group-hover:scale-[1.05]" />
      ) : <div className="stage-light aspect-square" />}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4">
        {c.patent && <p className="mb-1 text-[12px] font-semibold text-new">{UI[l].products.patented}</p>}
        <p className="model text-[15px] font-semibold leading-tight tracking-[-0.01em] sm:text-[17px]">
          {c.models[0]}{more && <span className="ml-1.5 text-[12px] font-normal text-subtle sm:text-[13px]">{more}</span>}
        </p>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted sm:text-[14px]">{c.name}</p>
        {(head || volts) && (
          <p className="mt-auto pt-3 text-[11px] leading-snug text-subtle sm:text-[12px]">
            {head}
            {/* voltages only where the card is wide enough to keep the line on one row */}
            {volts && <span className={head ? "hidden lg:inline" : undefined}>{head ? " · " : ""}{volts}</span>}
          </p>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ cards, locale }: { cards: SeriesCard[]; locale: Locale }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {cards.map((c) => <ProductCard key={c.id} c={c} locale={locale} />)}
    </div>
  );
}
