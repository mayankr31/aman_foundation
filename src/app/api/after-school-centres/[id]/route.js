import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { canAccessCentre } from "@/lib/scope";
import {
  validateEmail,
  validateMobile,
  validateInteger,
  validateRequired,
  firstError,
  normalizeEmailForSave,
  normalizeMobileForSave,
} from "@/lib/validation";
import { isProgramStaffRole } from "@/lib/roles";
import { extractMapEmbedUrl, isValidMapEmbedUrl } from "@/lib/mapUrl";


const toOptionalInt = (value) => {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === "") return null;
  return Number(value);
};

const trimmed = (value) => (value === undefined || value === null ? "" : String(value).trim());

const validateMapUrl = (value) => {
  const raw = trimmed(value);
  if (!raw) return "Google Maps embed URL is required.";
  return isValidMapEmbedUrl(raw) ? null : "Enter a valid Google Maps embed URL.";
};

async function resolveCentreId(id) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) return id;

  const name = decodeURIComponent(id).replace(/-/g, " ");
  const centre = await prisma.afterSchoolCentre.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  return centre ? centre.id : null;
}

export async function GET(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const centreId = await resolveCentreId(id);

    if (!centreId) {
      return NextResponse.json({ error: "After school centre not found" }, { status: 404 });
    }

    if (user.role.name === "FELLOW") {
      const isAssigned = await prisma.fellowAfterSchoolCentre.findFirst({
        where: {
          centreId,
          fellow: { userId: user.id }
        }
      });
      if (!isAssigned) {
        return NextResponse.json({ error: "Forbidden: You are not assigned to this centre" }, { status: 403 });
      }
    }

    if (isProgramStaffRole(user?.role?.name)) {
      const isManaged = await prisma.programManagerAfterSchoolCentre.findFirst({
        where: { centreId, userId: user.id }
      });
      if (!isManaged) {
        return NextResponse.json({ error: "Forbidden: You are not assigned to this centre" }, { status: 403 });
      }
    }

    const centre = await prisma.afterSchoolCentre.findUnique({
      where: { id: centreId },
      include: {
        fellows: {
          include: { fellow: true }
        },
        programManagers: {
          include: {
            user: {
              select: { id: true, name: true, username: true, email: true, mobile: true, role: { select: { name: true, displayName: true, rank: true } } }
            }
          },
          orderBy: { createdAt: "asc" }
        },
        students: {
          select: {
            id: true,
            studentId: true,
            name: true,
            grade: true,
            gradeGroup: true,
            gender: true,
            status: true,
            attendance: true
          }
        },
        programs: {
          include: { program: true }
        }
      }
    });

    if (!centre) {
      return NextResponse.json({ error: "After school centre not found" }, { status: 404 });
    }

    const totalEnrolled = centre.students.length;
    const maleCount = centre.students.filter(s => s.gender?.toLowerCase() === "male").length;
    const femaleCount = centre.students.filter(s => s.gender?.toLowerCase() === "female").length;

    return NextResponse.json({
      success: true,
      data: {
        ...centre,
        totalEnrolled,
        genderRatio: { male: maleCount, female: femaleCount, other: totalEnrolled - maleCount - femaleCount }
      }
    });
  } catch (error) {
    console.error("Fetch after school centre detail error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const centreId = await resolveCentreId(id);

    if (!centreId) {
      return NextResponse.json({ error: "After school centre not found" }, { status: 404 });
    }

    if (!(await canAccessCentre(user, centreId))) {
      return NextResponse.json({ error: "Forbidden: You are not assigned to this centre" }, { status: 403 });
    }

    const body = await req.json();

    if (!trimmed(body.name)) {
      return NextResponse.json({ error: "Centre name is required" }, { status: 400 });
    }
    if (!trimmed(body.coordinatorName)) {
      return NextResponse.json({ error: "Coordinator name is required" }, { status: 400 });
    }

    const validationMessage = firstError([
      validateEmail(body.email),
      validateMobile(body.phone, { required: true }),
      validateRequired(body.address, "Address"),
      validateRequired(body.location, "Location / City"),
      validateMapUrl(body.mapUrl),
      validateInteger(body.totalStudents, { required: true, min: 0, max: 100000 }),
      validateInteger(body.totalTeachers, { required: true, min: 0, max: 100000 }),
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    const updatedCentre = await prisma.afterSchoolCentre.update({
      where: { id: centreId },
      data: {
        name: trimmed(body.name),
        coordinatorName: trimmed(body.coordinatorName),
        email: body.email !== undefined ? normalizeEmailForSave(body.email) : undefined,
        phone: normalizeMobileForSave(body.phone),
        address: trimmed(body.address),
        location: trimmed(body.location),
        status: "Active",
        mapUrl: extractMapEmbedUrl(body.mapUrl),
        img: body.img,
        totalStudents: toOptionalInt(body.totalStudents),
        totalTeachers: toOptionalInt(body.totalTeachers)
      }
    });

    return NextResponse.json({ success: true, data: updatedCentre });
  } catch (error) {
    console.error("Update after school centre error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    if (user.role.name !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 });
    }

    const { id } = await context.params;
    const centreId = await resolveCentreId(id);

    if (!centreId) {
      return NextResponse.json({ error: "After school centre not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.afterSchoolStudent.updateMany({
        where: { centreId },
        data: { centreId: null }
      });

      await tx.fellowAfterSchoolCentre.deleteMany({ where: { centreId } });
      await tx.afterSchoolCentreProgram.deleteMany({ where: { centreId } });
      await tx.afterSchoolCentre.delete({ where: { id: centreId } });
    });

    return NextResponse.json({ success: true, message: "After school centre deleted successfully" });
  } catch (error) {
    console.error("Delete after school centre error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
