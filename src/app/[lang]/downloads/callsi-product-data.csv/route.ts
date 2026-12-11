import { productCsv } from "@/views/csv";
import { asLocale, PREFIXED } from "@/lib/i18n";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => PREFIXED.map((lang) => ({ lang }));
export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  return productCsv(asLocale((await params).lang));
}
