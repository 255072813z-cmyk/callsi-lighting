"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Pic, Spec, Variant } from "@/lib/types";
import { SPEC_GROUPS, SPEC_LABELS, VARIANT_ORDER } from "@/lib/specs";
import { specList, useSpecList } from "@/lib/storage";
import { Picture } from "./Picture";
import { QtyStepper } from "./QtyStepper";

type Props = {
  seriesId: string; name: string; variants: Variant[]; powerOptions: string[] | null; specs: Spec[];
  whatsapp: string | null; thumb: Pic | null; gallery: ReactNode; info: ReactNode; overview: ReactNode | null;
  footnote: ReactNode;
};

// 34 series print one model code for several wattages or sizes; then that value is what tells the options apart.
const PICK_KEYS = ["power", "dimensions", "moduleSize", "cutout", "beamAngle"] as const;
const PICK_LEAD: Record<string, string> = { power: "Wattage.", dimensions: "Size.", moduleSize: "Size.", cutout: "Size.", beamAngle: "Beam angle." };

function StepTitle({ lead, rest }: { lead: string; rest: string }) {
  return (
    <legend className="text-[21px] font-semibold leading-tight tracking-[-0.02em] sm:text-[24px]">
      {lead} <span className="text-subtle">{rest}</span>
    </legend>
  );
}

/** Overview (gallery + Apple Store-style steps) and Tech Specs share one selection, so the specs always show the
 *  chosen model. Every value is the printed one: series-level specs, with the variant's own values where printed. */
