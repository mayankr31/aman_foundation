"use client";

import Link from "next/link";

const TONES = {
  emerald: {
    icon: "bg-emerald-100 text-emerald-700",
    hover: "hover:border-emerald-300 hover:bg-emerald-50/60",
    arrow: "text-emerald-600",
  },
  amber: {
    icon: "bg-amber-100 text-amber-700",
    hover: "hover:border-amber-300 hover:bg-amber-50/60",
    arrow: "text-amber-600",
  },
  sky: {
    icon: "bg-sky-100 text-sky-700",
    hover: "hover:border-sky-300 hover:bg-sky-50/60",
    arrow: "text-sky-600",
  },
  violet: {
    icon: "bg-violet-100 text-violet-700",
    hover: "hover:border-violet-300 hover:bg-violet-50/60",
    arrow: "text-violet-600",
  },
  rose: {
    icon: "bg-rose-100 text-rose-700",
    hover: "hover:border-rose-300 hover:bg-rose-50/60",
    arrow: "text-rose-600",
  },
};

export default function SectionCard({ section }) {
  const tone = TONES[section.tone] || TONES.emerald;

  return (
    <div className="flex h-full flex-col gap-3 rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-[0_8px_24px_rgba(25,28,29,0.04)] sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone.icon}`}>
          <span className="material-symbols-outlined text-[18px]">{section.icon}</span>
        </span>
        <h3 className="text-base font-bold text-on-surface">{section.title}</h3>
      </div>

      <div className="flex flex-col gap-1.5">
        {section.links.map((link) => (
          <Link
            key={link.key || `${link.href}-${link.label}`}
            href={link.href}
            className={`group flex items-center justify-between gap-3 rounded-lg border border-outline-variant/20 px-3 py-2.5 transition-all ${tone.hover}`}
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-on-surface">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                {link.icon}
              </span>
              {link.label}
            </span>
            <span
              className={`material-symbols-outlined text-[18px] opacity-0 group-hover:opacity-100 transition-opacity ${tone.arrow}`}
            >
              arrow_forward
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
