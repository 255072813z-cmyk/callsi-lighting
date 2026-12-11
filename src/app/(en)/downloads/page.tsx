// Route file only: the page itself is in src/views (shared by every language).
import { DownloadsPage, downloadsMeta } from "@/views/downloads";

export const metadata = downloadsMeta("en");
export default function Page() {
  return <DownloadsPage locale="en" />;
}
