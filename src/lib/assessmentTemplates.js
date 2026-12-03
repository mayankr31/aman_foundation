import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/scope";
import { isProgramStaffRole } from "@/lib/roles";

/**
 * Assessment question banks (RF/FLN, SEL, subjects) are global, so there is no
 * single school to scope them to. Admin can always manage them. Program staff
 * may manage them only when they are assigned to at least one school or
 * after-school centre. Fellows, HR and unassigned users are read-only.
 */
export async function canManageAssessmentTemplates(user) {
  if (!user?.id) return false;
  if (isAdmin(user)) return true;
  if (!isProgramStaffRole(user?.role?.name)) return false;

  const [school, centre] = await Promise.all([
    prisma.programManagerSchool.findFirst({
      where: { userId: user.id },
      select: { id: true },
    }),
    prisma.programManagerAfterSchoolCentre.findFirst({
      where: { userId: user.id },
      select: { id: true },
    }),
  ]);

  return Boolean(school || centre);
}
