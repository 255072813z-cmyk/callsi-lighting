import type { ReactNode } from "react";
import { Shell, shellMeta } from "@/views/shell";
import { asLocale, PREFIXED } from "@/lib/i18n";

// /zh/… and /ru/… — a second root layout, so <html lang> matches the language.
export { viewport } from "@/views/shell";
export const dynamicParams = false;
export const generateStaticParams = () => PREFIXED.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return shellMeta(asLocale((await params).lang));
}
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  return <Shell locale={asLocale((await params).lang)}>{children}</Shell>;
}
