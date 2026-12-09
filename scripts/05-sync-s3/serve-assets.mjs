#!/usr/bin/env node
// Local stand-in for the media bucket: `npm run assets:serve` → http://localhost:4000
// Serves exactly the public list (src/data/assets.json) from processed-assets/, with CORS and the same
// Content-Type the bucket will use — so a page that works locally also works against the CDN. Anything not
// in the list (Chinese catalogue PDFs, hidden images) is a 404, as it will be in production.
// Set NEXT_PUBLIC_ASSET_BASE_URL=http://localhost:4000 in .env.local while developing.
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { buildPublicList, MEDIA_DIR } from "./public-assets.mjs";

const PORT = Number(process.env.ASSETS_PORT || 4000);
let list = buildPublicList();

const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  const url = new URL(req.url, "http://localhost");
  let path;
  try { path = decodeURIComponent(url.pathname).replace(/^\/+/, ""); } catch { return res.writeHead(400).end(); }
  if (path === "" || path === "assets.json") {
    if (path === "") list = buildPublicList(); // refresh after re-running the pipeline
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(req.method === "HEAD" ? undefined : JSON.stringify(list, null, 1));
  }
  const f = list[path];
  if (!f) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end(`not public: ${path}\n(only files listed in src/data/assets.json are served)\n`);
  }
  res.writeHead(200, { "Content-Type": f.type, "Content-Length": f.bytes, ETag: `"${f.md5}"`,
    "Cache-Control": "no-cache" }); // locally always revalidate; the bucket uses immutable + ?v=
  if (req.method === "HEAD") return res.end();
  createReadStream(join(MEDIA_DIR, path)).pipe(res);
});

server.listen(PORT, () => {
  console.log(`assets: ${Object.keys(list).length} public files on http://localhost:${PORT}  (index: /assets.json)`);
});
