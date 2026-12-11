// 404 for any URL that matches no route (the site has one root layout per language, so this page brings its own
// <html>). Static export writes it to out/404.html.
import { Shell, shellMeta } from "@/views/shell";
import { NotFoundView } from "@/views/not-found";

export const metadata = { ...shellMeta("en"), title: "Page not found", robots: { index: false, follow: true } };
export default function GlobalNotFound() {
  return <Shell locale="en"><NotFoundView locale="en" /></Shell>;
}
