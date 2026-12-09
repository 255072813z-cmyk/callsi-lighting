#!/usr/bin/env node
// Upload the public media (src/data/assets.json) to S3-compatible storage — Cloudflare R2, AWS S3,
// Alibaba OSS, Tencent COS, MinIO… No dependencies: AWS Signature V4 over Node's fetch.
//
//   npm run assets:sync -- --dry-run     what would be uploaded, nothing sent
//   npm run assets:sync                  upload new / changed files only
//   npm run assets:sync -- --verify      also HEAD every file and re-upload when the remote copy differs
//   npm run assets:sync -- --prune       also delete remote files under the prefix that are no longer public
//
// Incremental: a local state file (.asset-manifest.<bucket>.json, git-ignored) remembers the MD5 of every
// uploaded key; only files whose MD5 changed are sent. Every PUT carries Content-MD5 (the store rejects a
// corrupted upload), the right Content-Type and `Cache-Control: public, max-age=31536000, immutable`
// (URLs are versioned with ?v=<md5>, see public-assets.mjs).
//
// Settings come from the environment or .env.local / .env (see .env.example):
//   S3_ENDPOINT  S3_REGION  S3_BUCKET  S3_ACCESS_KEY_ID  S3_SECRET_ACCESS_KEY  [S3_PREFIX] [S3_FORCE_PATH_STYLE]
import { createHash, createHmac } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPublicList, MEDIA_DIR, ROOT } from "./public-assets.mjs";

export const CACHE_CONTROL = "public, max-age=31536000, immutable";
const CONCURRENCY = 8;

// ------------------------------------------------------------------------------------------- env
function loadEnvFiles() {
  for (const f of [".env.local", ".env"]) {
    const p = join(ROOT, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}

function config() {
  loadEnvFiles();
  const e = process.env;
  const missing = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter((k) => !e[k]);
  return {
    missing,
    endpoint: (e.S3_ENDPOINT || "").replace(/\/+$/, ""),
    region: e.S3_REGION || "auto",
    bucket: e.S3_BUCKET || "",
    accessKeyId: e.S3_ACCESS_KEY_ID || "",
    secretAccessKey: e.S3_SECRET_ACCESS_KEY || "",
    prefix: (e.S3_PREFIX || "").replace(/^\/+|\/+$/g, ""),
    pathStyle: (e.S3_FORCE_PATH_STYLE ?? "true") !== "false",
  };
}

// ------------------------------------------------------------------------------------- SigV4
const sha256hex = (d) => createHash("sha256").update(d).digest("hex");
const hmac = (k, d) => createHmac("sha256", k).update(d).digest();
// RFC 3986 encoding as S3 expects it (slashes kept in object keys)
const enc = (s, keepSlash = true) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(keepSlash ? /%2F/g : /$^/, "/");

/**
 * Sign a request. Returns the headers to send (incl. Authorization).
 * `path` is the already-encoded absolute path, `query` an object of raw query params.
 */
export function signV4({ method, host, path, query = {}, headers = {}, payloadHash, region, accessKeyId,
  secretAccessKey, service = "s3", amzDate }) {
  amzDate ??= new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const h = { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])),
    host, "x-amz-date": amzDate, "x-amz-content-sha256": payloadHash };
  const names = Object.keys(h).sort();
  const canonicalQuery = Object.keys(query).sort()
    .map((k) => `${enc(k, false)}=${enc(String(query[k]), false)}`).join("&");
  const canonical = [method, path, canonicalQuery, names.map((n) => `${n}:${h[n]}\n`).join(""), names.join(";"),
    payloadHash].join("\n");
  const scope = `${date}/${region}/${service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, date), region), service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  h.authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, ` +
    `Signature=${signature}`;
  return { headers: h, signature };
}

function client(cfg) {
  const u = new URL(cfg.endpoint);
  const host = cfg.pathStyle ? u.host : `${cfg.bucket}.${u.host}`;
  const base = cfg.pathStyle ? `/${enc(cfg.bucket)}` : "";
  return async function request(method, key, { body, headers = {}, query = {} } = {}) {
    const path = `${base}/${key ? enc(key) : ""}`;
    const payload = body ?? Buffer.alloc(0);
    const { headers: signed } = signV4({ method, host, path, query, headers, payloadHash: sha256hex(payload),
      region: cfg.region, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey });
    delete signed.host; // fetch sets it
    const qs = new URLSearchParams(query).toString();
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(`${u.protocol}//${host}${path}${qs ? "?" + qs : ""}`,
          { method, headers: signed, body: method === "PUT" ? payload : undefined });
        if (res.status >= 500 && attempt < 4) throw new Error(`HTTP ${res.status}`);
        return res;
      } catch (err) {
        if (attempt >= 4) throw err;
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      }
    }
  };
}

