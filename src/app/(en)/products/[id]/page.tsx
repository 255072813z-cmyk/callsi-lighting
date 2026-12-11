// Route file only: the page itself is in src/views (shared by every language).
import { ProductPage, productMeta } from "@/views/product";
import { productParams } from "@/views/product";

type Props = { params: Promise<{ id: string }> };
export const dynamicParams = false;
export const generateStaticParams = productParams;
export async function generateMetadata({ params }: Props) {
  return productMeta("en", (await params).id);
}
export default async function Page({ params }: Props) {
  return <ProductPage locale="en" id={(await params).id} />;
}
