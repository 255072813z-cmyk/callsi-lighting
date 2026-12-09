# CALLSI Lighting website — build & deploy

Static Next.js site (`output: "export"`). Product data lives in `src/data/` (in git).
Images do **not** live in git: they are served from S3‑compatible storage at `NEXT_PUBLIC_ASSET_BASE_URL`.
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

## 3. Images → object storage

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

## 4. Deploy the site — Cloudflare Pages (recommended)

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

## 5. Other static hosts (OSS/COS static website, Nginx, Vercel, Netlify)

Upload the contents of `out/`. Folder pages use trailing slashes (`/products/xyz/index.html`).
There is no `/api/lead` on these hosts, so set `NEXT_PUBLIC_LEAD_PROVIDER=formspree` (with
`NEXT_PUBLIC_FORMSPREE_ID`) or `web3forms` (with `NEXT_PUBLIC_WEB3FORMS_KEY`) before building.
Note: Formspree / Web3Forms are hosted outside China and may be slow there; for China‑hosted deployments,
point `NEXT_PUBLIC_LEAD_ENDPOINT` at your own endpoint that accepts the same JSON.

## 6. Forms

- Fields: name, e‑mail (required), company, country, phone, message; spec‑list inquiries attach the list as text.
- Anti‑spam: hidden honeypot field `website`; bots that fill it get a fake "success" and nothing is sent.
- Plain `fetch` + JSON, no third‑party scripts — works in WeChat's in‑app browser.
- Downloads unlock after one form and are remembered in the visitor's browser for 30 days.

## 7. Updating products

The catalogue pipeline in `scripts/` (Python) regenerates `src/data/` and the processed images from the
local source files. After a re-run: `npm run assets:sync`, commit `src/data/`, push — Cloudflare rebuilds.

## 8. Content rules (do not break when editing)

- English only on public pages; no prices, MOQ or lead times.
- Model codes exactly as printed in the catalogue.
- Certifications: CE, RoHS, ETL, ISO 9001 only; warranty 2–3 years.
- The design patent ZL 2021 3 0705892.6 appears only on JLS‑XT2223A48.
- Product images only from the CALLSI catalogue, each on its own model.
