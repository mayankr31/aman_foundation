"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import HubKpiStrip from "@/components/dashboard/HubKpiStrip";

const TONES = {
  emerald: {
    glow: "bg-emerald-500/5",
    icon: "bg-emerald-100 text-emerald-700 group-hover:bg-emerald-200/70",
    title: "group-hover:text-emerald-600",
    action: "text-emerald-600",
  },
  amber: {
    glow: "bg-amber-500/5",
    icon: "bg-amber-100 text-amber-700 group-hover:bg-amber-200/70",
    title: "group-hover:text-amber-600",
    action: "text-amber-600",
  },
  primary: {
    glow: "bg-primary/5",
    icon: "bg-primary/10 text-primary group-hover:bg-primary/20",
    title: "group-hover:text-primary",
    action: "text-primary",
  },
  indigo: {
    glow: "bg-indigo-500/5",
    icon: "bg-indigo-100 text-indigo-700 group-hover:bg-indigo-200/70",
    title: "group-hover:text-indigo-600",
    action: "text-indigo-600",
  },
};

function HubCard({ href, icon, title, description, actionLabel, tone = "primary" }) {
  const colors = TONES[tone] || TONES.primary;

  return (
    <Link
      href={href}
      className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
    >
      <div className={`absolute right-0 top-0 w-32 h-32 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110 ${colors.glow}`} />
      <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 z-10 transition-colors ${colors.icon}`}>
        <span className="material-symbols-outlined text-3xl">{icon}</span>
      </div>
      <h3 className={`text-lg font-semibold text-on-surface mb-2 z-10 transition-colors ${colors.title}`}>
        {title}
      </h3>
      <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
        {description}
      </p>
      <div className={`flex items-center gap-2 font-medium text-sm mt-auto z-10 font-sans ${colors.action}`}>
        <span>{actionLabel}</span>
        <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
          arrow_forward
        </span>
      </div>
    </Link>
  );
}

export default function LivelihoodHub() {
  return (
    <div className={pageContainerClass({ className: "flex-1" })}>
      <Link
        href="/"
        className="mb-3 flex w-fit items-center gap-2 text-slate-500 transition-colors hover:text-teal-600 group"
      >
        <span className="material-symbols-outlined text-sm tracking-normal transition-transform group-hover:-translate-x-1">
          arrow_back
        </span>
        <span className="font-sans text-[11px] font-bold uppercase tracking-widest">
          Back to Dashboard
        </span>
      </Link>

      <div className="mb-5 max-w-4xl sm:mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-fixed/20 px-3 py-1 font-sans text-xs font-semibold uppercase tracking-wider text-on-primary-fixed">
          <span className="material-symbols-outlined text-[16px]">agriculture</span>
          Livelihood Hub
        </div>
        <h1 className="page-title mb-2 text-on-surface">
          Livelihood Management
        </h1>
        <p className="page-description max-w-2xl text-sm sm:text-base">
          Oversee and optimize community economic development programs across Farm (cultivation-based)
          and Non-Farm (livestock &amp; allied) categories, with a central registry for all program
          participants.
        </p>
      </div>

      {/* Livelihood KPIs (configurable from Dashboard Config) */}
      <HubKpiStrip group="livelihood" />

      <div className="grid max-w-7xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        <HubCard
          href="/livelihood/farm"
          icon="agriculture"
          title="Farm Programs"
          description="Cultivation-based initiatives: sugarcane, maize, rice, and other crops. Track land allocation, crop stages, yields, and revenue per participant."
          actionLabel="Manage Farm Programs"
          tone="emerald"
        />

        <HubCard
          href="/livelihood/non-farm"
          icon="pets"
          title="Non-Farm Programs"
          description="Livestock and allied activities: goat rearing, fish farming, poultry, and more. Track asset distribution, ROI, health events, and growth metrics."
          actionLabel="Manage Non-Farm Programs"
          tone="amber"
        />

        <HubCard
          href="/livelihood/integrated"
          icon="account_tree"
          title="Integrated Programs"
          description="Programs that combine Farm and Non-Farm activities — for example sugarcane cultivation with goat rearing — and enrol a household in several components at once."
          actionLabel="Manage Integrated Programs"
          tone="indigo"
        />

        <HubCard
          href="/participants"
          icon="diversity_3"
          title="Participant Master"
          description="Central database for all program participants. View complete profiles, program history, resilience scoring, and cross-module engagement data."
          actionLabel="Open Registry"
          tone="primary"
        />
      </div>
    </div>
  );
}
