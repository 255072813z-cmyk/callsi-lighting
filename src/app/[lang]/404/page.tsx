// The /zh/ and /ru/ 404 pages. The deploy script copies out/<lang>/404/index.html to out/<lang>/404.html,
// which Cloudflare Pages serves for missing pages under that folder.
import { NotFoundView } from "@/views/not-found";
import { asLocale, dict } from "@/lib/i18n";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return { title: dict(asLocale((await params).lang)).notFound.title, robots: { index: false, follow: true } };
}
export default async function Page({ params }: Props) {
  return <NotFoundView locale={asLocale((await params).lang)} />;
}
