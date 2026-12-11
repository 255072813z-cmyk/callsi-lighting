import Link from "next/link";
import { dict, lp, type Locale } from "@/lib/i18n";

export function NotFoundView({ locale: l }: { locale: Locale }) {
  const t = dict(l).notFound;
  return (
    <div className="container-x py-32 text-center">
      <div className="eyebrow">404</div>
      <h1 className="h-section mt-3">{t.title}</h1>
      <p className="mt-3 text-muted">{t.text}</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href={lp(l, "/products/")} className="btn-primary">{t.browse}</Link>
        <Link href={lp(l, "/")} className="btn-ghost">{t.home}</Link>
      </div>
    </div>
  );
}
