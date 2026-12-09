"use client";

/** − n + stepper. Typing is allowed (digits only); the value never drops below 1. */
export function QtyStepper({ value, onChange, size = "md", label = "Quantity" }:
  { value: number; onChange: (n: number) => void; size?: "md" | "sm"; label?: string }) {
  const clamp = (n: number) => Math.min(99999, Math.max(1, n));
  const b = size === "md" ? "h-10 w-10 text-[22px]" : "h-8 w-8 text-[18px]";
  return (
    <div className={`inline-flex items-center rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--color-field)] ${size === "md" ? "p-1" : "p-0.5"}`}>
      <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= 1} onClick={() => onChange(clamp(value - 1))}
        className={`flex items-center justify-center rounded-full leading-none transition-colors hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent ${b}`}>−</button>
      <input aria-label={label} inputMode="numeric" pattern="[0-9]*" value={value}
        onChange={(e) => onChange(clamp(parseInt(e.target.value.replace(/\D/g, ""), 10) || 1))}
        className={`num bg-transparent text-center font-semibold outline-none ${size === "md" ? "w-16 text-[17px]" : "w-12 text-[15px]"}`} />
      <button type="button" aria-label={`Increase ${label.toLowerCase()}`} onClick={() => onChange(clamp(value + 1))}
        className={`flex items-center justify-center rounded-full leading-none transition-colors hover:bg-white/10 ${b}`}>+</button>
    </div>
  );
}
