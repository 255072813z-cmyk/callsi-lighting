// Route file only: the page itself is in src/views (shared by every language).
import { Home, homeMeta } from "@/views/home";

export const metadata = homeMeta("en");
export default function Page() {
  return <Home locale="en" />;
}
