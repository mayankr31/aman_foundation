import { prisma } from "@/lib/prisma";

export const NOTIFICATION_TYPES = {
  LDJC_SUBMITTED: "LDJC_SUBMITTED",
  LDJC_REVIEWED: "LDJC_REVIEWED",
  LDJC_FINALIZED: "LDJC_FINALIZED",
  OBSERVATIONAL_DEBRIEF_ADDED: "OBSERVATIONAL_DEBRIEF_ADDED",
  FEEDBACK_ADDED: "FEEDBACK_ADDED",
  ENGAGEMENT_SURVEY_SUBMITTED: "ENGAGEMENT_SURVEY_SUBMITTED",
  POST_FELLOWSHIP_SURVEY_SUBMITTED: "POST_FELLOWSHIP_SURVEY_SUBMITTED",
  TRAVEL_REQUESTED: "TRAVEL_REQUESTED",
  TRAVEL_APPROVED: "TRAVEL_APPROVED",
  TRAVEL_REJECTED: "TRAVEL_REJECTED",
  TRAVEL_REVERTED: "TRAVEL_REVERTED",
  TRAVEL_COMPLETED: "TRAVEL_COMPLETED",
  TRAVEL_EXPENSE_SUBMITTED: "TRAVEL_EXPENSE_SUBMITTED",
  REIMBURSEMENT_REQUESTED: "REIMBURSEMENT_REQUESTED",
  REIMBURSEMENT_VERIFIED: "REIMBURSEMENT_VERIFIED",
  REIMBURSEMENT_SENT_FOR_APPROVAL: "REIMBURSEMENT_SENT_FOR_APPROVAL",
  REIMBURSEMENT_APPROVED: "REIMBURSEMENT_APPROVED",
  REIMBURSEMENT_REJECTED: "REIMBURSEMENT_REJECTED",
  REIMBURSEMENT_REIMBURSED: "REIMBURSEMENT_REIMBURSED",
  LEAVE_REQUESTED: "LEAVE_REQUESTED",
  LEAVE_APPROVED: "LEAVE_APPROVED",
  LEAVE_REJECTED: "LEAVE_REJECTED",
  ATTENDANCE_CHECK_IN: "ATTENDANCE_CHECK_IN",
  ATTENDANCE_CHECK_OUT: "ATTENDANCE_CHECK_OUT",
  TASK_ASSIGNED: "TASK_ASSIGNED",
  TASK_UPDATED: "TASK_UPDATED",
  TASK_COMMENT: "TASK_COMMENT",
  EMPLOYEE_BIRTHDAY: "EMPLOYEE_BIRTHDAY",
  ASSET_ASSIGNED: "ASSET_ASSIGNED",
  ASSET_RETURNED: "ASSET_RETURNED",
  TEAM_CHECK_IN_SUBMITTED: "TEAM_CHECK_IN_SUBMITTED",
  TEAM_CHECK_IN_UPDATED: "TEAM_CHECK_IN_UPDATED",
  TEAM_CHECK_IN_PROMISE_UPDATED: "TEAM_CHECK_IN_PROMISE_UPDATED",
  USER_REGISTERED: "USER_REGISTERED",
  PROFILE_INCOMPLETE: "PROFILE_INCOMPLETE",
  PROGRAM_ASSIGNED: "PROGRAM_ASSIGNED",
  TASK_OVERDUE: "TASK_OVERDUE",
  LIVELIHOOD_ACTIVITY_CREATED: "LIVELIHOOD_ACTIVITY_CREATED",
  LIVELIHOOD_ACTIVITY_UPDATED: "LIVELIHOOD_ACTIVITY_UPDATED",
  LIVELIHOOD_ACTIVITY_COMMENT: "LIVELIHOOD_ACTIVITY_COMMENT",
  SOLUTION_PLAN_ALERT: "SOLUTION_PLAN_ALERT",
};

/** All ACTIVE users whose role is ADMIN. Admins are global (not school scoped). */
export async function getAdminUserIds() {
  const admins = await prisma.user.findMany({
    where: { status: "ACTIVE", role: { name: "ADMIN" } },
    select: { id: true },
  });
  return admins.map((u) => u.id);
}

/** All ACTIVE accountants, who can verify claims and record payments. */
export async function getAccountantUserIds() {
  const accountants = await prisma.user.findMany({
    where: { status: "ACTIVE", role: { name: "ACCOUNTANT" } },
    select: { id: true },
  });
  return accountants.map((u) => u.id);
}

/**
 * Program staff (PROGRAM_MANAGER + the other program roles) who are assigned
 * to any school, after-school centre or livelihood program the fellow belongs to.
 */
export async function getProgramStaffForFellow(fellowId) {
  if (!fellowId) return [];

  const fellow = await prisma.fellow.findUnique({
    where: { id: fellowId },
    select: {
      schools: { select: { schoolId: true } },
      afterSchoolCentres: { select: { centreId: true } },
      livelihoodPrograms: { select: { programId: true } },
    },
  });
  if (!fellow) return [];

  const schoolIds = fellow.schools.map((s) => s.schoolId);
  const centreIds = fellow.afterSchoolCentres.map((c) => c.centreId);
  const programIds = fellow.livelihoodPrograms.map((p) => p.programId);

  if (!schoolIds.length && !centreIds.length && !programIds.length) return [];

  const [schoolRows, centreRows, programRows] = await Promise.all([
    schoolIds.length
      ? prisma.programManagerSchool.findMany({
          where: { schoolId: { in: schoolIds } },
          select: { userId: true },
        })
      : [],
    centreIds.length
      ? prisma.programManagerAfterSchoolCentre.findMany({
          where: { centreId: { in: centreIds } },
          select: { userId: true },
        })
      : [],
    programIds.length
      ? prisma.programManagerLivelihoodProgram.findMany({
          where: { programId: { in: programIds } },
          select: { userId: true },
        })
      : [],
  ]);

  const candidateUserIds = [...new Set([...schoolRows, ...centreRows, ...programRows].map((r) => r.userId))];
  if (!candidateUserIds.length) return [];

  const staff = await prisma.user.findMany({
    where: {
      id: { in: candidateUserIds },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  return staff.map((u) => u.id);
}

/** Admins + program staff assigned to the fellow's school/centre/program. */
export async function getReviewerUserIdsForFellow(fellowId) {
  const [admins, programStaff] = await Promise.all([
    getAdminUserIds(),
    getProgramStaffForFellow(fellowId),
  ]);
  return [...new Set([...admins, ...programStaff])];
}

export async function getFellowUserId(fellowId) {
  if (!fellowId) return null;
  const fellow = await prisma.fellow.findUnique({
    where: { id: fellowId },
    select: { userId: true },
  });
  return fellow?.userId || null;
}

/**
 * Creates one notification row per recipient. Deduplicates recipients and never
 * notifies the actor who triggered the event.
 */
export async function notifyUsers(
  userIds,
  { type, title, message, link = null, actorId = null, metadata = null, dedupeKey = null }
) {
  const recipients = [...new Set((userIds || []).filter(Boolean))].filter((id) => id !== actorId);
  if (!recipients.length) return;

  await prisma.notification.createMany({
    data: recipients.map((userId) => ({
      userId,
      type,
      title,
      message,
      link,
      actorId,
      metadata: metadata ?? undefined,
      dedupeKey: dedupeKey ? `${dedupeKey}:${userId}` : null,
    })),
    skipDuplicates: true,
  });
}
