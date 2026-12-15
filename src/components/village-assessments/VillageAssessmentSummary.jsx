"use client";

import { useToast } from "@/context/ToastContext";
import {
  buildRecommendations,
  buildSummaryGroups,
  downloadAssessmentCsv,
  formatDisplayDate,
} from "@/lib/villageAssessmentPresentation";

export default function VillageAssessmentSummary({
  data,
  canSave = false,
  canEdit = true,
  saving = false,
  onSave,
  onEdit,
  onBack,
}) {
  const toast = useToast();
  const groups = buildSummaryGroups(data);
  const recommendations = buildRecommendations(data);

  const handleExport = () => {
    downloadAssessmentCsv(data);
    toast.success("CSV report downloaded.");
  };

  return (
    <div className="space-y-4">
      <div className="village-assessment-print space-y-4 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 border-b border-outline-variant/20 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
              Aman Foundation • Village Assessment
            </p>
            <h2 className="mt-1 font-headline text-xl font-bold text-on-surface break-words">
              {data.villageName || "Not Specified"}
            </h2>
            <p className="text-sm text-on-surface-variant break-words">
              {data.locationDetails || "Not Specified"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-fit rounded-full border border-outline-variant px-3 py-1 text-xs font-semibold text-on-surface">
              Visit Date: {formatDisplayDate(data.visitDate)}
            </span>
            <span className="w-fit rounded-full border border-outline-variant px-3 py-1 text-xs font-semibold text-on-surface">
              Surveyor: {data.surveyorName || "—"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-3 sm:p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <span className="material-symbols-outlined text-[18px]">verified</span>
            Intervention Recommendations (Aman Foundation)
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-on-surface sm:text-sm">
            {recommendations.map((recommendation) => (
              <li key={recommendation}>{recommendation}</li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-2 font-headline text-lg font-bold text-on-surface">Observations</h3>
          <div className="overflow-hidden rounded-xl border border-outline-variant/40">
            {groups.map((group) => (
              <div key={group.title}>
                <div className="border-y border-outline-variant/30 bg-surface-container px-3 py-2 text-xs font-bold uppercase tracking-wider text-on-surface first:border-t-0">
                  {group.title}
                </div>
                <dl className="divide-y divide-outline-variant/20">
                  {group.rows.map(([label, value]) => (
                    <div
                      key={label}
                      className="grid grid-cols-1 gap-1 px-3 py-2.5 text-xs sm:grid-cols-12 sm:gap-3 sm:text-sm"
                    >
                      <dt className="font-medium text-on-surface-variant sm:col-span-5">{label}</dt>
                      <dd className="break-words font-semibold text-on-surface sm:col-span-7 sm:font-normal">
                        {value || "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="no-print flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            Back to list
          </button>
          {canEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">edit</span>
              Edit Responses
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            Print / PDF
          </button>
        </div>

        {canSave ? (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-on-primary shadow-sm hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">
              {saving ? "hourglass_top" : "save"}
            </span>
            {saving ? "Saving..." : "Save Assessment Record"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
