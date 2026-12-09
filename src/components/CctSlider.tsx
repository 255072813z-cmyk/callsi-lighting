"use client";
import { useId, useState, type CSSProperties } from "react";

/** Approximate sRGB colour of a black-body source (Tanner Helland's fit), for display only. */
function kelvinToRgb(k: number): [number, number, number] {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (x: number) => Math.round(Math.min(255, Math.max(0, x)));
  return [c(r), c(g), c(b)];
}

const MIN = 1800, MAX = 24000;
// Slider position → kelvin on a log scale, so the warm end (where the eye is most sensitive) gets room.
const toK = (p: number) => Math.round(Math.exp(Math.log(MIN) + (Math.log(MAX) - Math.log(MIN)) * p) / 50) * 50;
const toP = (k: number) => (Math.log(k) - Math.log(MIN)) / (Math.log(MAX) - Math.log(MIN));
// The colour temperatures printed in the catalogue's CCT chart (JLS-PLC24V-400W page).
const PRINTED = [1800, 2200, 2700, 3000, 3500, 4000, 5700, 6500, 8000, 15000, 17000, 20000, 24000];
const PRESETS = [1800, 3000, 4000, 6500, 15000, 24000];
const toneOf = (k: number) => (k < 3300 ? "Warm white" : k <= 5300 ? "Neutral white" : k <= 8000 ? "Cool white" : "Blue-white");

export function CctSlider() {
  const id = useId();
  const [k, setK] = useState(3000);
  const [r, g, b] = kelvinToRgb(k);
  const c = `${r} ${g} ${b}`;
  const tone = toneOf(k);
  const track = Array.from({ length: 14 }, (_, i) => `rgb(${kelvinToRgb(toK(i / 13)).join(" ")})`).join(", ");

  return (
    <div className="flex h-full flex-col">
      <p className="eyebrow-sm">Colour temperature</p>
      <h3 className="t-title mt-2">Full-CCT. <span className="text-subtle">1800K to 24000K.</span></h3>

      {/* a wall, grazed by a linear light in the chosen colour */}
      <div className="relative mt-7 min-h-[260px] flex-1 overflow-hidden rounded-[20px] bg-[#060606] sm:min-h-[320px]">
        <div aria-hidden="true" className="absolute inset-0 transition-[background] duration-500 ease-[var(--ease-hig)]"
          style={{ background: `radial-gradient(75% 105% at 50% 100%, rgb(${c} / 0.92) 0%, rgb(${c} / 0.42) 30%, rgb(${c} / 0.1) 60%, transparent 82%)` }} />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-black/45 to-transparent" />
        <div aria-hidden="true" className="absolute bottom-[9%] left-1/2 h-[6px] w-[64%] -translate-x-1/2 rounded-full transition-[box-shadow,background] duration-500"
          style={{ background: `rgb(${Math.round((r + 255 * 2) / 3)} ${Math.round((g + 255 * 2) / 3)} ${Math.round((b + 255 * 2) / 3)})`,
            boxShadow: `0 0 18px 4px rgb(${c} / 0.95), 0 0 70px 18px rgb(${c} / 0.45)` }} />
        <div className="relative p-6 sm:p-8">
          <output htmlFor={id} aria-live="polite"
            className="num block text-[clamp(48px,6vw,80px)] font-semibold leading-none tracking-[-0.04em] text-white [text-shadow:0_2px_30px_rgb(0_0_0/0.35)]">
            {k}K
          </output>
          <p className="mt-2 text-[17px] font-semibold tracking-[-0.016em] text-white/80">{tone}</p>
        </div>
      </div>

      <label htmlFor={id} className="sr-only">Colour temperature in kelvin</label>
      <div className="relative mt-6">
        <input id={id} type="range" min={0} max={1000} step={1} value={Math.round(toP(k) * 1000)}
          onChange={(e) => setK(toK(Number(e.target.value) / 1000))} aria-valuetext={`${k} kelvin, ${tone}`}
          className="cct-range" style={{ "--track": `linear-gradient(90deg, ${track})` } as CSSProperties} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[15px] top-[34px] h-1.5">
          {PRINTED.map((v) => (
            <span key={v} className="absolute top-0 h-1.5 w-px bg-white/30" style={{ left: `${toP(v) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Catalogue colour temperatures">
        {PRESETS.map((v) => (
          <button key={v} type="button" className="chip num" aria-pressed={k === v} onClick={() => setK(v)}>{v}K</button>
        ))}
      </div>
      <p className="mt-5 text-[12px] leading-snug text-subtle">
        Tick marks show the colour temperatures listed in the catalogue. On-screen colour is an approximation.
      </p>
    </div>
  );
}
