"use client";
// Small localStorage stores. WeChat's in-app browser and private modes can throw on storage access, so every
// read/write is guarded and the site keeps working (in memory) without it.
import { useSyncExternalStore } from "react";

const mem: Record<string, string> = {};
function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return mem[key] ?? null; }
}
function write(key: string, val: string | null) {
  try {
    if (val === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, val);
  } catch {
    if (val === null) delete mem[key]; else mem[key] = val;
  }
}

// ------------------------------------------------------------------------------------------ spec list
export type SpecItem = { seriesId: string; variantId: string; power?: string; qty: number; note?: string };
const LIST_KEY = "callsi.specList.v1";
const listeners = new Set<() => void>();
let snapshot: SpecItem[] | null = null;
const EMPTY: SpecItem[] = [];

function load(): SpecItem[] {
  if (snapshot) return snapshot;
  try { snapshot = JSON.parse(read(LIST_KEY) || "[]"); } catch { snapshot = []; }
  if (!Array.isArray(snapshot)) snapshot = [];
  return snapshot;
}
function save(items: SpecItem[]) {
  snapshot = items;
  write(LIST_KEY, JSON.stringify(items));
  listeners.forEach((l) => l());
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === LIST_KEY) { snapshot = null; listeners.forEach((l) => l()); } });
}

export const specList = {
  add(item: SpecItem) {
    const items = [...load()];
    const i = items.findIndex((x) => x.seriesId === item.seriesId && x.variantId === item.variantId && x.power === item.power);
    if (i >= 0) items[i] = { ...items[i], qty: items[i].qty + item.qty }; else items.push(item);
    save(items);
  },
  update(index: number, patch: Partial<SpecItem>) {
    const items = [...load()];
    if (items[index]) { items[index] = { ...items[index], ...patch }; save(items); }
  },
  remove(index: number) { save(load().filter((_, i) => i !== index)); },
  clear() { save([]); },
};

export function useSpecList(): SpecItem[] {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    load,
    () => EMPTY,
  );
}

// ------------------------------------------------------------------------------- download lead gate
const LEAD_KEY = "callsi.lead.v1";
const LEAD_DAYS = 30;
export type LeadProfile = { name: string; email: string; company: string; country: string; at: number };

export function getLead(): LeadProfile | null {
  try {
    const v = JSON.parse(read(LEAD_KEY) || "null") as LeadProfile | null;
    if (v && Date.now() - v.at < LEAD_DAYS * 86400_000) return v;
  } catch { /* ignore */ }
  return null;
}
export function setLead(p: Omit<LeadProfile, "at">) { write(LEAD_KEY, JSON.stringify({ ...p, at: Date.now() })); }
export function clearLead() { write(LEAD_KEY, null); }
