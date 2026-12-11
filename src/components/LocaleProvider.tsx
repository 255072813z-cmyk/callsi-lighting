"use client";
import { createContext, useContext, type ReactNode } from "react";
import { UI } from "@/i18n/ui";
import { lp, type Locale } from "@/lib/i18n";

const Ctx = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export const useLocale = () => useContext(Ctx);
export const useT = () => UI[useContext(Ctx)];
/** Locale-aware path: useLp()("/products/") → "/zh/products/" on Chinese pages. */
export function useLp() {
  const l = useContext(Ctx);
  return (path: string) => lp(l, path);
}
