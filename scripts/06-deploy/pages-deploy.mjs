// Deploy to Cloudflare Pages by direct upload. The script builds the static site and copies in the
// product images: they live in processed-assets/ on this machine, never in git. Then it uploads
// everything with Wrangler, including functions/ (POST /api/lead).
//
//   npm run deploy                                  build, then upload to https://callsi-lighting.pages.dev
//   npm run deploy -- --dry-run                     build and stage out/, upload nothing
//   npm run deploy -- --site https://www.example.com   once a custom domain is attached to the project
//
// One-time setup, see README-DEPLOY.md:
//   npx wrangler@4.173.1 login
//   npx wrangler@4.173.1 pages project create callsi-lighting --production-branch main
// Form secrets (RESEND_API_KEY, LEAD_TO_EMAIL, ...) are set in the Cloudflare dashboard, never here.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "out");
const MEDIA = join(ROOT, "processed-assets");
const WRANGLER = "wrangler@4.173.1";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const DRY = args.includes("--dry-run");
const PROJECT = opt("--project", "callsi-lighting");
const SITE = opt("--site", `https://${PROJECT}.pages.dev`).replace(/\/+$/, "");
const MEDIA_URL = `${SITE}/media`;

function run(cmd, cmdArgs, env = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`\n${cmd} ${cmdArgs.join(" ")} failed (exit ${r.status})`);
    process.exit(r.status || 1);
  }
}

if (!existsSync(join(MEDIA, "images"))) {
  console.error("processed-assets/ is not on this machine. The product images can only be uploaded from the machine that has them.");
  process.exit(1);
}

// 1. Build with the production addresses. These are public values that end up in the HTML anyway.
run("npm", ["run", "build"], {
  NEXT_PUBLIC_SITE_URL: SITE,
  NEXT_PUBLIC_ASSET_BASE_URL: MEDIA_URL,
  NEXT_PUBLIC_LEAD_PROVIDER: process.env.NEXT_PUBLIC_LEAD_PROVIDER || "function",
});
if (!readFileSync(join(OUT, "index.html"), "utf8").includes(`${MEDIA_URL}/images/`)) {
  console.error(`out/index.html does not load its images from ${MEDIA_URL}. Check the build settings.`);
  process.exit(1);
}

// 2. Copy the images the site uses (listed in src/data/assets.json) into out/media/, checking each MD5.
const list = JSON.parse(readFileSync(join(ROOT, "src/data/assets.json"), "utf8"));
let bytes = 0;
for (const [path, meta] of Object.entries(list)) {
  const buf = readFileSync(join(MEDIA, path));
  if (createHash("md5").update(buf).digest("hex") !== meta.md5) {
    console.error(`MD5 mismatch for ${path}: run npm run assets:list, then deploy again.`);
    process.exit(1);
  }
  const dst = join(OUT, "media", path);
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(join(MEDIA, path), dst);
  bytes += buf.length;
}
console.log(`Copied ${Object.keys(list).length} images (${(bytes / 1e6).toFixed(1)} MB) into out/media/`);

// Language 404 pages: Cloudflare Pages serves the nearest 404.html up the folder tree, so /zh/… and /ru/…
// get theirs from out/zh/404.html and out/ru/404.html (built from app/[lang]/404).
for (const lang of ["zh", "ru"]) copyFileSync(join(OUT, lang, "404", "index.html"), join(OUT, lang, "404.html"));

// Language checks: no Chinese on English pages, nothing left untranslated on /zh/ and /ru/.
run("python3", ["-I", "scripts/07-i18n/check_i18n.py", "out"]);

// 3. Response headers. Image URLs carry ?v=<md5>, so a changed image always gets a new URL and
//    images can be cached for a year.
writeFileSync(join(OUT, "_headers"), [
  "/media/*",
  "  Cache-Control: public, max-age=31536000, immutable",
  "  Access-Control-Allow-Origin: *",
  "/*",
  "  X-Content-Type-Options: nosniff",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "",
].join("\n"));

if (DRY) {
  console.log("Dry run: out/ is ready. Nothing was uploaded.");
  process.exit(0);
}

// 4. Upload the static files and functions/.
run("npx", ["--yes", WRANGLER, "pages", "deploy", "out", "--project-name", PROJECT, "--branch", "main",
  "--commit-dirty=true"], { WRANGLER_SEND_METRICS: "false" });
console.log(`\nLive at ${SITE}/`);
