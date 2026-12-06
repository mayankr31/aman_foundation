"use client";

import { useEffect, useMemo, useState } from "react";
import { sortSubjectOptions } from "@/data/assessmentOptions";
import { displayLevel, UNQUALIFIED_KEY } from "@/lib/assessmentLevels";

const PHASE_MODES = [
  { key: "CURRENT", label: "Current" },
  { key: "BASELINE", label: "Baseline" },
  { key: "MIDLINE", label: "Midline" },
  { key: "ENDLINE", label: "Endline" },
];

const PHASE_LABELS = {
  CURRENT: "Current",
  BASELINE: "Baseline",
  MIDLINE: "Midline",
  ENDLINE: "Endline",
};

function valueForSubject(student, subjectId, phaseMode) {
  const summary = student.assessmentSummary;
  if (!summary) return null;
  const subjects =
    phaseMode === "CURRENT"
      ? summary.currentSubjects || []
      : summary.phases?.[phaseMode]?.subjects || [];
  const match = subjects.find((subject) => subject.id === subjectId);
  return match?.option || null;
}

function rfKeyForStudent(student, phaseMode) {
  const summary = student.assessmentSummary;
  if (!summary) return null;
  return phaseMode === "CURRENT"
    ? summary.currentLevel?.levelKey || null
    : summary.phases?.[phaseMode]?.levelKey || null;
}

function buildSubjectCard(template, students, phaseMode) {
  const counts = {};
  let assessed = 0;
  for (const student of students) {
    const option = valueForSubject(student, template.id, phaseMode);
    if (!option) continue;
    assessed += 1;
    counts[option] = (counts[option] || 0) + 1;
  }

  const configured = sortSubjectOptions(Array.isArray(template.options) ? template.options : []);
  const extras = Object.keys(counts).filter((key) => !configured.includes(key));
  const levels = [...configured, ...sortSubjectOptions(extras)].map((key) => ({
    key,
    label: displayLevel(key),
  }));

  return {
    key: template.id,
    title: template.name,
    archived: Boolean(template.archived),
    assessed,
    counts,
    levels,
  };
}

