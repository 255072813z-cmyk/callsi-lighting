"use client";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { submitLead, type Lead } from "@/lib/lead";

type Field = "company" | "country" | "phone" | "message";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function TextField({ id, name, label, type = "text", optional, autoComplete, inputMode, wide, invalid, textarea }: {
  id: string; name: string; label: string; type?: string; optional?: boolean; autoComplete?: string;
  inputMode?: "email" | "tel" | "text"; wide?: boolean; invalid?: boolean; textarea?: boolean;
}) {
  return (
    <div className={`field ${wide ? "sm:col-span-2" : ""}`} data-invalid={invalid ? "true" : undefined}>
      {textarea ? (
        <textarea id={id} name={name} rows={5} placeholder=" " />
      ) : (
        <input id={id} name={name} type={type} placeholder=" " autoComplete={autoComplete} inputMode={inputMode}
          aria-invalid={invalid || undefined} aria-required={!optional || undefined} />
      )}
      <label htmlFor={id}>{label}{optional ? " (optional)" : ""}</label>
    </div>
  );
}

/** Name + e-mail form with optional fields and a hidden honeypot. Floating labels (Apple ID style); no native
 *  validation bubbles (they render badly in some in-app browsers) — errors are shown inline instead. */
export function LeadForm({ kind, fields = ["company", "country", "message"], submitLabel = "Send", extra, onDone, done,
  columns = 2 }:
  { kind: Lead["kind"]; fields?: Field[]; submitLabel?: string; extra?: () => Partial<Lead>;
    onDone?: (lead: Lead) => void; done?: ReactNode; columns?: 1 | 2 }) {
  const uid = useId();
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [bad, setBad] = useState<{ name?: boolean; email?: boolean }>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const lead: Lead = {
      kind, name: get("name"), email: get("email"), company: get("company"), country: get("country"),
      phone: get("phone"), message: get("message"), website: get("website"), ...(extra?.() ?? {}),
    };
    const invalid = { name: !lead.name, email: !EMAIL.test(lead.email) };
    setBad(invalid);
    if (invalid.name || invalid.email) {
      setError(invalid.name && invalid.email ? "Please enter your name and a valid e-mail address."
        : invalid.name ? "Please enter your name." : "Please enter a valid e-mail address.");
      form.current?.querySelector<HTMLInputElement>(`[name="${invalid.name ? "name" : "email"}"]`)?.focus();
      return;
    }
    setState("sending"); setError(null);
    const r = await submitLead(lead);
    if (r.ok) { setState("sent"); onDone?.(lead); } else { setState("idle"); setError(r.error); }
  }

  if (state === "sent" && done) return <>{done}</>;
  if (state === "sent") {
    return (
      <div className="flex items-start gap-4 rounded-[18px] bg-surface-2 p-6" role="status">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ok/15 text-ok">
          <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div>
          <p className="text-[19px] font-semibold tracking-[-0.016em]">Thank you. Your message has been sent.</p>
          <p className="mt-1 text-muted">Our team will reply by e-mail.</p>
        </div>
      </div>
    );
  }
  const has = (f: Field) => fields.includes(f);
  const id = (n: string) => `${uid}-${n}`;
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className={`grid gap-3 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
      <TextField id={id("name")} name="name" label="Name" autoComplete="name" invalid={bad.name} />
      <TextField id={id("email")} name="email" label="E-mail" type="email" inputMode="email" autoComplete="email" invalid={bad.email} />
      {has("company") && <TextField id={id("company")} name="company" label="Company" optional autoComplete="organization" />}
      {has("country") && <TextField id={id("country")} name="country" label="Country or region" optional autoComplete="country-name" />}
      {has("phone") && <TextField id={id("phone")} name="phone" label="Phone or WhatsApp" type="tel" inputMode="tel" optional autoComplete="tel" wide />}
      {has("message") && <TextField id={id("message")} name="message" label="Message — project, quantities, questions" optional wide textarea />}
      {/* honeypot: invisible to people, tempting to bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {error && <p className={`text-[14px] text-[#ff6961] ${columns === 2 ? "sm:col-span-2" : ""}`} role="alert">{error}</p>}
      <div className={`mt-3 ${columns === 2 ? "sm:col-span-2" : ""}`}>
        <button type="submit" className={`btn-primary btn-lg ${columns === 1 ? "btn-block" : ""}`} disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
