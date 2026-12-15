"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import VillageAssessmentForm from "@/components/village-assessments/VillageAssessmentForm";
import VillageAssessmentSummary from "@/components/village-assessments/VillageAssessmentSummary";
import { formatDisplayDate } from "@/lib/villageAssessmentPresentation";
import { pageContainerClass } from "@/components/ui/PageContainer";

function AssessmentCard({ assessment, canWrite, onView, onEdit, onDelete }) {
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-headline text-base font-bold text-on-surface">
            {assessment.villageName}
          </h3>
          <p className="mt-0.5 text-xs text-on-surface-variant break-words">
            {assessment.locationDetails}
          </p>
        </div>
        <span className="material-symbols-outlined shrink-0 text-primary">location_on</span>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <div>
          <dt className="font-bold uppercase tracking-wider text-on-surface-variant text-[10px]">Visit date</dt>
          <dd className="mt-0.5 font-semibold text-on-surface">{formatDisplayDate(assessment.visitDate)}</dd>
        </div>
        <div>
          <dt className="font-bold uppercase tracking-wider text-on-surface-variant text-[10px]">Surveyor</dt>
          <dd className="mt-0.5 truncate font-semibold text-on-surface">{assessment.surveyorName || "—"}</dd>
        </div>
        <div>
          <dt className="font-bold uppercase tracking-wider text-on-surface-variant text-[10px]">Village head</dt>
          <dd className="mt-0.5 truncate font-semibold text-on-surface">{assessment.villageHeadName || "—"}</dd>
        </div>
        <div>
          <dt className="font-bold uppercase tracking-wider text-on-surface-variant text-[10px]">Population</dt>
          <dd className="mt-0.5 font-semibold text-on-surface">
            {assessment.population || "—"} / {assessment.households || "—"} HH
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-outline-variant/20 pt-3">
        <button
          type="button"
          onClick={() => onView(assessment)}
          className="inline-flex items-center gap-1 rounded-full border border-primary/30 px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/5 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[15px]">visibility</span>
          View
        </button>
        {canWrite ? (
          <>
            <button
              type="button"
              onClick={() => onEdit(assessment)}
              className="inline-flex items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 text-[11px] font-bold text-on-surface hover:bg-surface-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">edit</span>
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(assessment)}
              className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/30"
              aria-label={`Delete assessment for ${assessment.villageName}`}
            >
              <span className="material-symbols-outlined text-[15px]">delete</span>
              Delete
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}

export default function VillageAssessmentManager() {
  const { token, can, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const permissionsReady = Boolean(user?.permissions);
  const canWrite = permissionsReady && can("participants", "WRITE");

  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  const [view, setView] = useState("list");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [summaryCanSave, setSummaryCanSave] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const authHeaders = useCallback(
    (json = false) => ({
      ...(json ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const loadAssessments = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch("/api/village-assessments", {
        headers: authHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAssessments(Array.isArray(json.data) ? json.data : []);
        setLoadError("");
      } else {
        setLoadError(json.error || "Could not load village assessments.");
      }
    } catch (err) {
      console.error("Failed to load village assessments:", err);
      setLoadError("Could not load village assessments.");
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders]);

  useEffect(() => {
    // Initial list load; state updates happen from the request callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAssessments();
  }, [loadAssessments]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return assessments;
    return assessments.filter((item) =>
      [item.villageName, item.locationDetails, item.surveyorName, item.villageHeadName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [assessments, search]);

  const goToList = useCallback(() => {
    setView("list");
    setEditing(null);
    setDraft(null);
    setSummaryCanSave(false);
  }, []);

  const openNew = () => {
    setEditing(null);
    setDraft(null);
    setSummaryCanSave(false);
    setFormMode("create");
    setFormKey((key) => key + 1);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEdit = (assessment) => {
    setEditing(assessment);
    setDraft(null);
    setSummaryCanSave(false);
    setFormMode("edit");
    setFormKey((key) => key + 1);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openView = (assessment) => {
    setEditing(assessment);
    setDraft(assessment);
    setSummaryCanSave(false);
    setView("summary");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const previewDraft = (values) => {
    setDraft(values);
    setSummaryCanSave(true);
    setView("summary");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editFromSummary = () => {
    if (!summaryCanSave) {
      openEdit(editing);
      return;
    }
    setFormMode(editing?.id ? "edit" : "create");
    setFormKey((key) => key + 1);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveAssessment = async () => {
    if (!draft || saving) return;
    const isUpdate = Boolean(editing?.id);
    setSaving(true);
    try {
      const res = await fetch(
        isUpdate ? `/api/village-assessments/${editing.id}` : "/api/village-assessments",
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: authHeaders(true),
          body: JSON.stringify(draft),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to save village assessment.");
        return;
      }
      toast.success(
        isUpdate
          ? `Village assessment for ${json.data.villageName} updated.`
          : `Village assessment for ${json.data.villageName} saved. The village is now available to participants.`
      );
      await loadAssessments();
      goToList();
    } catch (err) {
      console.error("Save village assessment error:", err);
      toast.error("Failed to save village assessment.");
    } finally {
      setSaving(false);
    }
  };

  const deleteAssessment = async (assessment) => {
    const confirmed = await confirm({
      title: "Delete Village Assessment",
      message: `Delete the assessment for "${assessment.villageName}"? Existing participants keep their saved village, but it will no longer appear in the dropdown for new selections.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/village-assessments/${assessment.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to delete village assessment.");
        return;
      }
      toast.success(`Village assessment for ${assessment.villageName} deleted.`);
      await loadAssessments();
    } catch (err) {
      console.error("Delete village assessment error:", err);
      toast.error("Failed to delete village assessment.");
    }
  };

  return (
    <div className={pageContainerClass()}>
      <Link
        href="/participants"
        className="group mb-3 flex w-fit items-center gap-2 text-on-surface-variant transition-colors hover:text-primary"
      >
        <span className="material-symbols-outlined text-sm font-bold tracking-normal transition-transform group-hover:-translate-x-1">
          arrow_back
        </span>
        <span className="font-sans text-[11px] font-bold uppercase tracking-widest">
          Back to Participants
        </span>
      </Link>

      <div className="mb-5 flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div className="min-w-0">
          <span className="mb-1 block font-sans text-[11px] font-bold uppercase tracking-[0.05em] text-primary">
            Participants • Village Directory
          </span>
          <h1 className="page-title text-on-surface">Village Assessments</h1>
          <p className="mt-1 max-w-2xl text-sm text-on-surface-variant">
            Villages saved here become the selectable options when creating or editing participants.
          </p>
        </div>
        {view === "list" && canWrite ? (
          <button
            type="button"
            onClick={openNew}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-all hover:shadow-[0_8px_24px_rgba(0,104,87,0.2)] cursor-pointer sm:w-auto"
          >
            <span className="material-symbols-outlined text-[18px]">add_location_alt</span>
            Add Village Assessment
          </button>
        ) : null}
      </div>

      {view === "form" && (
        <VillageAssessmentForm
          key={formKey}
          initialValues={draft || editing}
          mode={formMode}
          onCancel={goToList}
          onPreview={previewDraft}
        />
      )}

      {view === "summary" && draft && (
        <VillageAssessmentSummary
          data={draft}
          canSave={summaryCanSave && canWrite}
          canEdit={canWrite}
          saving={saving}
          onSave={saveAssessment}
          onEdit={editFromSummary}
          onBack={goToList}
        />
      )}

      {view === "list" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search villages, location or surveyor..."
                className="w-full rounded-full border-none bg-surface-container py-2 pl-9 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <p className="text-xs font-semibold text-on-surface-variant">
              {filtered.length} of {assessments.length} village{assessments.length === 1 ? "" : "s"}
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-10 text-sm text-on-surface-variant">
              <span className="material-symbols-outlined animate-spin">progress_activity</span>
              Loading village assessments...
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-error/30 bg-error/5 p-6 text-center">
              <p className="text-sm font-semibold text-error">{loadError}</p>
              <button
                type="button"
                onClick={loadAssessments}
                className="mt-3 rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : assessments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-10 text-center">
              <span className="material-symbols-outlined text-4xl text-on-surface-variant">location_city</span>
              <h2 className="mt-2 font-headline text-base font-bold text-on-surface">No village assessments yet</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-on-surface-variant">
                Add the first village assessment to start building the village dropdown for participants.
              </p>
              {canWrite ? (
                <button
                  type="button"
                  onClick={openNew}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">add_location_alt</span>
                  Add Village Assessment
                </button>
              ) : null}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
              No village assessments match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((assessment) => (
                <AssessmentCard
                  key={assessment.id}
                  assessment={assessment}
                  canWrite={canWrite}
                  onView={openView}
                  onEdit={openEdit}
                  onDelete={deleteAssessment}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
