// Cloudflare Pages Function: POST /api/lead — receives website forms and forwards them.
// Deployed automatically with the site when this repo is connected to Cloudflare Pages (functions/ folder).
// Secrets live in Pages → Settings → Environment variables (never in the repo). Any of these channels:
//   RESEND_API_KEY + LEAD_TO_EMAIL (+ LEAD_FROM_EMAIL, a sender on a domain verified in Resend)
//   FEISHU_WEBHOOK_URL            Feishu / Lark group bot
//   WECOM_WEBHOOK_URL             WeCom (企业微信) group bot
// Optional: ALLOWED_ORIGIN (e.g. https://www.example.com) to refuse posts from other sites.
const MAX = 8000;

const json = (status, body, origin) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}) },
  });

function clean(v, n = 500) {
  return typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n) : "";
}

export async function onRequestOptions({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  if (env.ALLOWED_ORIGIN && origin !== env.ALLOWED_ORIGIN) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: { "Access-Control-Allow-Origin": origin || "*", "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" },
  });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  if (env.ALLOWED_ORIGIN && origin && origin !== env.ALLOWED_ORIGIN) return json(403, { ok: false, error: "origin" });
  const raw = await request.text();
  if (raw.length > MAX * 2) return json(413, { ok: false, error: "too large" }, origin);
  let d;
  try { d = JSON.parse(raw); } catch { return json(400, { ok: false, error: "bad json" }, origin); }
  if (clean(d.website)) return json(200, { ok: true }, origin); // honeypot: silently drop bots

  const lead = {
    kind: clean(d.kind, 20) || "contact", name: clean(d.name, 120), email: clean(d.email, 200),
    company: clean(d.company, 200), country: clean(d.country, 100), phone: clean(d.phone, 60),
    message: clean(d.message, MAX), items: clean(d.items, MAX), page: clean(d.page, 300),
  };
  if (!lead.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return json(400, { ok: false, error: "name and e-mail required" }, origin);

  const lines = [
    `Type: ${lead.kind}`, `Name: ${lead.name}`, `E-mail: ${lead.email}`,
    lead.company && `Company: ${lead.company}`, lead.country && `Country: ${lead.country}`, lead.phone && `Phone: ${lead.phone}`,
    lead.message && `\nMessage:\n${lead.message}`, lead.items && `\n${lead.items}`, lead.page && `\nPage: ${lead.page}`,
  ].filter(Boolean);
  const text = lines.join("\n");
  const subject = `[CALLSI website] ${lead.kind} from ${lead.name}${lead.company ? ` (${lead.company})` : ""}`;

  const jobs = [];
  if (env.RESEND_API_KEY && env.LEAD_TO_EMAIL) {
    jobs.push(fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.LEAD_FROM_EMAIL || "CALLSI website <onboarding@resend.dev>",
        to: env.LEAD_TO_EMAIL.split(",").map((s) => s.trim()), reply_to: lead.email, subject, text }),
    }));
  }
  if (env.FEISHU_WEBHOOK_URL) {
    jobs.push(fetch(env.FEISHU_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msg_type: "text", content: { text: `${subject}\n\n${text}` } }) }));
  }
  if (env.WECOM_WEBHOOK_URL) {
    jobs.push(fetch(env.WECOM_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msgtype: "text", text: { content: `${subject}\n\n${text}`.slice(0, 2000) } }) }));
  }
  if (!jobs.length) return json(503, { ok: false, error: "no lead channel configured" }, origin);
  const results = await Promise.allSettled(jobs);
  const delivered = results.some((r) => r.status === "fulfilled" && r.value.ok);
  return json(delivered ? 200 : 502, { ok: delivered }, origin);
}