export function ProductView(p: Props) {
  const [vi, setVi] = useState(0);
  const [power, setPower] = useState<string | undefined>(p.powerOptions?.[0]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const list = useSpecList();
  const v = p.variants[vi];
  const multiV = p.variants.length > 1;
  const multiP = (p.powerOptions?.length ?? 0) > 1;
  const inList = list.some((x) => x.seriesId === p.seriesId && x.variantId === v.id && x.power === power);

  const valueOf = (key: string) =>
    key === "power" && power ? power : v.specs[key] ?? p.specs.find((s) => s.key === key)?.value ?? null;
  const labelOf = (key: string) => p.specs.find((s) => s.key === key)?.label ?? SPEC_LABELS[key] ?? key;
  const keys = [...new Set([...p.specs.map((s) => s.key), ...VARIANT_ORDER.filter((k) => v.specs[k])])];
  const grouped = new Set(SPEC_GROUPS.flatMap((g) => g.keys));
  const groups = [...SPEC_GROUPS, { title: "Other", keys: keys.filter((k) => !grouped.has(k) && k !== "model") }]
    .map((g) => ({ title: g.title, items: g.keys.filter((k) => keys.includes(k) && valueOf(k)).map((k) => ({ k, label: labelOf(k), value: valueOf(k)! })) }))
    .filter((g) => g.items.length);
  const cols = VARIANT_ORDER.filter((k) => p.variants.some((x) => x.specs[k]));
  const sameModel = multiV && new Set(p.variants.map((x) => x.model)).size === 1;
  const pick = sameModel ? PICK_KEYS.find((k) => {
    const vals = p.variants.map((x) => x.specs[k]);
    return vals.every(Boolean) && new Set(vals).size === vals.length;
  }) : undefined;
  const optTitle = (x: Variant) => (pick ? x.specs[pick]! : x.model);
  const optSub = (x: Variant) => [pick !== "power" && x.specs.power, pick !== "dimensions" && x.specs.dimensions,
    pick !== "cutout" && x.specs.cutout && `cut-out ${x.specs.cutout}`, pick !== "beamAngle" && x.specs.beamAngle].filter(Boolean).join(" · ");
  const cmpCols = cols.filter((k) => k !== pick);

  function add() {
    specList.add({ seriesId: p.seriesId, variantId: v.id, power, qty: Math.max(1, qty) });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2400);
  }
  const waText = `Hello CALLSI, I'm interested in ${p.name} — ${v.model}${power ? ` (${power})` : ""}, quantity ${qty}.`;

  return (
    <>
      <section id="top" className="grid gap-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-[76px] lg:self-start">{p.gallery}</div>
        <div className="min-w-0">
          {p.info}

          <div id="buy" className="mt-12 grid gap-11">
            {multiV && (
              <fieldset>
                <StepTitle lead={pick ? PICK_LEAD[pick] : "Model."} rest="Which one is right for your project?" />
                <div className={`mt-5 grid gap-3 ${pick === "power" || pick === "beamAngle" ? "grid-cols-2" : "sm:grid-cols-2"}`}>
                  {p.variants.map((x, i) => (
                    <label key={x.id} className="option" data-checked={i === vi}>
                      <input type="radio" name={`${p.seriesId}-model`} className="sr-only" checked={i === vi} onChange={() => setVi(i)} />
                      <span className={`${pick ? "num" : "model"} text-[17px] font-semibold tracking-[-0.016em]`}>{optTitle(x)}</span>
                      {optSub(x) && <span className="text-[14px] leading-snug text-muted">{optSub(x)}</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {multiP && (
              <fieldset>
                <StepTitle lead="Power." rest="Choose the wattage." />
                <div className="mt-5 grid grid-cols-3 gap-3">
                  {p.powerOptions!.map((w) => (
                    <label key={w} className="option items-center text-center" data-checked={w === power}>
                      <input type="radio" name={`${p.seriesId}-power`} className="sr-only" checked={w === power} onChange={() => setPower(w)} />
                      <span className="num text-[19px] font-semibold tracking-[-0.016em]">{w}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset>
              <StepTitle lead="Quantity." rest="How many for this project?" />
              <div className="mt-5"><QtyStepper value={qty} onChange={setQty} /></div>
            </fieldset>

            <div className="rounded-[22px] bg-surface p-5 sm:p-7">
              <div className="flex items-center gap-4">
                {p.thumb && <Picture pic={p.thumb} sizes="76px" className="h-[76px] w-[76px] shrink-0 rounded-[16px] p-2" />}
                <div className="min-w-0">
                  <p className="text-[13px] text-subtle">Your selection</p>
                  <p className="model truncate text-[19px] font-semibold tracking-[-0.018em]">{v.model}</p>
                  <p className="text-[14px] text-muted">{[power ?? v.specs.power, `Qty ${qty}`].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              <button type="button" onClick={add} className="btn-primary btn-lg btn-block mt-6">
                {added ? (
                  <><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Added to Spec List</>
                ) : "Add to Spec List"}
              </button>
              <p className="sr-only" aria-live="polite">{added ? `${v.model} added to your spec list.` : ""}</p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-[15px]">
                {inList && <Link href="/spec-list/" className="link-more">Review spec list</Link>}
                <Link href="/contact/" className="link-more">Ask a question</Link>
                {p.whatsapp && (
                  <a className="link-more" href={`${p.whatsapp}${encodeURIComponent(waText)}`} target="_blank" rel="noopener">WhatsApp</a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {p.overview && (
        <section id="overview" aria-labelledby="overview-h" className="mt-24 sm:mt-32">
          <h2 id="overview-h" className="t-headline">Overview</h2>
          <div className="mt-8 border-t border-line pt-8 sm:mt-12 sm:pt-10">{p.overview}</div>
        </section>
      )}

      {/* ------------------------------------------------------------------ Apple Tech Specs layout */}
      <section id="specs" aria-labelledby="specs-h" className="mt-24 sm:mt-32">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-8 sm:pb-12">
          <h2 id="specs-h" className="t-headline">Tech Specs</h2>
          <Link href={`/products/${p.seriesId}/sheet/`} className="link-more text-[17px]">Spec sheet (A4)</Link>
        </div>
        <SpecRow title="Model">
          <div className="sm:col-span-2">
            <dt className="sr-only">Model</dt>
            <dd className="model text-[28px] font-semibold leading-tight tracking-[-0.022em]">{v.model}</dd>
            {multiV && (
              <dd className="mt-2 text-[15px] text-muted">
                One of {p.variants.length} variants. <a href="#compare" className="link">Compare all</a>
              </dd>
            )}
          </div>
        </SpecRow>
        {groups.length === 0 && (
          <SpecRow title="Details">
            <div className="sm:col-span-2">
              <dt className="sr-only">Details</dt>
              <dd className="max-w-[560px] text-[17px] leading-[1.45] text-muted">
                The catalogue prints no further technical data for this model.{" "}
                {p.overview && <><a href="#overview" className="link">See the overview</a>, or </>}
                <Link href="/contact/" className="link">{p.overview ? "ask us" : "Ask us"}</Link> for details.
              </dd>
            </div>
          </SpecRow>
        )}
        {groups.map((g) => (
          <SpecRow key={g.title} title={g.title}>
            {g.items.map((it) => {
              // a lone "Control" under "Control" (or "Notes" under "Notes") needs no second label
              const solo = g.items.length === 1 && it.label.toLowerCase() === g.title.toLowerCase();
              return (
                <div key={it.k} className={solo ? "sm:col-span-2" : undefined}>
                  <dt className={solo ? "sr-only" : "text-[14px] text-subtle"}>{it.label}</dt>
                  <dd className={`${solo ? "" : "mt-1 "}text-[17px] leading-[1.45] text-ink`}>{it.value}</dd>
                </div>
              );
            })}
          </SpecRow>
        ))}
        <div className="border-t border-line pt-6 text-[12px] leading-relaxed text-subtle">{p.footnote}</div>
      </section>

      {multiV && cols.length > 0 && (
        <section id="compare" aria-labelledby="compare-h" className="mt-20 sm:mt-28">
          <h2 id="compare-h" className="t-title">Compare all {p.variants.length} variants{sameModel ? <> of <span className="model whitespace-nowrap">{v.model}</span></> : null}.</h2>
          <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] bg-surface">
            <table className="w-full min-w-[620px] text-left text-[15px]">
              <thead>
                <tr className="border-b border-line text-[13px] text-subtle">
                  <th scope="col" className="px-5 py-4 font-semibold">{pick ? SPEC_LABELS[pick] : "Model"}</th>
                  {cmpCols.map((k) => <th key={k} scope="col" className="px-5 py-4 font-semibold">{SPEC_LABELS[k]}</th>)}
                  <th scope="col" className="px-5 py-4"><span className="sr-only">Select</span></th>
                </tr>
              </thead>
              <tbody>
                {p.variants.map((x, i) => (
                  <tr key={x.id} className={`border-b border-line last:border-0 ${i === vi ? "bg-accent/[0.08]" : ""}`}>
                    <th scope="row" className={`${pick ? "num" : "model"} whitespace-nowrap px-5 py-3.5 font-semibold`}>{optTitle(x)}</th>
                    {cmpCols.map((k) => <td key={k} className="px-5 py-3.5 text-muted">{x.specs[k] ?? "—"}</td>)}
                    <td className="px-5 py-3.5 text-right">
                      {i === vi ? <span className="text-[13px] text-subtle">Selected</span> : (
                        <a href="#buy" className="link text-[14px]" onClick={() => setVi(i)}>Select</a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function SpecRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-y-5 border-t border-line py-8 sm:py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] md:gap-x-10">
      <h3 className="text-[21px] font-semibold tracking-[-0.02em] sm:text-[24px]">{title}</h3>
      <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">{children}</dl>
    </div>
  );
}
