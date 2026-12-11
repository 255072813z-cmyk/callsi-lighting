// Route file only: the page itself is in src/views (shared by every language).
import { ProductsPage, productsMeta } from "@/views/products";

export const metadata = productsMeta("en");
export default function Page() {
  return <ProductsPage locale="en" />;
}
