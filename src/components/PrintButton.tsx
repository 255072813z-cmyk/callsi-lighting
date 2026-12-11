"use client";
import { useT } from "./LocaleProvider";

export function PrintButton() {
  const label = useT().sheet.print;
  return <button type="button" className="btn-primary no-print" onClick={() => window.print()}>{label}</button>;
}
