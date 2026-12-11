// Route file only: the page itself is in src/views (shared by every language).
import { SheetPage, sheetMeta } from "@/views/sheet";
import { productParams } from "@/views/product";

type Props = { params: Promise<{ id: string }> };
export const dynamicParams = false;
export const generateStaticParams = productParams;
export async function generateMetadata({ params }: Props) {
  return sheetMeta("en", (await params).id);
}
export default async function Page({ params }: Props) {
  return <SheetPage locale="en" id={(await params).id} />;
}
