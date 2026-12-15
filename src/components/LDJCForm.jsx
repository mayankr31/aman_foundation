"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { Fragment, useState, useEffect, useCallback } from "react";
import {
  LDJC_QUESTIONS,
  LDJC_SECTIONS,
  LDJC_TITLE_CATEGORIES,
  LDJC_LEVELS,
  LDJC_RATING_OPTIONS,
  LDJC_PHASE,
  LDJC_PHASE_LABELS,
  LDJC_STATUS,
  LDJC_STATUS_LABELS,
  getDefaultLdjcResponses,
  getLdjcQuestionPhase,
} from "@/data/ldjcConstants";
import { useToast } from "@/context/ToastContext";
import { formatDate } from "@/lib/date";

const STATUS_CLASSES = {
  [LDJC_STATUS.DRAFT]:
    "bg-surface-container text-on-surface-variant",
  [LDJC_STATUS.SUBMITTED]:
    "bg-secondary-container text-on-secondary-container",
  [LDJC_STATUS.REVIEWED]:
    "bg-amber-100 text-amber-800",
  [LDJC_STATUS.PARTIALLY_LOCKED]:
    "bg-amber-100 text-amber-900",
  [LDJC_STATUS.LOCKED]:
    "bg-primary-fixed text-on-primary-fixed",
};

