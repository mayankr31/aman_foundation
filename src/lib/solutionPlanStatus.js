// Shared helpers for Solution Plan activity tracking.
// Safe for both client and server usage (no Prisma imports).

export const TIMELINE_UNITS = [
  { value: "MONTHS", label: "Months" },
  { value: "YEARS", label: "Years" },
];

export const ACTIVITY_STATUSES = [
  { value: "PENDING", label: "Pending" },
  { value: "COMPLETED", label: "Completed" },
];

export function normalizeTimelineUnit(unit) {
  return unit === "YEARS" ? "YEARS" : "MONTHS";
}

export function timelineUnitLabel(unit, value = 2) {
  const normalized = normalizeTimelineUnit(unit);
  if (normalized === "YEARS") return value === 1 ? "Year" : "Years";
  return value === 1 ? "Month" : "Months";
}

/**
 * Parses a timeline value from form input.
 * Returns { empty, valid, value } so blank input and invalid input can be
 * distinguished by validators.
 */
export function parsePositiveInteger(value) {
  if (value === "" || value === null || value === undefined) {
    return { empty: true, valid: false, value: null };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || !Number.isInteger(num)) {
    return { empty: false, valid: false, value: null };
  }
  return { empty: false, valid: true, value: num };
}

export function normalizeActivityStatus(activity) {
  if (activity?.status === "COMPLETED" || activity?.status === "PENDING") {
    return activity.status;
  }
  const legacy = String(activity?.completionStatus || "").trim().toLowerCase();
  return legacy === "completed" ? "COMPLETED" : "PENDING";
}

export function activityStatusLabel(activityOrStatus) {
  const status =
    typeof activityOrStatus === "string"
      ? activityOrStatus
      : normalizeActivityStatus(activityOrStatus);
  return status === "COMPLETED" ? "Completed" : "Pending";
}

export function getActivityAddedAt(activity) {
  if (!activity?.addedAt) return null;
  const date = new Date(activity.addedAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Activities saved before per-activity timelines existed are left untouched. */
export function isLegacyActivity(activity) {
  return !getActivityAddedAt(activity);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addMonthsClamped(date, months) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function getActivityDueDate(activity) {
  const addedAt = getActivityAddedAt(activity);
  if (!addedAt) return null;
  const parsed = parsePositiveInteger(activity?.timelineValue);
  if (!parsed.valid) return null;
  const months = normalizeTimelineUnit(activity?.timelineUnit) === "YEARS" ? parsed.value * 12 : parsed.value;
  return addMonthsClamped(startOfDay(addedAt), months);
}

export function isTrackedActivity(activity) {
  return Boolean(activity && getActivityAddedAt(activity));
}

export function isActivityPending(activity) {
  return isTrackedActivity(activity) && normalizeActivityStatus(activity) === "PENDING";
}

export function isActivityOverdue(activity, now = new Date()) {
  if (!isActivityPending(activity)) return false;
  const dueDate = getActivityDueDate(activity);
  if (!dueDate) return false;
  return startOfDay(now).getTime() > startOfDay(dueDate).getTime();
}

export function formatActivityTimeline(activity) {
  const parsed = parsePositiveInteger(activity?.timelineValue);
  if (parsed.valid) {
    return `${parsed.value} ${timelineUnitLabel(activity?.timelineUnit, parsed.value)}`;
  }
  const legacy =
    (typeof activity?.legacyTimeline === "string" && activity.legacyTimeline.trim()) ||
    (typeof activity?.timeline === "string" && activity.timeline.trim()) ||
    "";
  return legacy || "—";
}

/**
 * Summarises all non-legacy tracked activities across a participant's plans.
 * Pending counts include overdue activities; overdue is also reported on its
 * own so callers can show "2 pending (1 overdue)".
 */
export function summarizeSolutionPlans(plans, now = new Date()) {
  let totalPending = 0;
  let totalOverdue = 0;
  const priorityBreakdown = [];

  for (const plan of plans || []) {
    const priorities = Array.isArray(plan?.planData?.priorities)
      ? plan.planData.priorities
      : [];

    for (const priority of priorities) {
      const activities = Array.isArray(priority?.activities) ? priority.activities : [];
      let pending = 0;
      let overdue = 0;

      for (const activity of activities) {
        if (!isTrackedActivity(activity)) continue;
        if (normalizeActivityStatus(activity) !== "PENDING") continue;
        pending += 1;
        if (isActivityOverdue(activity, now)) overdue += 1;
      }

      if (pending > 0) {
        totalPending += pending;
        totalOverdue += overdue;
        priorityBreakdown.push({
          planId: plan.id,
          planCreatedAt: plan.createdAt || null,
          priorityName: (priority?.name || "").trim() || "Untitled priority",
          pending,
          overdue,
        });
      }
    }
  }

  return {
    hasIssues: totalPending > 0,
    totalPending,
    totalOverdue,
    priorityBreakdown,
  };
}

export function formatPriorityBreakdown(breakdown, max = 4) {
  const items = breakdown || [];
  const shown = items.slice(0, max).map((item) => {
    const pendingLabel = `${item.pending} pending`;
    const overdueLabel = item.overdue > 0 ? `, ${item.overdue} overdue` : "";
    return `${item.priorityName} (${pendingLabel}${overdueLabel})`;
  });
  if (items.length > max) {
    shown.push(`+${items.length - max} more`);
  }
  return shown.join(" · ");
}
