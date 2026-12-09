"use client";
import { useEffect, useState, type ReactNode } from "react";
import { getLead, setLead, clearLead } from "@/lib/storage";
import { LeadForm } from "./LeadForm";

/** Downloads open after one short form; the browser remembers it for 30 days. */
export function DownloadGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(!!getLead()); setReady(true); }, []);
  if (!ready) return <div className="mx-auto h-[420px] max-w-[560px] animate-pulse rounded-[var(--radius-tile)] bg-surface" />;
  if (open) {
    return (
      <div>
        {children}
        <p className="mt-14 text-center">
          <button type="button" className="text-[13px] text-subtle transition-colors hover:text-ink"
            onClick={() => { clearLead(); setOpen(false); }}>
            Not you? Forget my details on this device
          </button>
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[560px] rounded-[var(--radius-tile)] bg-surface p-7 sm:p-11">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.07]" aria-hidden="true">
        <svg width="22" height="24" viewBox="0 0 22 24" fill="none">
          <rect x="2" y="10" width="18" height="12.5" rx="3" stroke="currentColor" strokeWidth="1.6" />
          <path d="M6.5 10V7a4.5 4.5 0 019 0v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      <h2 className="t-title mt-5 text-center">Unlock all downloads.</h2>
      <p className="t-body mt-3 text-center">One short form. This device remembers it for 30 days.</p>
      <div className="mt-8">
        <LeadForm kind="download" fields={["company", "country"]} submitLabel="Unlock downloads" columns={1}
          onDone={(l) => { setLead({ name: l.name, email: l.email, company: l.company ?? "", country: l.country ?? "" }); setOpen(true); }} />
      </div>
    </div>
  );
}
