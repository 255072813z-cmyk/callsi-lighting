// Route file only: the page itself is in src/views (shared by every language).
import { Home, homeMeta } from "@/views/home";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return homeMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <Home locale={asLocale((await params).lang)} />;
}
