# CALLSI Lighting website — build & deploy

Static Next.js site (`output: "export"`). Product data lives in `src/data/` (in git).
Images do **not** live in git. In the current setup they are uploaded from this machine with every deploy and
served from `/media/` on the site itself (section 4). The alternative is S3‑compatible storage at `NEXT_PUBLIC_ASSET_BASE_URL`.
Raw catalogue material (CDR/PDF/DWG/3D, ~2 GB) stays on the local machine and is ignored by git.

## 1. Requirements

- Node.js 20+ and npm
- Python 3 (only for `npm run preview` and for re-running the catalogue pipeline in `scripts/`)

## 2. Local development

```bash
npm install
cp .env.example .env.local          # then edit
npm run assets:serve                # images on http://localhost:4000 (needs processed-assets/ on this machine)
npm run dev                         # site on http://localhost:3000
```

`npm run build` writes the finished site to `out/`; `npm run preview` serves `out/` on :3000.

## 3. Images → object storage (only for the bucket setup in section 5)

Use any S3‑compatible bucket with a public (CDN) domain. For visitors in mainland China, a bucket on
Alibaba OSS or Tencent COS (with an ICP‑filed domain) is the reliable choice; Cloudflare R2 works well outside China.

1. Fill the `S3_*` variables in `.env.local` (examples for R2 / AWS / OSS / COS are in `.env.example`).
2. Check what would be uploaded, then upload:

   ```bash
   npm run assets:sync:dry
   npm run assets:sync
   ```

   Only files the site actually uses are uploaded (listed in `src/data/assets.json`), with correct
   `Content-Type` and `Cache-Control: public, max-age=31536000, immutable`. Re-runs upload only changed files
   (MD5). `--verify` re-checks the bucket, `--prune` deletes bucket files the site no longer uses.
3. Allow CORS `GET` from the site's domain on the bucket, and set
   `NEXT_PUBLIC_ASSET_BASE_URL=https://<your media domain>` for the site build.

Image URLs carry `?v=<md5>`, so replacing a file never serves a stale cached copy.

## 4. Deploy the site: Cloudflare Pages direct upload (current setup)

The site is live at https://callsi-lighting.pages.dev. It runs on the Cloudflare Pages project `callsi-lighting`,
production branch `main`. The images are uploaded together with the site from this machine, so no bucket is
needed. `*.pages.dev` works for visitors abroad but can be slow or blocked in mainland China.

One-time setup on the machine that deploys (the project already exists):

```bash
npx wrangler@4.173.1 login --scopes account:read user:read pages:write --use-keyring
npx wrangler@4.173.1 pages project create callsi-lighting --production-branch main
```

Every deploy needs `processed-assets/` on this machine:

```bash
npm run deploy                                      # build, copy images into out/media/, upload
npm run deploy -- --dry-run                         # build and stage out/ only
npm run deploy -- --site https://www.your-domain    # after attaching a custom domain to the project
```

`scripts/06-deploy/pages-deploy.mjs` does four things:

1. Builds with `NEXT_PUBLIC_SITE_URL=<site>`, `NEXT_PUBLIC_ASSET_BASE_URL=<site>/media` and
   `NEXT_PUBLIC_LEAD_PROVIDER=function`.
2. Copies the images listed in `src/data/assets.json` into `out/media/`, checking each MD5.
3. Writes `out/_headers`, which caches `/media/*` for a year.
4. Uploads `out/` plus `functions/` with Wrangler.

The optional public settings `NEXT_PUBLIC_CONTACT_EMAIL` and `NEXT_PUBLIC_WHATSAPP_NUMBER` come from the
environment or from `.env.local`.

To set up the form secrets, open the Cloudflare dashboard → Workers & Pages → `callsi-lighting` → Settings →
Variables and Secrets (Production). Add `RESEND_API_KEY` as a secret and `LEAD_TO_EMAIL` as text. A Resend
account without a verified domain can only send to its own sign-up address. Then run `npm run deploy` again,
because Pages applies variable changes only to new deployments.

## 5. Alternative: Cloudflare Pages connected to GitHub, images in a bucket

