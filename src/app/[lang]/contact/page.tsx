// Route file only: the page itself is in src/views (shared by every language).
import { ContactPage, contactMeta } from "@/views/contact";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return contactMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <ContactPage locale={asLocale((await params).lang)} />;
}
