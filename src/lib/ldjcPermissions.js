import { isAdmin, isFellowManaged } from "@/lib/scope";
import { isProgramStaffRole } from "@/lib/roles";

/**
 * Resolves who may contribute to, review, and finalize an LDJC conversation.
 *
 * `fellow` must be a Fellow record with `userId` and an optional
 * `user: { managerId }` object (the fellow's Reports To user).
 *
 * Rules:
 * - ADMIN can always contribute and finalize.
 * - The fellow owning the record can contribute but can never finalize/lock
 *   their own conversation.
 * - The fellow's direct reporting manager (User.managerId) can contribute and
 *   finalize.
 * - Program staff assigned to the fellow's school/centre can contribute and
 *   finalize.
 */
export async function getLdjcAccess(user, fellow) {
  const result = {
    canContribute: false,
    canFinalize: false,
    isAdmin: false,
    isOwner: false,
    isDirectManager: false,
    isAssignedStaff: false,
  };

  if (!user?.id || !fellow?.id) return result;

  const admin = isAdmin(user);
  const isOwner = Boolean(fellow.userId && user.id === fellow.userId);
  const managerId = fellow.user?.managerId || null;
  const isDirectManager = Boolean(managerId && user.id === managerId);

  const isAssignedStaff = isProgramStaffRole(user?.role?.name)
    ? await isFellowManaged(user.id, fellow.id)
    : false;

  return {
    ...result,
    isAdmin: admin,
    isOwner,
    isDirectManager,
    isAssignedStaff,
    canContribute:
      admin || isOwner || isDirectManager || isAssignedStaff,
    // The fellow cannot lock their own conversation; the reporting manager,
    // assigned program staff and Admin can.
    canFinalize: admin || isDirectManager || isAssignedStaff,
  };
}
