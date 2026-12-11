// Route file only: the page itself is in src/views (shared by every language).
import { AboutPage, aboutMeta } from "@/views/about";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return aboutMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <AboutPage locale={asLocale((await params).lang)} />;
}
