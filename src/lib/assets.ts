// Media URLs. Files live in the bucket / CDN at NEXT_PUBLIC_ASSET_BASE_URL (npm run assets:serve locally).
// ?v=<md5> makes every re-processed image a new URL, so the bucket can cache files as immutable.
import assets from "@/data/assets.json";
import type { ImageFile, Pic } from "./types";

const BASE = (process.env.NEXT_PUBLIC_ASSET_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");
const LIST = assets as Record<string, { md5: string }>;

export function assetUrl(path: string): string {
  const f = LIST[path];
  if (!f) throw new Error(`asset not in the public list (src/data/assets.json): ${path}`);
  return `${BASE}/${path}?v=${f.md5.slice(0, 10)}`;
}

export function pic(img: { width: number; height: number; files: ImageFile[]; presentation?: string }, alt: string,
  target = 800): Pic {
  const files = [...img.files].sort((a, b) => a.w - b.w);
  const best = files.find((f) => f.w >= target) ?? files[files.length - 1];
  return {
    src: assetUrl(best.path),
    srcSet: files.map((f) => `${assetUrl(f.path)} ${f.w}w`).join(", "),
    width: best.w, height: best.h, cutout: img.presentation === "cutout", alt,
  };
}