function buildFluencyCard(categories, students, phaseMode) {
  const counts = {};
  let assessed = 0;
  for (const student of students) {
    const key = rfKeyForStudent(student, phaseMode);
    if (!key) continue;
    assessed += 1;
    counts[key] = (counts[key] || 0) + 1;
  }

  const sorted = [...(categories || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const levels = sorted.map((category) => ({ key: category.id, label: category.name }));
  if (counts[UNQUALIFIED_KEY]) {
    levels.push({ key: UNQUALIFIED_KEY, label: "Below Emergent" });
  }

  return {
    key: "READING_FLUENCY",
    title: "Reading Fluency",
    assessed,
    counts,
    levels,
  };
}

function LevelDistributionCard({ card }) {
  return (
    <div className="rounded-lg border border-outline-variant/20 bg-surface p-4 flex flex-col">
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h5 className="font-semibold text-sm text-on-surface break-words">{card.title}</h5>
        <span className="text-[10px] text-on-surface-variant whitespace-nowrap">
          {card.assessed} assessed
        </span>
      </div>
      {card.levels.length === 0 ? (
        <p className="text-[11px] text-on-surface-variant">No levels configured.</p>
      ) : card.assessed === 0 ? (
        <div className="space-y-1.5">
          {card.levels.slice(0, 3).map((level) => (
            <div key={level.key} className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
              <span className="truncate">{level.label}</span>
              <span className="font-semibold">0</span>
            </div>
          ))}
          <p className="text-[10px] text-on-surface-variant italic">Not assessed yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {card.levels.map((level) => {
            const count = card.counts[level.key] || 0;
            const percent = card.assessed ? Math.round((count / card.assessed) * 100) : 0;
            return (
              <div key={level.key} title={`${count} of ${card.assessed} students (${percent}%)`}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-on-surface-variant truncate">{level.label}</span>
                  <span className="font-semibold text-on-surface shrink-0">{count}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function summaryHasData(summary) {
  if (!summary) return false;
  if (summary.currentLevel || (summary.currentSubjects || []).length > 0) return true;
  return ["BASELINE", "MIDLINE", "ENDLINE"].some((phase) => {
    const data = summary.phases?.[phase];
    return Boolean(data && (data.levelKey || (data.subjects || []).length > 0));
  });
}

/**
 * Organisation-level learning level distribution for the visible student list.
 * Receives the already-filtered students (with assessmentSummary) so it always
 * matches the table filters above it.
 */
export default function OrgLearningLevelsPanel({
  students = [],
  session,
  sessions = [],
  onSessionChange,
  token,
}) {
  const [subjectTemplates, setSubjectTemplates] = useState([]);
  const [flnCategories, setFlnCategories] = useState([]);
  const [phaseMode, setPhaseMode] = useState("CURRENT");
  const [expanded, setExpanded] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [subsRes, flnRes] = await Promise.all([
          fetch("/api/assessment-templates/subjects?includeArchived=1", { headers }),
          fetch("/api/assessment-templates/fln-categories", { headers }),
        ]);
        const [subsJson, flnJson] = await Promise.all([subsRes.json(), flnRes.json()]);
        if (cancelled) return;
        if (subsJson.success) setSubjectTemplates(subsJson.data || []);
        if (flnJson.success) setFlnCategories(flnJson.data || []);
      } catch (err) {
        console.error("Failed to load learning level templates:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const cards = useMemo(() => {
    const subjectCards = subjectTemplates
      .map((template) => buildSubjectCard(template, students, phaseMode))
      .filter((card) => !card.archived || card.assessed > 0)
      .sort((a, b) => {
        const orderA = subjectTemplates.find((t) => t.id === a.key)?.order ?? 0;
        const orderB = subjectTemplates.find((t) => t.id === b.key)?.order ?? 0;
        return orderA - orderB;
      });
    const fluency = buildFluencyCard(flnCategories, students, phaseMode);
    return [...subjectCards, fluency];
  }, [subjectTemplates, flnCategories, students, phaseMode]);

  const totalAssessed = useMemo(
    () => students.filter((student) => summaryHasData(student.assessmentSummary)).length,
    [students]
  );

  async function handleExport() {
    if (!cards.length) return;
    setExporting(true);
    try {
      const rows = [];
      for (const card of cards) {
        if (!card.levels.length) continue;
        for (const level of card.levels) {
          rows.push({
            Subject: card.title,
            Level: level.label,
            Students: card.counts[level.key] || 0,
            "Assessed Students": card.assessed,
            Phase: PHASE_LABELS[phaseMode],
            Session: session || "",
          });
        }
      }
      if (!rows.length) return;
      const imported = await import("xlsx");
      const XLSX = imported.default || imported;
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Learning Levels");
      XLSX.writeFile(
        workbook,
        `learning_levels_${(session || "all").replace(/[^a-z0-9]+/gi, "_")}.xlsx`
      );
    } catch (err) {
      console.error("Failed to export learning levels:", err);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-[0_8px_24px_rgba(25,28,29,0.04)] border border-outline-variant/10 mb-8 font-sans">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline font-bold text-lg text-on-surface">Organisation Learning Levels</h3>
            <span className="text-[10px] font-bold uppercase tracking-wide text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              {totalAssessed} of {students.length} students assessed
            </span>
          </div>
          <p className="text-xs text-on-surface-variant mt-1 max-w-2xl">
            Subject-wise learning levels across the students currently shown (filters above apply).
            &quot;Current&quot; uses each student&apos;s latest assessment (Endline → Midline → Baseline).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || totalAssessed === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span className="hidden sm:inline">{exporting ? "Exporting..." : "Export"}</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container text-on-surface text-xs font-semibold hover:bg-surface-container-high transition-colors cursor-pointer"
            aria-expanded={expanded}
          >
            <span className="material-symbols-outlined text-[16px]">
              {expanded ? "expand_less" : "expand_more"}
            </span>
            {expanded ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      {expanded && (
        <>
          <div className="mt-4 grid grid-cols-1 sm:flex sm:flex-wrap sm:items-end gap-3">
            <div className="flex flex-col gap-1 min-w-0 sm:w-44">
              <label className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Academic Session
              </label>
              <select
                value={session || ""}
                onChange={(e) => onSessionChange?.(e.target.value)}
                className="w-full min-w-0 px-3 py-1.5 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary cursor-pointer"
              >
                {(sessions.length ? sessions : session ? [session] : []).map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <label className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Phase
              </label>
              <div className="flex w-full sm:w-auto rounded-lg border border-outline-variant overflow-hidden">
                {PHASE_MODES.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setPhaseMode(option.key)}
                    className={`flex-1 px-1.5 sm:px-2.5 py-1.5 text-[10px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      phaseMode === option.key
                        ? "bg-primary text-white"
                        : "bg-surface text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {totalAssessed === 0 ? (
            <div className="mt-5 rounded-lg border border-outline-variant/20 bg-surface-container-low/40 p-6 text-center text-sm text-on-surface-variant">
              No learning assessments recorded for the students currently shown in session{" "}
              <strong>{session || "—"}</strong>.
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {cards.map((card) => (
                <LevelDistributionCard key={card.key} card={card} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
