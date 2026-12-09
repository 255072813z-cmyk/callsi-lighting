// The one list of media files that may be published (uploaded to the bucket / served on :4000).
//
// Rule: a file is public only if the site data in src/data references it (products, or site.json media). That keeps out, by construction,
//   • the Chinese catalogue PDFs and page previews (owner's rule: English-only site),
//   • images hidden by 03-process-images (scenes, QR codes, Chinese text, watermarks),
//   • images of products left out of the site (e.g. the second product printed with a duplicated model code).
//
// Output: src/data/assets.json — { "<path>": { bytes, md5, type } }. The site builds media URLs as
//   `${NEXT_PUBLIC_ASSET_BASE_URL}/${path}?v=${md5.slice(0, 10)}`
// so a re-processed image gets a new URL even though files are cached as immutable.
//
//   node scripts/05-sync-s3/public-assets.mjs        (also run by assets:sync and assets:serve)
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const MEDIA_DIR = join(ROOT, "processed-assets");
export const LIST_PATH = join(ROOT, "src", "data", "assets.json");

export const CONTENT_TYPES = {
  ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
  ".avif": "image/avif", ".pdf": "application/pdf", ".json": "application/json", ".mp4": "video/mp4",
};

export function md5File(path) {
  return createHash("md5").update(readFileSync(path)).digest("hex");
}

/** Paths (relative to processed-assets/) referenced by the site data. */
export function referencedPaths() {
  const dir = join(ROOT, "src", "data", "products");
  const paths = new Set();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const s = JSON.parse(readFileSync(join(dir, f), "utf8"));
    for (const im of s.images ?? []) for (const file of im.files ?? []) paths.add(file.path);
  }
  return [...paths].sort();
}

export const SITE_MEDIA_PATH = join(ROOT, "src", "data", "site-media.json");

/** Images named in src/data/site.json (e.g. the WeChat QR codes from the back cover). Naming an image there
 *  is the owner's explicit decision to publish it, even if 03-process-images hid it by default (QR codes). */
function siteMedia(imgManifest) {
  const site = JSON.parse(readFileSync(join(ROOT, "src", "data", "site.json"), "utf8"));
  const keys = (site.contact?.wechatQr ?? []).map((q) => q.key);
  const out = {};
  for (const k of keys) {
    const m = imgManifest[k];
    if (!m) throw new Error(`site.json names ${k}, which is not in the images manifest`);
    out[k] = { width: m.width, height: m.height, files: m.files.map(({ w, h, path }) => ({ w, h, path })) };
  }
  return out;
}

export function buildPublicList({ write = true } = {}) {
  const imgManifest = JSON.parse(readFileSync(join(MEDIA_DIR, "images", "manifest.json"), "utf8"));
  const media = siteMedia(imgManifest);
  const publicKeys = new Set([...Object.values(imgManifest).filter((i) => i.public).map((i) => i.key), ...Object.keys(media)]);
  const list = {};
  const problems = [];
  const sitePaths = Object.values(media).flatMap((m) => m.files.map((f) => f.path));
  for (const p of [...new Set([...referencedPaths(), ...sitePaths])].sort()) {
    const abs = join(MEDIA_DIR, p);
    const key = p.replace(/^images\//, "").replace(/-\d+\.\w+$/, "");
    if (!publicKeys.has(key)) problems.push(`${p}: referenced by site data but not public in the images manifest`);
    if (!existsSync(abs)) { problems.push(`${p}: file missing`); continue; }
    const type = CONTENT_TYPES[extname(p).toLowerCase()];
    if (!type) problems.push(`${p}: unknown content type`);
    list[p] = { bytes: statSync(abs).size, md5: md5File(abs), type };
  }
  if (problems.length) throw new Error("public asset list:\n  " + problems.join("\n  "));
  if (write) {
    writeFileSync(LIST_PATH, JSON.stringify(list, null, 1) + "\n");
    writeFileSync(SITE_MEDIA_PATH, JSON.stringify(media, null, 1) + "\n");
  }
  return list;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // A fresh clone (Cloudflare Pages, CI) has no processed-assets/: media lives in the bucket, not in git.
  // Build with the lists committed in src/data/ instead of regenerating them.
  if (!existsSync(join(MEDIA_DIR, "images", "manifest.json"))) {
    if (!existsSync(LIST_PATH) || !existsSync(SITE_MEDIA_PATH)) {
      throw new Error("processed-assets/ is missing and src/data/assets.json or site-media.json is not committed");
    }
    console.log("processed-assets/ is not on this machine: using the committed src/data/assets.json");
    process.exit(0);
  }
  const list = buildPublicList();
  const n = Object.keys(list).length;
  const mb = Object.values(list).reduce((a, f) => a + f.bytes, 0) / 1e6;
  console.log(`${n} public files, ${mb.toFixed(1)} MB → src/data/assets.json`);
}
