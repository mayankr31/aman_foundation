"use client";

import { displayLevel } from "@/lib/assessmentLevels";

const PHASES = [
  { key: "BASELINE", short: "B", label: "Baseline" },
  { key: "MIDLINE", short: "M", label: "Midline" },
  { key: "ENDLINE", short: "E", label: "Endline" },
];

const PHASE_LABELS = {
  BASELINE: "Baseline",
  MIDLINE: "Midline",
  ENDLINE: "Endline",
};

export default function StudentLearningProgressCell({ summary, onView }) {
  const current = summary?.currentLevel;
  const currentSubjects = summary?.currentSubjects || [];

  return (
    <div className="flex flex-col gap-1.5 w-full max-w-[15rem]">
      <div className="flex flex-wrap items-center gap-1.5">
        {current?.level ? (
          <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
            {current.level}
          </span>
        ) : (
          <span className="text-[11px] text-on-surface-variant">
            {currentSubjects.length ? "RF not assessed" : "No learning level yet"}
          </span>
        )}
        {current?.phase && (
          <span className="text-[10px] text-on-surface-variant">
            {PHASE_LABELS[current.phase]}
          </span>
        )}
      </div>

      {currentSubjects.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {currentSubjects.map((subject) => (
            <span
              key={subject.id}
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-surface-container px-2 py-0.5 text-[10px] text-on-surface-variant"
              title={`${subject.name}: ${displayLevel(subject.option)}`}
            >
              <span className="break-words font-semibold text-on-surface">{subject.name}:</span>
              <span className="break-words">{displayLevel(subject.option)}</span>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 text-[11px] text-on-surface-variant">
        {PHASES.map((phase) => {
          const data = summary?.phases?.[phase.key];
          return (
            <span
              key={phase.key}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-1"
              title={`${phase.label}: ${
                data?.level ? `${data.level}, ` : ""
              }${
                data?.scorePercent !== null && data?.scorePercent !== undefined
                  ? `${data.scorePercent}%`
                  : "not assessed"
              }`}
            >
              <span className="font-bold">{phase.short}</span>
              <span>
                {data?.scorePercent !== null && data?.scorePercent !== undefined
                  ? `${data.scorePercent}%`
                  : "—"}
              </span>
            </span>
          );
        })}
      </div>

      {onView && summary && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onView(summary);
          }}
          className="w-max text-[10px] font-semibold text-primary hover:underline cursor-pointer"
        >
          View growth
        </button>
      )}
    </div>
  );
}
