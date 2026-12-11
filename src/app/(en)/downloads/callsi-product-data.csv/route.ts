import { productCsv } from "@/views/csv";

export const dynamic = "force-static";
export function GET() {
  return productCsv("en");
}
