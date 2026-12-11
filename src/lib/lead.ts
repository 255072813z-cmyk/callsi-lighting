"use client";
// Lead capture for a static site. Where the lead goes is chosen by env (see .env.example):
//   function  (default) → POST NEXT_PUBLIC_LEAD_ENDPOINT (/api/lead = functions/api/lead.js on Cloudflare Pages,
//                          which forwards to Resend e-mail, Feishu and/or WeCom webhooks — keys stay server-side)
//   formspree           → https://formspree.io/f/<NEXT_PUBLIC_FORMSPREE_ID>
//   web3forms           → https://api.web3forms.com/submit with NEXT_PUBLIC_WEB3FORMS_KEY (a public key by design)
// Plain fetch + JSON only, which WeChat's in-app browser supports. The honeypot field `website` must stay empty.
import { config } from "./config";

export type Lead = {
  kind: "inquiry" | "contact" | "download";
  name: string;
  email: string;
  company?: string;
  country?: string;
  phone?: string;
  message?: string;
  items?: string;
  page?: string;
  website?: string; // honeypot
};

/** Errors are codes; the form shows them in the page's language. */
export type LeadResult = { ok: true } | { ok: false; error: "invalid" | "none" | "http" | "network"; status?: number };

export async function submitLead(lead: Lead): Promise<LeadResult> {
  if (lead.website) return { ok: true }; // a bot filled the hidden field: pretend success, send nothing
  if (!lead.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email.trim()))
    return { ok: false, error: "invalid" };
  const body = { ...lead, page: lead.page ?? (typeof location !== "undefined" ? location.href : ""), website: undefined };
  const subject = `[CALLSI website] ${lead.kind} from ${lead.name}${lead.company ? ` (${lead.company})` : ""}`;
  const { provider, endpoint, formspreeId, web3formsKey } = config.lead;
  let url: string, payload: Record<string, unknown>;
  if (provider === "formspree" && formspreeId) {
    url = `https://formspree.io/f/${formspreeId}`;
    payload = { ...body, _subject: subject };
  } else if (provider === "web3forms" && web3formsKey) {
    url = "https://api.web3forms.com/submit";
    payload = { ...body, access_key: web3formsKey, subject, from_name: "CALLSI website" };
  } else if (provider === "none") {
    return { ok: false, error: "none" };
  } else {
    url = endpoint;
    payload = { ...body, subject };
  }
  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : undefined;
    const t = setTimeout(() => ctrl?.abort(), 15000);
    const res = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload), signal: ctrl?.signal,
    });
    clearTimeout(t);
    if (res.ok) return { ok: true };
    return { ok: false, error: "http", status: res.status };
  } catch {
    return { ok: false, error: "network" };
  }
}

/** Copy text; falls back to a hidden textarea (WeChat / older browsers block the Clipboard API). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}
