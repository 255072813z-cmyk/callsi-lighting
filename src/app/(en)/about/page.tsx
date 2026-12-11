// Route file only: the page itself is in src/views (shared by every language).
import { AboutPage, aboutMeta } from "@/views/about";

export const metadata = aboutMeta("en");
export default function Page() {
  return <AboutPage locale="en" />;
}
