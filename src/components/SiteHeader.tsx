"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSpecList } from "@/lib/storage";

const NAV = [
  { href: "/products/", label: "Products" },
  { href: "/downloads/", label: "Downloads" },
  { href: "/about/", label: "About" },
  { href: "/contact/", label: "Contact" },
];

/** Global nav: 48 px frosted glass. On product pages it scrolls away and the product's own local nav sticks
 *  instead (as on apple.com). */
export function SiteHeader({ brand }: { brand: string }) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const count = useSpecList().length;
  const productPage = /^\/products\/[^/]+\/?$/.test(path);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => { document.documentElement.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [open]);
  const active = (h: string) => path === h || path.startsWith(h);

  return (
    <header className={`site-header ${productPage ? "relative" : "sticky top-0"} z-50`}>
      <div className={`glass border-b ${open ? "border-transparent" : "border-white/[0.08]"}`}>
        <div className="container-x flex h-12 items-center justify-between gap-6">
          <Link href="/" aria-label={`${brand} home`}
            className="text-[17px] font-semibold tracking-[0.14em] text-ink transition-opacity hover:opacity-80">
            {brand}
          </Link>
          <nav className="hidden items-center gap-9 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
                className={`text-[13px] tracking-[-0.01em] transition-colors duration-300 ${active(n.href) ? "text-ink" : "text-ink/70 hover:text-ink"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="-mr-2 flex items-center">
            <Link href="/spec-list/" aria-label={`Spec list, ${count} ${count === 1 ? "item" : "items"}`}
              className="relative inline-flex h-10 items-center gap-2 rounded-full px-2.5 text-[13px] text-ink/80 transition-colors hover:text-ink">
              <svg width="17" height="19" viewBox="0 0 17 19" fill="none" aria-hidden="true">
                <rect x="1.25" y="2.25" width="14.5" height="15.5" rx="3" stroke="currentColor" strokeWidth="1.3" />
                <path d="M5.5 1.25h6M5 7.5h7M5 10.5h7M5 13.5h4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span className="hidden md:inline">Spec List</span>
              {count > 0 && (
                <span className="num absolute -right-0.5 top-0.5 min-w-[17px] rounded-full bg-accent-strong px-1 text-center text-[10px] font-semibold leading-[17px] text-white md:static md:leading-[18px]">
                  {count}
                </span>
              )}
            </Link>
            <button type="button" className="relative inline-flex h-10 w-10 items-center justify-center md:hidden"
              aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}>
              <span aria-hidden="true" className={`absolute h-[1.5px] w-[17px] rounded bg-ink transition-transform duration-300 ease-[var(--ease-hig)] ${open ? "rotate-45" : "-translate-y-[4px]"}`} />
              <span aria-hidden="true" className={`absolute h-[1.5px] w-[17px] rounded bg-ink transition-transform duration-300 ease-[var(--ease-hig)] ${open ? "-rotate-45" : "translate-y-[4px]"}`} />
            </button>
          </div>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="glass fixed inset-x-0 bottom-0 top-12 z-40 md:hidden">
          <ul className="container-x pt-6">
            {NAV.map((n, i) => (
              <li key={n.href} className="rise" style={{ animationDelay: `${i * 0.04}s`, animationDuration: "0.5s" }}>
                <Link href={n.href} className="block py-2.5 text-[28px] font-semibold tracking-[-0.02em] text-ink">{n.label}</Link>
              </li>
            ))}
            <li className="rise mt-6 border-t border-line pt-6" style={{ animationDelay: "0.18s", animationDuration: "0.5s" }}>
              <Link href="/spec-list/" className="block py-2 text-[17px] text-muted">Spec List{count ? ` (${count})` : ""}</Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