1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect the GitHub repo `callsi-lighting`, branch `main`.
2. Build command `npm run build`, output directory `out`.
3. Environment variables (Production):

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | `https://www.your-domain` |
   | `NEXT_PUBLIC_ASSET_BASE_URL` | `https://media.your-domain` |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | optional — hidden when empty |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | optional, digits only — hidden when empty |
   | `NEXT_PUBLIC_LEAD_PROVIDER` | `function` |

   Secrets for the form function (mark as *encrypted*; at least one channel):
   `RESEND_API_KEY` + `LEAD_TO_EMAIL` (+ `LEAD_FROM_EMAIL` on a domain verified in Resend),
   `FEISHU_WEBHOOK_URL`, `WECOM_WEBHOOK_URL`. Optional `ALLOWED_ORIGIN=https://www.your-domain`.
4. The `functions/` folder is deployed automatically: forms POST to `/api/lead`.
5. Add the custom domain. `out/404.html` is used for unknown paths.

**Always set `NEXT_PUBLIC_SITE_URL`** — without it canonical URLs, the sitemap and JSON‑LD point at localhost.

## 6. Other static hosts (OSS/COS static website, Nginx, Vercel, Netlify)

Upload the contents of `out/`. Folder pages use trailing slashes (`/products/xyz/index.html`).
There is no `/api/lead` on these hosts, so set `NEXT_PUBLIC_LEAD_PROVIDER=formspree` (with
`NEXT_PUBLIC_FORMSPREE_ID`) or `web3forms` (with `NEXT_PUBLIC_WEB3FORMS_KEY`) before building.
Note: Formspree / Web3Forms are hosted outside China and may be slow there; for China‑hosted deployments,
point `NEXT_PUBLIC_LEAD_ENDPOINT` at your own endpoint that accepts the same JSON.

## 7. Forms

- Fields: name, e‑mail (required), company, country, phone, message; spec‑list inquiries attach the list as text.
- Anti‑spam: hidden honeypot field `website`; bots that fill it get a fake "success" and nothing is sent.
- Plain `fetch` + JSON, no third‑party scripts — works in WeChat's in‑app browser.
- Downloads unlock after one form and are remembered in the visitor's browser for 30 days.

## 8. Updating products

The catalogue pipeline in `scripts/` (Python) regenerates `src/data/` and the processed images from the
local source files. After a re-run, commit `src/data/`, push, and run `npm run deploy`.
With the bucket setup, run `npm run assets:sync` before pushing instead; Cloudflare then rebuilds on its own.

New or changed catalogue text also needs its Chinese and Russian versions in `src/i18n/data.json` (keyed by the
English string). `npm run i18n:check` (also run by `npm run deploy`) lists anything left untranslated.

## 8a. Languages

- English at the root (`/products/…`), Chinese under `/zh/`, Russian under `/ru/`. Every page exists in all three;
  a switcher in the header links to the same page in the other languages, and each page carries hreflang links.
- Routes: `src/app/(en)/…` and `src/app/[lang]/…` are thin wrappers; the pages themselves are in `src/views/`.
- Interface text: `src/i18n/ui.ts` (one object per language, same keys). Catalogue and company text:
  `src/i18n/data.json`. The Chinese follows the catalogue's own wording; the Russian is translated from English and
  should be checked by a native speaker.
- Model codes and printed values (W, V, mm, IP, K) are never translated.
- `/zh/` and `/ru/` have their own 404 page (`out/zh/404.html`, `out/ru/404.html`, copied by the deploy script).

## 9. Content rules (do not break when editing)

- English pages contain no Chinese (except the language switcher's "中文" link); Chinese only under `/zh/`,
  Russian only under `/ru/`. No prices, MOQ or lead times in any language.
- Model codes exactly as printed in the catalogue.
- Certifications: CE, RoHS, ETL, ISO 9001 only; warranty 2–3 years.
- The design patent ZL 2021 3 0705892.6 appears only on JLS‑XT2223A48.
- Product images only from the CALLSI catalogue, each on its own model.
