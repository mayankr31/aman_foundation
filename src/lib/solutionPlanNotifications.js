import { prisma } from "@/lib/prisma";
import { NOTIFICATION_TYPES } from "@/lib/notifications";
import { formatPriorityBreakdown, summarizeSolutionPlans } from "@/lib/solutionPlanStatus";

const DEDUPE_PREFIX = "solution-plan-alert";

function dedupeKeyFor(beneficiaryId, userId) {
  return `${DEDUPE_PREFIX}:${beneficiaryId}:${userId}`;
}

function buildSolutionPlanAlert({ beneficiaryId, beneficiaryName, plans, now }) {
  const summary = summarizeSolutionPlans(plans, now);
  if (!summary.hasIssues) return null;

  const pending = summary.totalPending;
  const overduePart = summary.totalOverdue > 0 ? `, including ${summary.totalOverdue} overdue` : "";
  const breakdown = formatPriorityBreakdown(summary.priorityBreakdown, 3);

  return {
    type: NOTIFICATION_TYPES.SOLUTION_PLAN_ALERT,
    title: "Solution Plan activities need attention",
    message: `${beneficiaryName}: ${pending} pending activit${pending === 1 ? "y" : "ies"}${overduePart} — ${breakdown}.`,
    link: `/participants/${beneficiaryId}?tab=solution-board-planning`,
    metadata: { beneficiaryId },
  };
}

/** Active users assigned as program managers on any program the participant is enrolled in. */
export async function getProgramManagerUserIdsForBeneficiary(beneficiaryId) {
  if (!beneficiaryId) return [];

  const enrollments = await prisma.beneficiaryLivelihood.findMany({
    where: { beneficiaryId },
    select: { programId: true },
  });
  const programIds = [...new Set(enrollments.map((row) => row.programId))];
  if (!programIds.length) return [];

  const rows = await prisma.programManagerLivelihoodProgram.findMany({
    where: {
      programId: { in: programIds },
      user: { status: "ACTIVE" },
    },
    select: { userId: true },
  });
  return [...new Set(rows.map((row) => row.userId))];
}

/**
 * Recomputes and refreshes the solution-plan alert notification for a
 * participant's program managers. Runs after plan create/update/delete so
 * counts stay accurate and resolved plans clear their notifications.
 */
export async function syncSolutionPlanNotificationsForBeneficiary(beneficiaryId) {
  if (!beneficiaryId) return;

  try {
    const [beneficiary, plans, managerIds] = await Promise.all([
      prisma.beneficiary.findUnique({
        where: { id: beneficiaryId },
        select: { id: true, name: true },
      }),
      prisma.solutionPlan.findMany({
        where: { beneficiaryId },
        select: { id: true, planData: true, createdAt: true },
      }),
      getProgramManagerUserIdsForBeneficiary(beneficiaryId),
    ]);
    if (!beneficiary) return;

    const alert = buildSolutionPlanAlert({
      beneficiaryId,
      beneficiaryName: beneficiary.name,
      plans,
      now: new Date(),
    });

    const existing = await prisma.notification.findMany({
      where: {
        type: NOTIFICATION_TYPES.SOLUTION_PLAN_ALERT,
        dedupeKey: { startsWith: `${DEDUPE_PREFIX}:${beneficiaryId}:` },
      },
      select: { id: true, userId: true, title: true, message: true, link: true },
    });

    const managerSet = new Set(managerIds);
    const existingByUser = new Map(existing.map((row) => [row.userId, row]));

    const toDelete = existing
      .filter((row) => !alert || !managerSet.has(row.userId))
      .map((row) => row.id);
    if (toDelete.length) {
      await prisma.notification.deleteMany({ where: { id: { in: toDelete } } });
    }

    if (!alert) return;

    for (const userId of managerIds) {
      const current = existingByUser.get(userId);
      if (current) {
        if (
          current.title !== alert.title ||
          current.message !== alert.message ||
          current.link !== alert.link
        ) {
          await prisma.notification.update({
            where: { id: current.id },
            data: {
              title: alert.title,
              message: alert.message,
              link: alert.link,
              metadata: alert.metadata,
              read: false,
            },
          });
        }
      } else {
        try {
          await prisma.notification.create({
            data: {
              userId,
              type: alert.type,
              title: alert.title,
              message: alert.message,
              link: alert.link,
              metadata: alert.metadata,
              dedupeKey: dedupeKeyFor(beneficiaryId, userId),
            },
          });
        } catch (error) {
          if (error.code !== "P2002") throw error;
        }
      }
    }
  } catch (error) {
    console.error("Solution plan notification sync error:", error);
  }
}

/**
 * Lazy sweep for a user's managed participants, so timelines that cross the
 * due date after the plan was saved still produce a bell notification.
 * Runs on notification fetch (same pattern as overdue tasks).
 */
export async function ensureSolutionPlanNotifications(userId) {
  if (!userId) return;

  try {
    const programRows = await prisma.programManagerLivelihoodProgram.findMany({
      where: { userId },
      select: { programId: true },
    });
    const programIds = [...new Set(programRows.map((row) => row.programId))];
    if (!programIds.length) return;

    const enrollments = await prisma.beneficiaryLivelihood.findMany({
      where: { programId: { in: programIds } },
      select: { beneficiaryId: true },
    });
    const beneficiaryIds = [...new Set(enrollments.map((row) => row.beneficiaryId))];
    if (!beneficiaryIds.length) return;

    const [beneficiaries, plans] = await Promise.all([
      prisma.beneficiary.findMany({
        where: { id: { in: beneficiaryIds } },
        select: { id: true, name: true },
      }),
      prisma.solutionPlan.findMany({
        where: { beneficiaryId: { in: beneficiaryIds } },
        select: { id: true, beneficiaryId: true, planData: true, createdAt: true },
      }),
    ]);

    const plansByBeneficiary = new Map();
    for (const plan of plans) {
      const list = plansByBeneficiary.get(plan.beneficiaryId);
      if (list) list.push(plan);
      else plansByBeneficiary.set(plan.beneficiaryId, [plan]);
    }

    const now = new Date();
    for (const beneficiary of beneficiaries) {
      const alert = buildSolutionPlanAlert({
        beneficiaryId: beneficiary.id,
        beneficiaryName: beneficiary.name,
        plans: plansByBeneficiary.get(beneficiary.id) || [],
        now,
      });
      const dedupeKey = dedupeKeyFor(beneficiary.id, userId);

      if (!alert) {
        await prisma.notification.deleteMany({ where: { dedupeKey } });
        continue;
      }

      const existing = await prisma.notification.findUnique({ where: { dedupeKey } });
      if (existing) {
        if (
          existing.title !== alert.title ||
          existing.message !== alert.message ||
          existing.link !== alert.link
        ) {
          await prisma.notification.update({
            where: { id: existing.id },
            data: {
              title: alert.title,
              message: alert.message,
              link: alert.link,
              metadata: alert.metadata,
              read: false,
            },
          });
        }
      } else {
        try {
          await prisma.notification.create({
            data: {
              userId,
              type: alert.type,
              title: alert.title,
              message: alert.message,
              link: alert.link,
              metadata: alert.metadata,
              dedupeKey,
            },
          });
        } catch (error) {
          if (error.code !== "P2002") throw error;
        }
      }
    }
  } catch (error) {
    console.error("Solution plan notification sweep error:", error);
  }
}
