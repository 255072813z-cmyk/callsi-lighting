import type { Pic } from "@/lib/types";

export type Stage = "light" | "dark" | "none";

/** Catalogue image on a stage (see .stage-* in globals.css).
 *  light — studio plinth; opaque photos are multiplied into it so their white backdrop disappears.
 *  dark  — spotlight for cut-outs; an opaque photo asked for "dark" gets the light plinth instead (no white boxes).
 *  none  — bare image; the parent provides the stage. */
export function Picture({ pic, sizes = "(min-width: 1024px) 33vw, 100vw", className = "", imgClassName = "",
  eager = false, stage = "light" }:
  { pic: Pic; sizes?: string; className?: string; imgClassName?: string; eager?: boolean; stage?: Stage }) {
  const fit = /(^|\s)object-(cover|fill|none|scale-down)(\s|$)/.test(imgClassName) ? "" : "object-contain";
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={pic.src} srcSet={pic.srcSet} sizes={sizes} width={pic.width} height={pic.height} alt={pic.alt}
      loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : undefined}
      draggable={false}
      className={`${pic.cutout ? "pic-cutout" : "pic-studio"} h-full w-full ${fit} ${imgClassName}`} />
  );
  if (stage === "none") return <div className={className}>{img}</div>;
  const s = stage === "dark" && pic.cutout ? "stage-dark" : "stage-light";
  return <div className={`${s} flex items-center justify-center overflow-hidden ${className}`}>{img}</div>;
}
