"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { Pic, SeriesCard } from "@/lib/types";
import { ProductGrid } from "./ProductGrid";
import { Picture } from "./Picture";
import { Nobr } from "./Nobr";
import { useLocale, useT } from "./LocaleProvider";

export type SectionOpt = { value: string; label: string; count: number; pic: Pic | null };
const KEYS = ["cat", "type", "ip", "v", "ctl", "q"] as const;
type Key = (typeof KEYS)[number];

function CategoryTab({ label, count, pic, active, onClick }:
  { label: string; count: number; pic: Pic | null; active: boolean; onClick: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className="group flex w-[96px] shrink-0 flex-col items-center gap-2.5 rounded-2xl px-1 py-2 text-center sm:w-[112px]">
      <span className={`block h-[68px] w-[68px] overflow-hidden rounded-[16px] transition-shadow duration-300 sm:h-[76px] sm:w-[76px] ${active
        ? "shadow-[0_0_0_2px_var(--color-accent)]" : "shadow-[0_0_0_1px_var(--color-line)] group-hover:shadow-[0_0_0_1px_var(--color-line-strong)]"}`}>
        {pic ? <Picture pic={pic} sizes="80px" className="h-full w-full p-2" /> : (
          <span className="flex h-full w-full items-center justify-center bg-surface-2">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" className="text-ink">
              {[[2, 2], [14, 2], [2, 14], [14, 14]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="10" height="10" rx="2.5" fill="currentColor" opacity="0.85" />)}
            </svg>
          </span>
        )}
      </span>
      <span className={`text-[12px] leading-[1.25] tracking-[-0.006em] ${active ? "font-semibold text-ink" : "text-muted group-hover:text-ink"}`}>
        <Nobr text={label} /><span className="sr-only">, {t.series(count)}</span>
      </span>
    </button>
  );
}

function FilterSelect({ label, all, value, options, onChange }:
  { label: string; all: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="select-pill" data-active={value ? "true" : undefined}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {(value && !options.includes(value) ? [value, ...options] : options).map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

/** Filters live in the URL (?cat=&type=&ip=&v=&ctl=&q=) so a filtered view can be shared or bookmarked. */
export function ProductBrowser({ cards, sections }: { cards: SeriesCard[]; sections: SectionOpt[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const locale = useLocale();
  const t = useT().products;
  const series = useT().series;
  const f = Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as Record<Key, string>;

  const set = (k: Key, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v); else p.delete(k);
    if (k === "cat") ["type", "ip", "v", "ctl"].forEach((x) => p.delete(x));
    const qs = p.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  };

  const inCat = cards.filter((c) => !f.cat || c.section === f.cat);
  const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const types = uniq(inCat.map((c) => c.category));
  const ips = uniq(inCat.map((c) => c.ip ?? "").filter(Boolean));
  const volts = uniq(inCat.flatMap((c) => c.voltages));
  const ctls = uniq(inCat.flatMap((c) => c.controls));

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return cards.filter((c) =>
      (!f.cat || c.section === f.cat) && (!f.type || c.category === f.type) && (!f.ip || c.ip === f.ip) &&
      (!f.v || c.voltages.includes(f.v)) && (!f.ctl || c.controls.includes(f.ctl)) &&
      (!q || `${c.name} ${c.category} ${c.models.join(" ")} ${c.variants.map((v) => v.model).join(" ")}`.toLowerCase().includes(q)));
  }, [cards, f.cat, f.type, f.ip, f.v, f.ctl, f.q]);

  const refined = KEYS.some((k) => k !== "cat" && f[k]);
  const current = sections.find((s) => s.value === f.cat);

  return (
    <>
      <nav aria-label={t.categories} className="-mx-5 border-b border-line sm:-mx-8 lg:-mx-10">
        <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-4 sm:px-6 lg:justify-between lg:px-8">
          <CategoryTab label={t.all} count={cards.length} pic={null} active={!f.cat} onClick={() => set("cat", "")} />
          {sections.map((s) => (
            <CategoryTab key={s.value} label={s.label} count={s.count} pic={s.pic} active={f.cat === s.value}
              onClick={() => set("cat", f.cat === s.value ? "" : s.value)} />
          ))}
        </div>
      </nav>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <label className="relative block lg:w-[320px] lg:shrink-0">
          <span className="sr-only">{t.search}</span>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-subtle">
            <circle cx="6.8" cy="6.8" r="5.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.8 10.8L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input className="input h-11 rounded-full pl-11 text-[15px]" type="search" placeholder={t.searchPh}
            defaultValue={f.q} onChange={(e) => set("q", e.target.value)} enterKeyHint="search" autoComplete="off" />
        </label>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
          {(types.length > 1 || f.type) && <FilterSelect label={t.type} all={t.allTypes} value={f.type} options={types} onChange={(v) => set("type", v)} />}
          {(ips.length > 1 || f.ip) && <FilterSelect label={t.ip} all={t.allIps} value={f.ip} options={ips} onChange={(v) => set("ip", v)} />}
          {(volts.length > 1 || f.v) && <FilterSelect label={t.voltage} all={t.allVoltages} value={f.v} options={volts} onChange={(v) => set("v", v)} />}
          {(ctls.length > 1 || f.ctl) && <FilterSelect label={t.control} all={t.allControls} value={f.ctl} options={ctls} onChange={(v) => set("ctl", v)} />}
        </div>
      </div>

      <div className="mb-5 mt-7 flex items-baseline justify-between gap-4" aria-live="polite">
        <p className="text-[21px] font-semibold tracking-[-0.018em]">
          {current?.label ?? t.all} <span className="text-[15px] font-normal text-subtle">{series(shown.length)}</span>
        </p>
        {refined && (
          <button type="button" className="link shrink-0 text-[14px]"
            onClick={() => router.replace(f.cat ? `${path}?cat=${f.cat}` : path, { scroll: false })}>{t.clear}</button>
        )}
      </div>
      {shown.length ? <ProductGrid cards={shown} locale={locale} /> : (
        <div className="rounded-[var(--radius-card)] bg-surface px-6 py-16 text-center">
          <p className="text-[19px] font-semibold">{t.none}</p>
          <button type="button" className="link-more mt-3 text-[17px]" onClick={() => router.replace(path, { scroll: false })}>{t.showAll}</button>
        </div>
      )}
    </>
  );
}
