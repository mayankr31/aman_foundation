"use client";

const TONES = {
  emerald: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  sky: "bg-sky-100 text-sky-700",
  violet: "bg-violet-100 text-violet-700",
};

export default function KpiCard({ label, value, icon, tone = "emerald" }) {
  const iconClass = TONES[tone] || TONES.emerald;

  return (
    <div className="flex h-full flex-col gap-3 rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-[0_8px_24px_rgba(25,28,29,0.04)] sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase leading-tight tracking-[0.05em] text-on-surface-variant">
          {label}
        </span>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconClass}`}>
          <span className="material-symbols-outlined text-[18px]">{icon}</span>
        </span>
      </div>
      <span className="text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
        {value == null ? "—" : Number(value).toLocaleString("en-IN")}
      </span>
    </div>
  );
}
