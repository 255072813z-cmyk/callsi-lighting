// Route file only: the page itself is in src/views (shared by every language).
import { SpecListPage, specListMeta } from "@/views/spec-list";
import { asLocale } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return specListMeta(asLocale((await params).lang));
}
export default async function Page({ params }: Props) {
  return <SpecListPage locale={asLocale((await params).lang)} />;
}
