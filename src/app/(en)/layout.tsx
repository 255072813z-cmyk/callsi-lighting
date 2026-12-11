import type { ReactNode } from "react";
import { Shell, shellMeta } from "@/views/shell";

export { viewport } from "@/views/shell";
export const metadata = shellMeta("en");
export default function Layout({ children }: { children: ReactNode }) {
  return <Shell locale="en">{children}</Shell>;
}
