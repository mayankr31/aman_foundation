"use client";

import { useState, useEffect, useCallback } from "react";
import {
  LDJC_QUESTIONS,
  LDJC_SECTIONS,
  LDJC_TITLE_CATEGORIES,
  LDJC_LEVELS,
  LDJC_RATING_OPTIONS,
  LDJC_STATUS,
  LDJC_STATUS_LABELS,
  getDefaultLdjcResponses,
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
  [LDJC_STATUS.LOCKED]:
    "bg-primary-fixed text-on-primary-fixed",
};

export default function LDJCForm({
  fellowId,
  ldjcData,
  isManager = false,
  locked = false,
  canFinalize = false,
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
  const [confirmFinal, setConfirmFinal] = useState(false);

  const isLocked = locked || status === LDJC_STATUS.LOCKED;
  const hasBeenReviewed =
    status === LDJC_STATUS.REVIEWED || Boolean(ldjcData?.reviewedAt);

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

  const handleManagerReview = async () => {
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
            responses,
          }),
        }
      );

      const json = await res.json();
      if (json.success) {
        setStatus(LDJC_STATUS.REVIEWED);
        toast.success("Review saved. The fellow can continue the conversation.");
        if (onSave) onSave(json.data);
      } else {
        toast.error(json.error || "Failed to submit review");
      }
    } catch (err) {
      console.error("Manager review error:", err);
      toast.error("An error occurred");
    }
    setSaving(false);
  };

  const handleFinalSubmit = async () => {
    setConfirmFinal(false);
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
            responses,
          }),
        }
      );

      const json = await res.json();
      if (json.success) {
        setStatus(LDJC_STATUS.LOCKED);
        toast.success("LDJC conversation finalized and locked.");
        if (onSave) onSave(json.data);
        onClose();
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
        {isLocked && (
          <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary-fixed/20 px-4 py-3 text-sm text-on-surface">
            <span className="material-symbols-outlined text-primary">lock</span>
            <div>
              <p className="font-semibold">This LDJC conversation is locked.</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                It was finalized and closed by the reporting manager. Records
                can no longer be edited.
              </p>
            </div>
          </div>
        )}

        {LDJC_QUESTIONS.map((question) => {
          const isReadOnly =
            isLocked ||
            (isManager
              ? !isManagerField(question)
              : isManagerField(question));

          return (
            <div
              key={question.id}
              className={`bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border ${
                isManagerField(question)
                  ? "border-primary/30 bg-primary-fixed/5"
                  : "border-outline-variant/10"
              }`}
            >
              <h3 className="font-headline font-bold text-base text-on-surface mb-6 flex items-center gap-2">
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
            readOnly={isLocked}
            placeholder="Add your portfolio link and any additional points... (use - for bullet points)"
            rows={4}
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-sm text-on-surface resize-y ${
              isLocked ? "opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900" : ""
            }`}
          />
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap justify-end gap-3 pb-8">
          {isLocked ? (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-sm font-semibold"
            >
              Close
            </button>
          ) : isManager ? (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-sm font-semibold"
              >
                Close
              </button>
              <button
                onClick={handleManagerReview}
                disabled={saving}
                className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Review"}
              </button>
              {canFinalize && (
                <button
                  onClick={() => setConfirmFinal(true)}
                  disabled={saving || !hasBeenReviewed}
                  title={
                    hasBeenReviewed
                      ? "Finalize and lock the conversation"
                      : "Save a review first; final submit is available on the second review"
                  }
                  className="px-4 py-2 rounded-full bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-colors cursor-pointer text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Final Submit &amp; Lock
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-sm font-semibold"
              >
                Close
              </button>
              <button
                onClick={() => handleSave(LDJC_STATUS.DRAFT)}
                disabled={saving}
                className="px-4 py-2 rounded-full border border-primary text-primary font-semibold hover:bg-primary/5 transition-colors cursor-pointer text-sm disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Draft"}
              </button>
              <button
                onClick={() => handleSave(LDJC_STATUS.SUBMITTED)}
                disabled={saving}
                className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm disabled:opacity-50"
              >
                {saving ? "Saving..." : "Submit to Manager"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Final submit confirmation */}
      {confirmFinal && (
        <div className="fixed inset-0 z-[210] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Final submit and lock this LDJC?
            </h3>
            <p className="text-sm text-on-surface-variant">
              This ends the conversation. The entire LDJC record will become
              read-only and can no longer be edited by anyone.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmFinal(false)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleFinalSubmit}
                disabled={saving}
                className="px-4 py-2 rounded-full bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-colors cursor-pointer text-sm disabled:opacity-50"
              >
                {saving ? "Locking..." : "Final Submit & Lock"}
              </button>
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
