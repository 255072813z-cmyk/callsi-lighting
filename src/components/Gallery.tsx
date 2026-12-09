"use client";
import { useRef, useState } from "react";
import type { Pic } from "@/lib/types";
import { Picture } from "./Picture";

const KIND: Record<string, string> = { product: "Product", detail: "Detail", "dimension-drawing": "Dimensions" };

/** One light plinth; swipe on phones (scroll-snap), thumbnails on larger screens. */
export function Gallery({ pics }: { pics: (Pic & { kind: string })[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  if (!pics.length) return <div className="stage-light aspect-[4/3] rounded-[var(--radius-tile)]" />;
  const go = (j: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: j * el.clientWidth, behavior: "smooth" });
    setI(j);
  };
  return (
    <div>
      <div ref={ref} aria-roledescription="carousel" aria-label="Product images"
        onScroll={(e) => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        className="stage-light no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[var(--radius-tile)]">
        {pics.map((p, j) => (
          <div key={p.src} role="group" aria-roledescription="slide" aria-label={`${j + 1} of ${pics.length}: ${KIND[p.kind] ?? p.kind}`}
            className={`h-full w-full shrink-0 snap-center ${p.kind === "dimension-drawing" ? "p-[6%]" : "p-[9%]"}`}>
            <Picture pic={p} stage="none" eager={j === 0} sizes="(min-width: 1024px) 620px, 100vw" className="h-full w-full" />
          </div>
        ))}
      </div>
      {pics.length > 1 && (
        <>
          <div className="mt-4 hidden flex-wrap justify-center gap-2.5 sm:flex" role="tablist" aria-label="Choose an image">
            {pics.map((p, j) => (
              <button key={p.src} type="button" role="tab" aria-selected={j === i} aria-label={`Show image ${j + 1}: ${KIND[p.kind] ?? p.kind}`}
                onClick={() => go(j)}
                className={`h-[60px] w-[72px] overflow-hidden rounded-[12px] transition-[box-shadow,opacity] duration-300 ${j === i
                  ? "shadow-[0_0_0_2px_var(--color-accent)]" : "opacity-60 shadow-[0_0_0_1px_var(--color-line)] hover:opacity-100"}`}>
                <Picture pic={p} sizes="72px" className="h-full w-full p-1.5" />
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-center gap-2 sm:hidden" aria-hidden="true">
            {pics.map((p, j) => (
              <span key={p.src} className={`h-[7px] rounded-full transition-all duration-300 ${j === i ? "w-5 bg-ink" : "w-[7px] bg-white/30"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
