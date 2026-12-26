"use client";

import {
  activityStatusLabel,
  formatActivityTimeline,
  normalizeActivityStatus,
} from "@/lib/solutionPlanStatus";

export default function SolutionPlanReadOnlyView({ planData }) {
  if (!planData) return <div>No plan data available.</div>;

  return (
    <div className="font-sans space-y-8">
      <div className="bg-primary/10 p-4 sm:p-6 rounded-xl border border-primary/20 text-center">
        <h3 className="text-xl sm:text-2xl font-bold text-primary mb-2">Customized Action Plan</h3>
        <p className="text-on-surface-variant max-w-2xl mx-auto">
          This is a roadmap of actionable priorities tailored for this household to build resilience and improve their capacity over time.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <span className="text-3xl font-bold text-on-surface">{planData.numAreasPrioritized || 0}</span>
          <span className="text-sm font-semibold uppercase tracking-wider text-on-surface-variant">Focus Areas Targeted</span>
        </div>
      </div>

      <div className="space-y-6">
        {planData.priorities && planData.priorities.map((p, i) => (
          <div key={i} className="bg-surface-container-lowest p-0 rounded-xl border border-surface-container-highest overflow-hidden shadow-sm">
            {/* Priority Header */}
            <div className="bg-surface-container-low px-4 sm:px-6 py-3 sm:py-4 border-b border-surface-container-highest flex items-center gap-3">
              <div className="w-8 h-8 shrink-0 rounded-full bg-primary flex items-center justify-center text-on-primary font-bold shadow-sm">
                {i + 1}
              </div>
              <h4 className="min-w-0 text-base sm:text-lg font-bold text-on-surface break-words">{p.name}</h4>
            </div>

            {/* Activities List */}
            <div className="p-4 sm:p-6 space-y-4">
              <h5 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2">Planned Interventions</h5>
              {p.activities && p.activities.length > 0 ? (
                <ul className="space-y-3">
                  {p.activities.map((act, j) => {
                    const status = normalizeActivityStatus(act);
                    return (
                      <li key={j} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 p-3 sm:p-4 rounded-lg bg-surface-container-low/50 border border-surface-container-highest hover:bg-surface-container-low transition-colors">
                        <div className="flex min-w-0 items-start gap-2.5 sm:gap-3 flex-grow">
                          <span className="material-symbols-outlined text-primary mt-0.5 shrink-0">check_circle</span>
                          <p className="min-w-0 text-sm font-semibold text-on-surface break-words">{act.activity}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] sm:text-xs font-medium text-slate-500 sm:flex sm:items-center sm:gap-4 sm:w-[24rem] sm:flex-shrink-0">
                          <div className="flex min-w-0 flex-col">
                            <span className="uppercase tracking-wider text-[9px] mb-1">Timeline</span>
                            <span className="break-words" title={formatActivityTimeline(act)}>{formatActivityTimeline(act)}</span>
                          </div>
                          <div className="flex min-w-0 flex-col">
                            <span className="uppercase tracking-wider text-[9px] mb-1">Completion Status</span>
                            <span
                              className={`font-semibold break-words ${
                                status === "COMPLETED" ? "text-emerald-600" : "text-amber-600"
                              }`}
                              title={activityStatusLabel(status)}
                            >
                              {activityStatusLabel(status)}
                            </span>
                          </div>
                          <div className="flex min-w-0 flex-col">
                            <span className="uppercase tracking-wider text-[9px] mb-1">Support Needed?</span>
                            <span className="break-words" title={act.supportNeeded}>{act.supportNeeded || "N/A"}</span>
                          </div>
                          <div className="flex min-w-0 flex-col">
                            <span className="uppercase tracking-wider text-[9px] mb-1">By Whom?</span>
                            <span className="break-words" title={act.byWhom}>{act.byWhom || "N/A"}</span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-on-surface-variant italic">No specific activities planned for this area.</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
