// Route file only: the page itself is in src/views (shared by every language).
import { SpecListPage, specListMeta } from "@/views/spec-list";

export const metadata = specListMeta("en");
export default function Page() {
  return <SpecListPage locale="en" />;
}
