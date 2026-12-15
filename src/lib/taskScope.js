import { getSameManagerUserIds, getSubordinateUserIds } from "@/lib/hierarchy";
import { isProgramStaff, getManagedTeamUserIds } from "@/lib/scope";
import { istDayEnd, istDayStart } from "@/lib/time";

/**
 * Users whose tasks a person may see in team views / analytics.
 * - ADMIN: null (no restriction)
 * - Everyone with a reporting line: self + reporting subtree + peers who share
 *   the same manager + that manager. A team is defined by the manager people
 *   report to, so teammates can see each other's tasks.
 * - Program roles with no configured reporting line: legacy managed-team fallback
 * - Everyone else: self only
 */
export async function getTaskTeamUserIds(user, { includeSelf = true } = {}) {
  if (!user?.id) return includeSelf ? [] : [];
  if (user.role?.name === "ADMIN") return null;
  // Fellows only ever see and manage their own tasks, never teammates' tasks.
  if (user.role?.name === "FELLOW") return includeSelf ? [user.id] : [];

  const [subtree, sameManager] = await Promise.all([
    getSubordinateUserIds(user.id, { includeSelf }),
    getSameManagerUserIds(user.id, { includeSelf, includeManager: true }),
  ]);

  const ids = [...new Set([...subtree, ...sameManager])];
  if (ids.length > (includeSelf ? 1 : 0)) return ids;

  if (isProgramStaff(user)) {
    const team = await getManagedTeamUserIds(user.id);
    return [...new Set([...(includeSelf ? [user.id] : []), ...team])];
  }

  return ids;
}

/** True when `assigneeId` is the user or someone below them. */
export async function isTaskTeamMember(user, assigneeId) {
  if (!user?.id || !assigneeId) return false;
  if (user.role?.name === "ADMIN") return true;
  const ids = await getTaskTeamUserIds(user, { includeSelf: true });
  return Array.isArray(ids) && ids.includes(assigneeId);
}

/** Task-level read access: admin, assignee, assigner, or a manager of the assignee. */
export async function canViewTask(user, task) {
  if (!user?.id || !task) return false;
  if (user.role?.name === "ADMIN") return true;
  if (user.role?.name === "FELLOW") return task.assigneeId === user.id;
  if (task.assigneeId === user.id || task.assignedById === user.id) return true;
  return isTaskTeamMember(user, task.assigneeId);
}

/**
 * Builds the Prisma `where` for task analytics scoped by reporting lines.
 * Non-admins see tasks assigned to themselves/their team, plus tasks they
 * assigned to anyone.
 */
export async function buildTaskAnalyticsWhere(user, { from, to, assigneeId } = {}) {
  const where = {};

  const teamIds = await getTaskTeamUserIds(user, { includeSelf: true });
  const isFellow = user.role?.name === "FELLOW";
  if (Array.isArray(teamIds)) {
    if (assigneeId) {
      if (!teamIds.includes(assigneeId)) {
        return { forbidden: true, where };
      }
      where.assigneeId = assigneeId;
    } else if (isFellow) {
      // Fellows only ever see tasks assigned to themselves.
      where.assigneeId = user.id;
    } else {
      where.OR = [{ assigneeId: { in: teamIds } }, { assignedById: user.id }];
    }
  } else if (assigneeId) {
    where.assigneeId = assigneeId;
  }

  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = istDayStart(from);
    if (to) where.createdAt.lte = istDayEnd(to);
  }

  return { forbidden: false, where, teamIds };
}
