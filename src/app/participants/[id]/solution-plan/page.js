"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import { ModalActionButton } from "@/components/ui/ModalActions";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/useAuth";
import { useBeneficiaryWriteGuard } from "@/lib/useBeneficiaryWriteGuard";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import {
  ACTIVITY_STATUSES,
  TIMELINE_UNITS,
  normalizeActivityStatus,
  normalizeTimelineUnit,
  parsePositiveInteger,
} from "@/lib/solutionPlanStatus";

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createActivity(overrides = {}) {
  return {
    id: createId(),
    activity: "",
    timelineValue: "",
    timelineUnit: "MONTHS",
    status: "PENDING",
    supportNeeded: "No",
    byWhom: "",
    addedAt: null,
    legacyTimeline: "",
    ...overrides,
  };
}

function createPriority() {
  return {
    id: createId(),
    name: "",
    addedAt: null,
    activities: [createActivity()],
  };
}

export default function SolutionPlanPage() {
  const params = useParams();
  const id = params?.id;
  const router = useRouter();
  const { token } = useAuth();
  const { canEdit, permissionsReady } = useBeneficiaryWriteGuard(id, "solution-board-planning");
  const toast = useToast();
  const confirm = useConfirm();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);

  const [priorities, setPriorities] = useState(() => [createPriority()]);

  const addPriorityArea = () => {
    setPriorities([
      ...priorities,
      createPriority(),
    ]);
  };

  const removePriorityArea = async (priorityId) => {
    const confirmed = await confirm({
      title: "Remove Priority Area",
      message: "Remove this priority area and all of its activities?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    setPriorities(priorities.filter(p => p.id !== priorityId));
  };

  const updatePriorityName = (priorityId, name) => {
    setPriorities(priorities.map(p => p.id === priorityId ? { ...p, name } : p));
  };

  const addActivity = (priorityId) => {
    setPriorities(priorities.map(p => {
      if (p.id === priorityId) {
        return {
          ...p,
          activities: [...p.activities, createActivity()]
        };
      }
      return p;
    }));
  };

  const removeActivity = async (priorityId, activityId) => {
    const confirmed = await confirm({
      title: "Remove Activity",
      message: "Remove this activity from the solution plan?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    setPriorities(priorities.map(p => {
      if (p.id === priorityId) {
        return {
          ...p,
          activities: p.activities.filter(a => a.id !== activityId)
        };
      }
      return p;
    }));
  };

  const updateActivity = (priorityId, activityId, field, value) => {
    setPriorities(priorities.map(p => {
      if (p.id === priorityId) {
        return {
          ...p,
          activities: p.activities.map(a => {
            if (a.id === activityId) {
              return { ...a, [field]: value };
            }
            return a;
          })
        };
      }
      return p;
    }));
  };

  // If editing an existing plan (?planId=...), load and prefill its data
  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    const planId = searchParams.get("planId");
    if (!planId || !token) return;

    fetch(`/api/beneficiaries/${id}/solution-plans`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => res.json())
      .then((json) => {
        if (!json.success) return;
        const plan = json.data.find(p => p.id === planId);
        if (plan) {
          const pd = plan.planData || {};
          const loaded = (pd.priorities || []).map(p => ({
            id: p.id || createId(),
            name: p.name || "",
            addedAt: p.addedAt || null,
            activities: (p.activities || []).map(a => ({
              id: a.id || createId(),
              activity: a.activity || "",
              timelineValue: a.timelineValue !== null && a.timelineValue !== undefined && a.timelineValue !== ""
                ? String(a.timelineValue)
                : "",
              timelineUnit: normalizeTimelineUnit(a.timelineUnit),
              status: normalizeActivityStatus(a),
              supportNeeded: a.supportNeeded || "No",
              byWhom: a.byWhom || "",
              addedAt: a.addedAt || null,
              legacyTimeline: a.legacyTimeline || a.timeline || "",
            }))
          }));
          setPriorities(loaded.length > 0 ? loaded : []);
          setEditingPlanId(planId);
        } else {
          toast.error("Solution plan not found");
        }
      })
      .catch((err) => {
        console.error("Failed to load solution plan:", err);
        toast.error("Failed to load solution plan");
      });
  }, [id, token]);

  const handleSubmit = async () => {
    // Basic validation
    const isEmpty = priorities.length === 0 || priorities.some(p => !p.name.trim() || p.activities.length === 0 || p.activities.some(a => !a.activity.trim()));
    if (isEmpty) {
      toast.error("Please ensure all Priority Areas and Activities have text entered before submitting.");
      return;
    }

    const hasInvalidTimeline = priorities.some(p =>
      p.activities.some(a => {
        const parsed = parsePositiveInteger(a.timelineValue);
        return !parsed.empty && !parsed.valid;
      })
    );
    if (hasInvalidTimeline) {
      toast.error("Timeline must be a positive whole number (for example 3 Months or 1 Year).");
      return;
    }

    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const cleanedPriorities = priorities.map((p) => ({
        id: p.id,
        name: p.name.trim(),
        addedAt: p.addedAt || nowIso,
        activities: p.activities.map((a) => {
          const parsed = parsePositiveInteger(a.timelineValue);
          return {
            id: a.id,
            activity: a.activity.trim(),
            timelineValue: parsed.valid ? parsed.value : null,
            timelineUnit: normalizeTimelineUnit(a.timelineUnit),
            status: a.status === "COMPLETED" ? "COMPLETED" : "PENDING",
            supportNeeded: a.supportNeeded || "No",
            byWhom: a.byWhom || "",
            addedAt: a.addedAt || nowIso,
            legacyTimeline: !parsed.valid && a.legacyTimeline ? a.legacyTimeline : null,
          };
        }),
      }));

      const payload = {
        planData: {
          numAreasPrioritized: cleanedPriorities.length,
          priorities: cleanedPriorities
        }
      };

      const url = `/api/beneficiaries/${id}/solution-plans`;
      const method = editingPlanId ? "PATCH" : "POST";
      if (editingPlanId) {
        payload.planId = editingPlanId;
      }

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        toast.success(editingPlanId ? "Solution Plan updated successfully!" : "Solution Plan saved successfully!");
        router.push(`/participants/${id}`);
      } else {
        toast.error("Error saving solution plan: " + data.error);
      }
    } catch (error) {
      console.error("Submission failed", error);
      toast.error("Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (permissionsReady && !canEdit) {
    return (
      <div className="p-8 text-center text-sm font-semibold text-rose-600">
        You do not have permission to edit this plan.
      </div>
    );
  }

  return (
    <div className={pageContainerClass({ className: "font-sans" })}>
      <Link href={`/participants/${id}`} className="flex items-center gap-2 text-primary hover:opacity-80 transition-opacity mb-4 w-fit font-bold text-sm">
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        Back to Participant Profile
      </Link>

      <div className="bg-surface-container-lowest rounded-xl shadow-ambient border border-outline-variant/10 mb-8">
        <div className="bg-surface-container-low rounded-t-xl p-4 sm:p-6 border-b border-outline-variant/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold font-headline text-on-surface">{editingPlanId ? "Edit Solution Plan" : "Solution Planning Questions"}</h1>
            <p className="text-sm text-on-surface-variant mt-2">
              Number of areas Prioritized: <span className="font-bold text-primary">{priorities.length}</span>
            </p>
          </div>
          <button 
            onClick={addPriorityArea}
            className="flex items-center gap-2 bg-secondary text-on-secondary px-4 py-2 rounded-full font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap w-fit"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            Add Priority Area
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6 sm:space-y-8">
          {priorities.length === 0 && (
            <p className="text-center text-on-surface-variant italic py-8">No priority areas added yet. Click &quot;Add Priority Area&quot; to begin.</p>
          )}

          {priorities.map((priority, pIndex) => (
            <div key={priority.id} className="border border-surface-container-highest rounded-xl overflow-hidden">
              {/* Priority Header */}
              <div className="bg-primary/10 p-4 border-b border-surface-container-highest flex flex-col md:flex-row md:items-center gap-4 justify-between">
                <div className="flex-grow min-w-0 flex flex-col md:flex-row md:items-center gap-4">
                  <span className="font-bold md:whitespace-nowrap md:min-w-[110px]">
                    Priority {pIndex + 1}:
                  </span>
                  <input 
                    type="text" 
                    placeholder="Enter Priority Area (e.g. Cash Savings, Health Status)" 
                    value={priority.name}
                    onChange={(e) => updatePriorityName(priority.id, e.target.value)}
                    className="w-full min-w-0 bg-surface-container-lowest border border-outline-variant/50 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                  />
                </div>
                {priorities.length > 1 && (
                  <button 
                    onClick={() => removePriorityArea(priority.id)}
                    className="text-error hover:bg-error/10 p-2 rounded-full transition-colors flex-shrink-0 self-end md:self-auto"
                    title="Remove Priority Area"
                  >
                    <span className="material-symbols-outlined text-[20px]">delete</span>
                  </button>
                )}
              </div>

              {/* Activities Table */}
              <div className="p-4 bg-surface-container-lowest overflow-x-auto">
                <table className="mobile-card-table w-full table-fixed text-left border-collapse min-w-[980px]">
                  <thead>
                    <tr>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[28%]">Key Activities planned</th>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[22%]">Timeline</th>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[16%]">Completion Status</th>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[12%] text-center">Support needed?</th>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[16%]">By Whom</th>
                      <th className="bg-surface-container-low border border-surface-container-highest p-3 text-xs font-bold uppercase tracking-wider w-[6%] text-center"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {priority.activities.map((activity) => (
                      <tr key={activity.id}>
                        <td data-label="Key Activities planned" className="border border-surface-container-highest p-2 align-top">
                          <textarea 
                            placeholder="Describe activity..."
                            value={activity.activity}
                            onChange={(e) => updateActivity(priority.id, activity.id, "activity", e.target.value)}
                            className="w-full bg-transparent border-none focus:ring-1 focus:ring-primary rounded resize-y min-h-[60px] text-sm p-2 outline-none"
                          />
                        </td>
                        <td data-label="Timeline" className="border border-surface-container-highest p-2 align-top">
                          <div className="flex items-center gap-1.5">
                            <input 
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              placeholder="e.g. 3"
                              value={activity.timelineValue}
                              onChange={(e) => updateActivity(priority.id, activity.id, "timelineValue", e.target.value)}
                              className="w-full min-w-0 bg-surface-container border border-outline-variant/30 rounded text-sm p-2 outline-none focus:ring-1 focus:ring-primary"
                            />
                            <select
                              aria-label="Timeline unit"
                              value={activity.timelineUnit}
                              onChange={(e) => updateActivity(priority.id, activity.id, "timelineUnit", e.target.value)}
                              className="shrink-0 bg-surface-container border border-outline-variant/30 rounded text-sm p-2 outline-none focus:ring-1 focus:ring-primary"
                            >
                              {TIMELINE_UNITS.map((unit) => (
                                <option key={unit.value} value={unit.value}>{unit.label}</option>
                              ))}
                            </select>
                          </div>
                          {activity.legacyTimeline && !String(activity.timelineValue).trim() && (
                            <p className="text-[10px] text-on-surface-variant italic mt-1">Existing: {activity.legacyTimeline}</p>
                          )}
                        </td>
                        <td data-label="Completion Status" className="border border-surface-container-highest p-2 align-top">
                          <select
                            value={activity.status}
                            onChange={(e) => updateActivity(priority.id, activity.id, "status", e.target.value)}
                            className="w-full bg-surface-container border border-outline-variant/30 rounded text-sm p-2 outline-none focus:ring-1 focus:ring-primary"
                          >
                            {ACTIVITY_STATUSES.map((status) => (
                              <option key={status.value} value={status.value}>{status.label}</option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Support needed?" className="border border-surface-container-highest p-2 align-top text-center">
                          <select 
                            value={activity.supportNeeded}
                            onChange={(e) => updateActivity(priority.id, activity.id, "supportNeeded", e.target.value)}
                            className="bg-surface-container border border-outline-variant/30 rounded text-sm p-2 outline-none focus:ring-1 focus:ring-primary w-full max-w-[100px] mx-auto"
                          >
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
                        </td>
                        <td data-label="By Whom" className="border border-surface-container-highest p-2 align-top">
                          <input 
                            type="text" 
                            placeholder="e.g. NGO, Self"
                            value={activity.byWhom}
                            onChange={(e) => updateActivity(priority.id, activity.id, "byWhom", e.target.value)}
                            className="w-full bg-transparent border-none focus:ring-1 focus:ring-primary rounded text-sm p-2 outline-none"
                            disabled={activity.supportNeeded === "No"}
                          />
                        </td>
                        <td data-label="Actions" className="border border-surface-container-highest p-2 align-top text-center">
                          {priority.activities.length > 1 && (
                            <button 
                              onClick={() => removeActivity(priority.id, activity.id)}
                              className="text-on-surface-variant hover:text-error hover:bg-error/10 p-1.5 rounded transition-colors mt-2"
                              title="Remove Activity"
                            >
                              <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                
                <button 
                  onClick={() => addActivity(priority.id)}
                  className="mt-4 flex items-center gap-1 text-primary font-semibold text-sm hover:underline"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  Add Another Activity
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="sticky bottom-0 z-20 rounded-b-xl border-t border-outline-variant/10 bg-surface-container-low/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur font-sans sm:px-6 sm:py-4 flex items-center justify-end">
          <ModalActionButton
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full sm:w-auto gradient-primary bg-primary text-on-primary hover:opacity-90 transition-opacity shadow-glow"
          >
            {isSubmitting ? "Saving Plan..." : editingPlanId ? "Update Solution Plan" : "Save Solution Plan"}
          </ModalActionButton>
        </div>
      </div>
    </div>
  );
}
