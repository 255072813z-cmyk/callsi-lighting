// Route file only: the page itself is in src/views (shared by every language).
import { ContactPage, contactMeta } from "@/views/contact";

export const metadata = contactMeta("en");
export default function Page() {
  return <ContactPage locale="en" />;
}
