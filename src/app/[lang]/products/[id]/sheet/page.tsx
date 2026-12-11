// Route file only: the page itself is in src/views (shared by every language).
import { SheetPage, sheetMeta } from "@/views/sheet";
import { productParams } from "@/views/product";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string; id: string }> };
export const dynamicParams = false;
export const generateStaticParams = productParams;
export async function generateMetadata({ params }: Props) {
  const p = await params;
  return sheetMeta(asLocale(p.lang), p.id);
}
export default async function Page({ params }: Props) {
  const p = await params;
  return <SheetPage locale={asLocale(p.lang)} id={p.id} />;
}
