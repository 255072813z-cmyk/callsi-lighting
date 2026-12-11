// Route file only: the page itself is in src/views (shared by every language).
import { DownloadsPage, downloadsMeta } from "@/views/downloads";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return downloadsMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <DownloadsPage locale={asLocale((await params).lang)} />;
}
