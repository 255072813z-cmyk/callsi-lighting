// Route file only: the page itself is in src/views (shared by every language).
import { ProductsPage, productsMeta } from "@/views/products";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return productsMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <ProductsPage locale={asLocale((await params).lang)} />;
}
