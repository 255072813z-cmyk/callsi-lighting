"use client";
import Link from "next/link";
import { useState } from "react";
import type { SeriesCard } from "@/lib/types";
import { specList, useSpecList } from "@/lib/storage";
import { copyText } from "@/lib/lead";
import { LeadForm } from "./LeadForm";
import { Picture } from "./Picture";
import { QtyStepper } from "./QtyStepper";
import { useLp, useT } from "./LocaleProvider";

/** Bag-style spec list: items on the left, a sticky summary with the actions on the right, quotation form below. */
export function SpecListView({ cards, whatsapp, phone, siteName }:
  { cards: Record<string, SeriesCard>; whatsapp: string | null; phone: string; siteName: string }) {
  const items = useSpecList();
  const T = useT();
  const t = T.list;
  const L = useLp();
  const fmt = (n: number) => n.toLocaleString(T.numberLocale);
  const [copied, setCopied] = useState(false);
  const rows = items.map((it, i) => {
    const c = cards[it.seriesId];
    const v = c?.variants.find((x) => x.id === it.variantId);
    return { it, i, c, v };
  });
  const valid = rows.filter((r) => r.c && r.v);
  const total = valid.reduce((a, r) => a + r.it.qty, 0);
  const text = () => [
    t.heading(siteName), "",
    ...valid.map(({ it, c, v }, n) => t.line(n + 1, v!.model, it.power ?? "", c!.name, it.qty, it.note ?? "")),
  ].join("\n");

  if (!items.length) {
    return (
      <div className="tile px-6 py-20 text-center sm:py-28">
        <svg width="44" height="50" viewBox="0 0 17 19" fill="none" aria-hidden="true" className="mx-auto text-subtle">
          <rect x="1.25" y="2.25" width="14.5" height="15.5" rx="3" stroke="currentColor" strokeWidth="0.9" />
          <path d="M5.5 1.25h6M5 7.5h7M5 10.5h7M5 13.5h4.5" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" />
        </svg>
        <p className="t-title mt-6">{t.empty}</p>
        <p className="t-body mx-auto mt-3 max-w-md">{t.emptyText}</p>
        <Link href={L("/products/")} className="btn-primary btn-lg mt-8">{t.browse}</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <div className="print-only mb-6">
          <div className="text-[20px] font-semibold">{t.heading(siteName)}</div>
          <div className="text-[11px]">{t.printed(phone, new Date().toISOString().slice(0, 10))}</div>
        </div>
        <ul className="border-t border-line">
          {rows.map(({ it, i, c, v }) => (
            <li key={`${it.seriesId}-${it.variantId}-${it.power ?? ""}`}
              className="break-avoid grid grid-cols-[88px_minmax(0,1fr)] gap-x-5 gap-y-4 border-b border-line py-7 sm:grid-cols-[128px_minmax(0,1fr)_auto] sm:gap-x-8">
              {c?.pic ? <Picture pic={c.pic} sizes="128px" className="h-[88px] w-[88px] rounded-[18px] p-2.5 sm:h-[128px] sm:w-[128px] sm:p-3.5" />
                : <div className="stage-light h-[88px] w-[88px] rounded-[18px] sm:h-[128px] sm:w-[128px]" />}
              <div className="min-w-0">
                {c && v ? (
                  <>
                    <Link href={L(`/products/${c.id}/`)} className="model text-[19px] font-semibold tracking-[-0.018em] hover:underline sm:text-[21px]">{v.model}</Link>
                    <p className="mt-0.5 text-[15px] leading-snug text-muted">{c.name}</p>
                    {(it.power || v.summary) && <p className="mt-1 text-[13px] text-subtle">{[it.power, v.summary].filter(Boolean).join(" · ")}</p>}
                  </>
                ) : <p className="text-muted">{t.gone}</p>}
                <label className="no-print mt-3 block max-w-md">
                  <span className="sr-only">{t.noteFor(v?.model ?? t.thisItem)}</span>
                  <input defaultValue={it.note} placeholder={t.addNote}
                    onBlur={(e) => specList.update(i, { note: e.target.value.trim() || undefined })}
                    className="w-full border-b border-transparent bg-transparent py-1 text-[14px] text-ink outline-none transition-colors placeholder:text-accent hover:border-line focus:border-line-strong" />
                </label>
                {it.note && <p className="print-only text-[11px]">{t.note(it.note)}</p>}
              </div>
              <div className="col-span-2 flex items-center justify-between gap-6 sm:col-span-1 sm:flex-col sm:items-end sm:justify-start">
                <div className="no-print"><QtyStepper size="sm" value={it.qty} onChange={(n) => specList.update(i, { qty: n })} /></div>
                <p className="print-only num text-[12px]">{t.qty(it.qty)}</p>
                <button type="button" className="no-print link text-[14px]" onClick={() => specList.remove(i)}
                  aria-label={t.removeAria(v?.model ?? t.item)}>{t.remove}</button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <aside className="no-print lg:sticky lg:top-[72px] lg:self-start" aria-label={t.summary}>
        <div className="rounded-[22px] bg-surface p-6 sm:p-7">
          <p className="text-[24px] font-semibold tracking-[-0.02em]">{t.summary}</p>
          <dl className="mt-5 grid gap-3 text-[15px]">
            <div className="flex justify-between gap-4"><dt className="text-muted">{t.products}</dt><dd className="num">{valid.length}</dd></div>
            <div className="flex justify-between gap-4 border-t border-line pt-3"><dt className="text-muted">{t.total}</dt><dd className="num font-semibold">{fmt(total)}</dd></div>
          </dl>
          <a href="#quote" className="btn-primary btn-lg btn-block mt-6">{t.quote}</a>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button type="button" className="btn-ghost btn-sm" onClick={() => window.print()}>{t.print}</button>
            <button type="button" className="btn-ghost btn-sm"
              onClick={async () => { setCopied(await copyText(text())); window.setTimeout(() => setCopied(false), 2000); }}>
              {copied ? t.copied : t.copy}
            </button>
          </div>
          {whatsapp && (
            <a className="btn-ghost btn-sm btn-block mt-3" target="_blank" rel="noopener" href={`${whatsapp}${encodeURIComponent(text())}`}>{t.whatsapp}</a>
          )}
          <button type="button" className="mt-5 w-full text-center text-[13px] text-subtle transition-colors hover:text-ink"
            onClick={() => { if (window.confirm(t.confirmClear)) specList.clear(); }}>
            {t.clear}
          </button>
        </div>
        <p className="mt-4 px-1 text-[12px] leading-snug text-subtle">{t.local}</p>
      </aside>

      <section id="quote" className="no-print tile p-6 sm:p-10 lg:col-span-2" aria-labelledby="quote-h">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <h2 id="quote-h" className="t-title">{t.quoteTitle}</h2>
            <p className="t-body mt-3">{t.quoteText(valid.length, fmt(total))}</p>
          </div>
          <LeadForm kind="inquiry" fields={["company", "country", "phone", "message"]} submitLabel={t.send}
            extra={() => ({ items: text() })} />
        </div>
      </section>
    </div>
  );
}