export default function LDJCForm({
  fellowId,
  ldjcData,
  isManager = false,
  locked = false,
  canFinalize = false,
  canContribute = true,
  token,
  onClose,
  onSave,
}) {
  const toast = useToast();
  const isNew = !ldjcData;
  const [responses, setResponses] = useState(() => {
    if (ldjcData?.responses && typeof ldjcData.responses === "object") {
      const defaults = getDefaultLdjcResponses();
      return { ...defaults, ...ldjcData.responses };
    }
    return getDefaultLdjcResponses();
  });
  const [portfolioLink, setPortfolioLink] = useState(
    ldjcData?.portfolioLink || ""
  );
  const [status, setStatus] = useState(
    ldjcData?.status || LDJC_STATUS.DRAFT
  );
  const [saving, setSaving] = useState(false);
  const [confirmPhase, setConfirmPhase] = useState(null);

  const midYearLocked =
    locked ||
    status === LDJC_STATUS.LOCKED ||
    Boolean(ldjcData?.midYearLockedAt);
  const endYearLocked =
    locked ||
    status === LDJC_STATUS.LOCKED ||
    Boolean(ldjcData?.endYearLockedAt);
  const fullyLocked = midYearLocked && endYearLocked;

  const isPhaseLocked = useCallback(
    (phase) =>
      phase === LDJC_PHASE.MID_YEAR ? midYearLocked : endYearLocked,
    [midYearLocked, endYearLocked]
  );

  const isPhaseReviewed = useCallback(
    (phase) => {
      const explicit =
        phase === LDJC_PHASE.MID_YEAR
          ? ldjcData?.midYearReviewedAt
          : ldjcData?.endYearReviewedAt;
      if (explicit) return true;
      const hasPhaseReview = Boolean(
        ldjcData?.midYearReviewedAt || ldjcData?.endYearReviewedAt
      );
      return (
        !hasPhaseReview &&
        (Boolean(ldjcData?.reviewedAt) ||
          ldjcData?.status === LDJC_STATUS.REVIEWED)
      );
    },
    [ldjcData]
  );

  // For title+level sections, we keep track of selected title-level pairs
  const getSectionValue = useCallback(
    (questionId, sectionKey) => {
      if (!responses[questionId]) return "";
      return responses[questionId][sectionKey] || "";
    },
    [responses]
  );

  const getTitlesValue = useCallback(
    (questionId, sectionKey) => {
      if (!responses[questionId]) return [];
      const val = responses[questionId][sectionKey];
      return Array.isArray(val) ? val : [];
    },
    [responses]
  );

  const updateSection = (questionId, sectionKey, value) => {
    setResponses((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        [sectionKey]: value,
      },
    }));
  };

  const toggleTitle = (questionId, sectionKey, title) => {
    const current = getTitlesValue(questionId, sectionKey);
    const exists = current.find((item) => item.title === title);
    if (exists) {
      updateSection(
        questionId,
        sectionKey,
        current.filter((item) => item.title !== title)
      );
    } else {
      updateSection(questionId, sectionKey, [
        ...current,
        { title, level: LDJC_LEVELS[0] },
      ]);
    }
  };

  const updateTitleLevel = (questionId, sectionKey, title, level) => {
    const current = getTitlesValue(questionId, sectionKey);
    updateSection(
      questionId,
      sectionKey,
      current.map((item) =>
        item.title === title ? { ...item, level } : item
      )
    );
  };

  const handleSave = async (newStatus) => {
    setSaving(true);
    try {
      const url = isNew
        ? `/api/fellows/${fellowId}/ldjc`
        : `/api/fellows/${fellowId}/ldjc/${ldjcData.id}`;

      const method = isNew ? "POST" : "PATCH";

      const body = {
        responses,
        status: newStatus,
        portfolioLink,
      };

      if (isNew) {
        body.date = new Date().toISOString();
      }

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const json = await res.json();
      if (json.success) {
        setStatus(newStatus);
        toast.success(
          newStatus === LDJC_STATUS.DRAFT
            ? "Draft saved. You can continue the conversation later."
            : "LDJC submitted successfully!"
        );
        if (onSave) onSave(json.data);
      } else {
        toast.error(json.error || "Failed to save");
      }
    } catch (err) {
      console.error("Save LDJC error:", err);
      toast.error("An error occurred while saving");
    }
    setSaving(false);
  };

  const handlePhaseReview = async (phase) => {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/fellows/${fellowId}/ldjc/${ldjcData.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "review",
            phase,
            responses,
            portfolioLink,
          }),
        }
      );

      const json = await res.json();
      if (json.success) {
        setStatus(
          midYearLocked || endYearLocked
            ? LDJC_STATUS.PARTIALLY_LOCKED
            : LDJC_STATUS.REVIEWED
        );
        toast.success(
          `${LDJC_PHASE_LABELS[phase]} review saved. The fellow can continue the conversation.`
        );
        if (onSave) onSave(json.data);
      } else {
        toast.error(json.error || "Failed to submit review");
      }
    } catch (err) {
      console.error("Phase review error:", err);
      toast.error("An error occurred");
    }
    setSaving(false);
  };

  const handleFinalSubmit = async (phase) => {
    setConfirmPhase(null);
    setSaving(true);
    try {
      const res = await fetch(
        `/api/fellows/${fellowId}/ldjc/${ldjcData.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "finalSubmit",
            phase,
            responses,
            portfolioLink,
          }),
        }
      );

      const json = await res.json();
      if (json.success) {
        setStatus(
          phase === LDJC_PHASE.MID_YEAR
            ? LDJC_STATUS.PARTIALLY_LOCKED
            : LDJC_STATUS.LOCKED
        );
        toast.success(
          phase === LDJC_PHASE.MID_YEAR
            ? "Mid-Year LDJC section finalized and locked."
            : "End-of-Year LDJC section finalized. The record is now fully locked."
        );
        if (onSave) onSave(json.data);
        if (phase === LDJC_PHASE.END_YEAR) onClose();
      } else {
        toast.error(json.error || "Failed to finalize LDJC");
      }
    } catch (err) {
      console.error("Final submit LDJC error:", err);
      toast.error("An error occurred");
    }
    setSaving(false);
  };

  const isManagerField = (question) => question.isManagerOnly === true;
  const canEditAllFields = canFinalize;

  const phaseStatusLabel = (phase) => {
    if (isPhaseLocked(phase)) return "Locked";
    if (isPhaseReviewed(phase)) return "Reviewed";
    if (status === LDJC_STATUS.SUBMITTED) return "Submitted";
    return "Open";
  };

  const phaseStatusClass = (phase) => {
    if (isPhaseLocked(phase)) {
      return "bg-primary-fixed text-on-primary-fixed";
    }
    if (isPhaseReviewed(phase)) {
      return "bg-amber-100 text-amber-800";
    }
    if (status === LDJC_STATUS.SUBMITTED) {
      return "bg-secondary-container text-on-secondary-container";
    }
    return "bg-surface-container text-on-surface-variant";
  };

  const phaseDescription = (phase) =>
    phase === LDJC_PHASE.MID_YEAR
      ? "Q1–Q7 · Goals, reflections and manager review"
      : "Q8–Q13 · Goals, reflections and manager review";

  return (
    <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white dark:bg-slate-950 border-b border-outline-variant/20 px-4 py-4 sm:px-6 flex items-center justify-between shadow-sm">
        <div>
          <h2 className="font-headline font-bold text-xl text-on-surface">
            LDJC
          </h2>
          <p className="text-sm text-on-surface-variant mt-0.5">
            Leadership Development Journey Conversation
          </p>
          {ldjcData?.date && (
            <p className="text-sm text-on-surface-variant mt-0.5">
              {formatDate(ldjcData.date)}
            </p>
          )}
          <span
            className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
              STATUS_CLASSES[status] || STATUS_CLASSES[LDJC_STATUS.DRAFT]
            }`}
          >
            {LDJC_STATUS_LABELS[status] || status}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-2xl">close</span>
        </button>
      </div>

      {/* Form body */}
      <div className="max-w-4xl mx-auto px-3 py-6 sm:px-6 sm:py-8 space-y-6 sm:space-y-10 font-sans">
        {!canContribute && !fullyLocked && (
          <div className="flex items-start gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-low/50 px-4 py-3 text-sm text-on-surface">
            <span className="material-symbols-outlined text-on-surface-variant">
              visibility
            </span>
            <div>
              <p className="font-semibold">View only</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                You can view this LDJC record but do not have permission to edit
                it.
              </p>
            </div>
          </div>
        )}

        {fullyLocked && (
          <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary-fixed/20 px-4 py-3 text-sm text-on-surface">
            <span className="material-symbols-outlined text-primary">lock</span>
            <div>
              <p className="font-semibold">This LDJC record is fully locked.</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Both the Mid-Year and End-of-Year sections have been finalized.
                Records can no longer be edited.
              </p>
            </div>
          </div>
        )}

        {!fullyLocked && midYearLocked && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-on-surface">
            <span className="material-symbols-outlined text-amber-700">lock_clock</span>
            <div>
              <p className="font-semibold text-amber-900">
                The Mid-Year section is locked.
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                The End-of-Year section remains editable until it is finalized.
              </p>
            </div>
          </div>
        )}

        {!fullyLocked && !midYearLocked && endYearLocked && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-on-surface">
            <span className="material-symbols-outlined text-amber-700">lock_clock</span>
            <div>
              <p className="font-semibold text-amber-900">
                The End-of-Year section is locked.
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                The Mid-Year section remains editable until it is finalized.
              </p>
            </div>
          </div>
        )}

        {LDJC_QUESTIONS.map((question) => {
          const phase = getLdjcQuestionPhase(question.id);
          const phaseLocked = isPhaseLocked(phase);
          const isFirstOfPhase = question.id === "Q1" || question.id === "Q8";
          const isLastOfPhase = question.id === "Q7" || question.id === "Q13";
          const isReadOnly =
            !canContribute ||
            phaseLocked ||
            (isManager
              ? !canFinalize
              : !canEditAllFields && isManagerField(question));
          const phaseLabel = LDJC_PHASE_LABELS[phase];
          const endYearBlockedByMidYear =
            phase === LDJC_PHASE.END_YEAR && !midYearLocked;

          return (
            <Fragment key={question.id}>
              {isFirstOfPhase && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div>
                    <h3 className="font-headline font-bold text-lg text-on-surface">
                      {phaseLabel} Conversation
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {phaseDescription(phase)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${phaseStatusClass(
                      phase
                    )}`}
                  >
                    {phaseStatusLabel(phase)}
                  </span>
                </div>
              )}

              <div
                className={`bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border ${
                  isManagerField(question)
                    ? "border-primary/30 bg-primary-fixed/5"
                    : "border-outline-variant/10"
                }`}
              >
                <h3 className="font-headline font-bold text-base text-on-surface mb-6 flex flex-wrap items-center gap-2">
                  {question.label}
                  {isManagerField(question) && (
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-primary text-white font-sans">
                      Manager Review
                    </span>
                  )}
                </h3>
                <div className="space-y-5">
                  {question.sections.map((section) => (
                    <div key={section.key}>
                      <label className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wide mb-2">
                        {LDJC_SECTIONS[section.key]}
                      </label>
                      {section.type === "titles" ? (
                        <TitlesSelector
                          selected={getTitlesValue(question.id, section.key)}
                          onToggle={(title) =>
                            !isReadOnly &&
                            toggleTitle(question.id, section.key, title)
                          }
                          onLevelChange={(title, level) =>
                            !isReadOnly &&
                            updateTitleLevel(
                              question.id,
                              section.key,
                              title,
                              level
                            )
                          }
                          readOnly={isReadOnly}
                        />
                      ) : section.type === "rating" ? (
                        <select
                          value={getSectionValue(question.id, section.key)}
                          onChange={(e) =>
                            !isReadOnly &&
                            updateSection(
                              question.id,
                              section.key,
                              e.target.value
                            )
                          }
                          disabled={isReadOnly}
                          className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm ${
                            isReadOnly
                              ? "opacity-60 cursor-not-allowed"
                              : ""
                          }`}
                        >
                          <option value="">
                            Select rating...
                          </option>
                          {LDJC_RATING_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <textarea
                          value={getSectionValue(question.id, section.key)}
                          onChange={(e) =>
                            !isReadOnly &&
                            updateSection(
                              question.id,
                              section.key,
                              e.target.value
                            )
                          }
                          readOnly={isReadOnly}
                          placeholder="Use - for bullet points"
                          rows={3}
                          className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-sm text-on-surface resize-y ${
                            isReadOnly
                              ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900"
                              : ""
                          }`}
                        />
                      )}
                    </div>
                  ))}

                  {/* Y2 section (always shown) */}
                  <div key="y2Fellow">
                    <label className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wide mb-2 whitespace-pre-line">
                      {LDJC_SECTIONS.y2Fellow}
                    </label>
                    <textarea
                      value={getSectionValue(question.id, "y2Fellow")}
                      onChange={(e) =>
                        !isReadOnly &&
                        updateSection(question.id, "y2Fellow", e.target.value)
                      }
                      readOnly={isReadOnly}
                      placeholder="Use - for bullet points"
                      rows={4}
                      className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-sm text-on-surface resize-y ${
                        isReadOnly
                          ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900"
                          : ""
                      }`}
                    />
                  </div>
                </div>
              </div>

              {isLastOfPhase && phaseLocked && (
                <div className="flex items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-low/40 px-4 py-3 text-xs text-on-surface-variant">
                  <span className="material-symbols-outlined text-[16px]">
                    lock
                  </span>
                  This section is locked and read-only.
                </div>
              )}

              {isLastOfPhase &&
                !phaseLocked &&
                isManager &&
                canFinalize &&
                canContribute &&
                !isNew && (
                  <div className="flex flex-col gap-3 rounded-xl border border-outline-variant/20 bg-surface-container-low/40 p-3 sm:flex-row sm:items-center sm:justify-end">
                    <p className="text-[11px] text-on-surface-variant sm:mr-auto">
                      {endYearBlockedByMidYear
                        ? "Lock the Mid-Year section before finalizing End-of-Year."
                        : !isPhaseReviewed(phase)
                          ? `Save a ${phaseLabel} review before final submission.`
                          : "Final submission locks this section permanently."}
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => handlePhaseReview(phase)}
                        disabled={saving}
                        className="w-full rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-container disabled:opacity-50 sm:w-auto"
                      >
                        {saving ? "Saving..." : `Save ${phaseLabel} Review`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmPhase(phase)}
                        disabled={
                          saving ||
                          !isPhaseReviewed(phase) ||
                          endYearBlockedByMidYear
                        }
                        title={
                          endYearBlockedByMidYear
                            ? "Lock the Mid-Year section first"
                            : !isPhaseReviewed(phase)
                              ? "Save a review for this section first"
                              : "Finalize and lock this section"
                        }
                        className="w-full rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        Final Submit &amp; Lock {phaseLabel}
                      </button>
                    </div>
                  </div>
                )}
            </Fragment>
          );
        })}

        {/* Portfolio link */}
        <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
          <label className="block font-headline font-bold text-base text-on-surface mb-3">
            Please link your fellow portfolio in the space provided below
          </label>
          <textarea
            value={portfolioLink}
            onChange={(e) => setPortfolioLink(e.target.value)}
            readOnly={!canContribute || fullyLocked}
            placeholder="Add your portfolio link and any additional points... (use - for bullet points)"
            rows={4}
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-sm text-on-surface resize-y ${
              !canContribute || fullyLocked
                ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900"
                : ""
            }`}
          />
        </div>

        {/* Action buttons */}
        <div className="sticky bottom-0 z-20 -mx-3 -mb-6 flex flex-col-reverse gap-2 border-t border-outline-variant/20 bg-white/95 px-3 py-4 backdrop-blur sm:-mx-6 sm:-mb-8 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-3 sm:px-6 dark:bg-slate-950/95">
          {fullyLocked || isManager || !canContribute ? (
            <ModalActionButton
              onClick={onClose}
              className="w-full rounded-full border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer sm:w-auto"
            >
              Close
            </ModalActionButton>
          ) : (
            <>
              <ModalActionButton
                onClick={onClose}
                className="w-full rounded-full border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer sm:w-auto"
              >
                Close
              </ModalActionButton>
              <ModalActionButton
                onClick={() => handleSave(LDJC_STATUS.DRAFT)}
                disabled={saving}
                className="w-full rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {saving ? "Saving..." : "Save Draft"}
              </ModalActionButton>
              <ModalActionButton
                onClick={() => handleSave(LDJC_STATUS.SUBMITTED)}
                disabled={saving}
                className="w-full rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-container disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {saving ? "Saving..." : "Submit to Manager"}
              </ModalActionButton>
            </>
          )}
        </div>
      </div>

      {/* Phase final submit confirmation */}
      {confirmPhase && (
        <div className="fixed inset-0 z-[210] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Final submit and lock the{" "}
              {LDJC_PHASE_LABELS[confirmPhase]} section?
            </h3>
            <p className="text-sm text-on-surface-variant">
              {confirmPhase === LDJC_PHASE.MID_YEAR
                ? "Q1–Q7 will become read-only. The End-of-Year section will remain editable until it is finalized."
                : "Q8–Q13 and the entire LDJC record will become read-only and can no longer be edited by anyone."}
            </p>
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <ModalActionButton
                onClick={() => setConfirmPhase(null)}
                className="w-full rounded-full border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer sm:w-auto"
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                onClick={() => handleFinalSubmit(confirmPhase)}
                disabled={saving}
                className="w-full rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {saving
                  ? "Locking..."
                  : `Final Submit & Lock ${LDJC_PHASE_LABELS[confirmPhase]}`}
              </ModalActionButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TitlesSelector({ selected = [], onToggle, onLevelChange, readOnly }) {
  return (
    <div className="space-y-4">
      {Object.entries(LDJC_TITLE_CATEGORIES).map(([category, { label, count }]) => (
        <div key={category}>
          <p className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
            {label}
          </p>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: count }, (_, i) => {
              const title = `${category}${i + 1}`;
              const item = selected.find((s) => s.title === title);
              const isSelected = !!item;

              return (
                <div key={title} className="flex items-center gap-1">
                  <button
                    onClick={() => onToggle(title)}
                    disabled={readOnly}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary text-white border-primary"
                        : "bg-transparent text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary"
                    } ${readOnly ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    {title}
                  </button>
                  {isSelected && (
                    <select
                      value={item.level}
                      onChange={(e) => onLevelChange(title, e.target.value)}
                      disabled={readOnly}
                      className={`text-xs px-2 py-1.5 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface ${
                        readOnly ? "opacity-60 cursor-not-allowed" : ""
                      }`}
                    >
                      {LDJC_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
