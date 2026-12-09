import Link from "next/link";
import { notFound } from "next/navigation";
import { allSeries, categoryOf, getSeries, site } from "@/lib/data";
import { pic } from "@/lib/assets";
import { config } from "@/lib/config";
import { SPEC_LABELS, VARIANT_ORDER } from "@/lib/specs";
import { Picture } from "@/components/Picture";
import { PrintButton } from "@/components/PrintButton";
import { meta } from "@/lib/seo";

export const dynamicParams = false;
export function generateStaticParams() {
  return allSeries().map((s) => ({ id: s.id }));
}
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const s = getSeries(id);
  if (!s) return {};
  return { ...meta({ title: `Spec sheet ${s.models[0]}`, description: `A4 specification sheet for ${s.name} ${s.models.join(", ")}.`,
    path: `/products/${id}/sheet/` }), robots: { index: false, follow: true } };
}

/** A4 spec sheet — prints on white (see @media print in globals.css). */
export default async function SheetPage({ params }: Props) {
  const { id } = await params;
  const s = getSeries(id);
  if (!s) notFound();
  const imgs = s.images.filter((i) => i.role === "product").slice(0, 2);
  const drawing = s.images.find((i) => i.role === "dimension-drawing");
  const vkeys = VARIANT_ORDER.filter((k) => s.variants.some((v) => v.specs[k]));
  return (
    <div className="container-x max-w-[900px] pt-10">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/products/${s.id}/`} className="link">← Back to product</Link>
        <PrintButton />
      </div>
      <article className="card p-8 print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-6 border-b border-line pb-5">
          <div>
            <div className="text-[13px] text-muted">{site.siteName} · {categoryOf(s)}</div>
            <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.015em]">{s.name}</h1>
            <div className="mono mt-1 text-[14px] text-muted">{s.models.join(" · ")}</div>
            {s.patent && <div className="mt-2 text-[12px] text-muted">{s.patent.label} {s.patent.number}</div>}
          </div>
          <div className="text-right text-[12px] text-muted">
            <div>{site.contact.phoneDisplay}</div>
            {config.email && <div>{config.email}</div>}
            <div>{site.contact.website}</div>
          </div>
        </header>
        <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_1.2fr] print:grid-cols-[1fr_1.2fr]">
          <div className="grid gap-3">
            {imgs.map((i) => (
              <Picture key={i.key} pic={pic(i, s.name, 800)} sizes="360px" className="aspect-[4/3] rounded-xl p-4 break-avoid" />
            ))}
            {drawing && <Picture pic={pic(drawing, `${s.name} dimensions`, 800)} sizes="360px" className="rounded-xl p-2 break-avoid" />}
          </div>
          <div>
            {s.description && <p className="text-[14px] leading-relaxed">{s.description}</p>}
            <table className="spec-table mt-4 w-full">
              <tbody>
                {s.specs.map((x) => <tr key={x.key}><th scope="row">{x.label}</th><td>{x.value}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
        {(s.variants.length > 1 || vkeys.length > 0) && (
          <table className="mt-6 w-full text-left text-[13px] break-avoid">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-4 font-normal">Model</th>
                {vkeys.map((k) => <th key={k} className="py-2 pr-4 font-normal">{SPEC_LABELS[k]}</th>)}
              </tr>
            </thead>
            <tbody>
              {s.variants.map((v) => (
                <tr key={v.id} className="border-b border-line">
                  <td className="mono py-1.5 pr-4">{v.model}</td>
                  {vkeys.map((k) => <td key={k} className="py-1.5 pr-4">{v.specs[k] ?? "—"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {s.features.length > 0 && (
          <ul className="mt-6 grid list-disc gap-1 pl-5 text-[13px] sm:grid-cols-2 print:grid-cols-2">
            {s.features.map((f) => <li key={f}>{f}</li>)}
          </ul>
        )}
        <footer className="mt-8 border-t border-line pt-4 text-[11px] text-muted">
          Specifications as printed in the {site.brand} catalogue. {site.certifications.join(" · ")} · Warranty {site.warranty}.
        </footer>
      </article>
    </div>
  );
}