let authFailures = 0; // stop early on wrong keys instead of failing every file
function checkAuth(res) {
  if (res.status === 401 || res.status === 403) {
    if (++authFailures >= 3) throw new Error(`the bucket refused the credentials (HTTP ${res.status}) — ` +
      "check S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY / S3_REGION and the token's permissions");
  }
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

async function listKeys(req, prefix) {
  const keys = [];
  let token;
  do {
    const query = { "list-type": "2", prefix: prefix ? prefix + "/" : "", ...(token ? { "continuation-token": token } : {}) };
    const res = await req("GET", "", { query });
    const xml = await res.text();
    if (!res.ok) throw new Error(`list failed: HTTP ${res.status} ${xml.slice(0, 300)}`);
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1].replace(/&amp;/g, "&"));
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? xml.match(/<NextContinuationToken>([^<]+)</)?.[1] : undefined;
  } while (token);
  return keys;
}

// --------------------------------------------------------------------------------------- main
async function main() {
  const args = new Set(process.argv.slice(2));
  const dry = args.has("--dry-run"), verify = args.has("--verify"), prune = args.has("--prune");
  const cfg = config();
  const list = buildPublicList();
  const objKey = (p) => (cfg.prefix ? `${cfg.prefix}/${p}` : p);
  const statePath = join(ROOT, `.asset-manifest.${(cfg.bucket || "unset").replace(/[^\w.-]/g, "_")}.json`);
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};

  let todo = Object.entries(list).filter(([p, f]) => state[objKey(p)] !== f.md5);
  const total = Object.values(list).reduce((a, f) => a + f.bytes, 0);
  console.log(`${Object.keys(list).length} public files (${(total / 1e6).toFixed(1)} MB); ` +
    `${todo.length} new or changed since the last sync to ${cfg.bucket || "(bucket not set)"}`);

  if (dry && cfg.missing.length) {
    for (const [p, f] of todo.slice(0, 15)) console.log(`  would upload ${objKey(p)}  ${f.type}  ${(f.bytes / 1024).toFixed(0)} KB`);
    if (todo.length > 15) console.log(`  … and ${todo.length - 15} more`);
    console.log(`(dry run; not connected — set ${cfg.missing.join(", ")} to compare with the bucket)`);
    return;
  }
  if (cfg.missing.length) {
    console.error(`Missing settings: ${cfg.missing.join(", ")} — copy .env.example to .env.local and fill them in.`);
    process.exit(2);
  }
  const req = client(cfg);

  if (verify) { // trust the bucket, not the state file: HEAD every object
    const stale = [];
    await pool(Object.entries(list), CONCURRENCY, async ([p, f]) => {
      const res = await req("HEAD", objKey(p));
      checkAuth(res);
      const etag = (res.headers.get("etag") || "").replace(/"/g, "");
      if (!res.ok || etag !== f.md5) stale.push([p, f]);
      else state[objKey(p)] = f.md5;
    });
    todo = stale;
    console.log(`verify: ${stale.length} file(s) missing or different in the bucket`);
  }

  let done = 0, bytes = 0;
  const failures = [];
  await pool(todo, CONCURRENCY, async ([p, f]) => {
    if (dry) { console.log(`  would upload ${objKey(p)}  ${f.type}  ${(f.bytes / 1024).toFixed(0)} KB`); return; }
    const body = readFileSync(join(MEDIA_DIR, p));
    const res = await req("PUT", objKey(p), { body, headers: {
      "content-type": f.type, "cache-control": CACHE_CONTROL,
      "content-md5": Buffer.from(f.md5, "hex").toString("base64"), "content-length": body.length } });
    checkAuth(res);
    if (!res.ok) { failures.push(`${objKey(p)}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`); return; }
    state[objKey(p)] = f.md5;
    done++; bytes += body.length;
    if (done % 50 === 0) console.log(`  ${done}/${todo.length} uploaded`);
  });

  let pruned = 0;
  if (prune) {
    const wanted = new Set(Object.keys(list).map(objKey));
    const extra = (await listKeys(req, cfg.prefix)).filter((k) => !wanted.has(k));
    await pool(extra, CONCURRENCY, async (k) => {
      if (dry) { console.log(`  would delete ${k}`); return; }
      const res = await req("DELETE", k);
      if (res.ok || res.status === 404) { delete state[k]; pruned++; } else failures.push(`delete ${k}: HTTP ${res.status}`);
    });
    if (dry) console.log(`  ${extra.length} remote file(s) are no longer public`);
  }

  if (!dry) {
    writeFileSync(statePath + ".tmp", JSON.stringify(state, null, 1));
    renameSync(statePath + ".tmp", statePath);
  }
  console.log(dry ? "(dry run — nothing sent)" :
    `uploaded ${done} file(s), ${(bytes / 1e6).toFixed(1)} MB${prune ? `; deleted ${pruned}` : ""}`);
  if (failures.length) {
    console.error(`${failures.length} failure(s):\n  ` + failures.slice(0, 20).join("\n  "));
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message || e); process.exit(1); });
}
