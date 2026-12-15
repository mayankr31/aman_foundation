import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { canEditSchool } from "@/lib/schoolAccess";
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

// Pincode is mandatory and must be exactly 6 digits.
const validatePincode = (value) => {
  const pincode = trimmed(value);
  if (!pincode) return "Pincode is required.";
  return /^\d{6}$/.test(pincode) ? null : "Pincode must be exactly 6 digits";
};

const validateMapUrl = (value) => {
  const raw = trimmed(value);
  if (!raw) return "Google Maps embed URL is required.";
  return isValidMapEmbedUrl(raw) ? null : "Enter a valid Google Maps embed URL.";
};

async function resolveSchoolId(id) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) return id;

  const name = decodeURIComponent(id).replace(/-/g, " ");
  const school = await prisma.school.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  return school ? school.id : null;
}

export async function GET(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const schoolId = await resolveSchoolId(id);

    if (!schoolId) {
      return NextResponse.json({ error: "School not found" }, { status: 404 });
    }

    if (user.role.name === "FELLOW") {
      const isAssigned = await prisma.fellowSchool.findFirst({
        where: {
          schoolId,
          fellow: { userId: user.id }
        }
      });
      if (!isAssigned) {
        return NextResponse.json({ error: "Forbidden: You are not assigned to this school" }, { status: 403 });
      }
    }

    if (isProgramStaffRole(user?.role?.name)) {
      const isManaged = await prisma.programManagerSchool.findFirst({
        where: { schoolId, userId: user.id }
      });
      if (!isManaged) {
        return NextResponse.json({ error: "Forbidden: You are not assigned to this school" }, { status: 403 });
      }
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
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

    // Compute derived stats dynamically
    const totalEnrolled = school.students.length;
    const maleCount = school.students.filter(s => s.gender?.toLowerCase() === "male").length;
    const femaleCount = school.students.filter(s => s.gender?.toLowerCase() === "female").length;

    return NextResponse.json({
      success: true,
      data: {
        ...school,
        totalEnrolled,
        genderRatio: { male: maleCount, female: femaleCount, other: totalEnrolled - maleCount - femaleCount }
      }
    });
  } catch (error) {
    console.error("Fetch school detail error:", error);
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
    const schoolId = await resolveSchoolId(id);

    if (!schoolId) {
      return NextResponse.json({ error: "School not found" }, { status: 404 });
    }

    if (!(await canEditSchool(user, schoolId))) {
      return NextResponse.json({ error: "Forbidden: You are not assigned to this school" }, { status: 403 });
    }

    const body = await req.json();

    const validationMessage = firstError([
      validateEmail(body.email),
      validateMobile(body.phone, { required: true }),
      validateRequired(body.address, "Address"),
      validateRequired(body.district, "District"),
      validateRequired(body.state, "State"),
      validateRequired(body.location, "Location / City"),
      validateMapUrl(body.mapUrl),
      validatePincode(body.pincode),
      validateInteger(body.totalStudents, { required: true, min: 0, max: 100000 }),
      validateInteger(body.totalTeachers, { required: true, min: 0, max: 100000 }),
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    if (!trimmed(body.name)) {
      return NextResponse.json({ error: "School name is required" }, { status: 400 });
    }
    if (!trimmed(body.principalName)) {
      return NextResponse.json({ error: "Principal / Headmaster name is required" }, { status: 400 });
    }
    if (!trimmed(body.udiseCode)) {
      return NextResponse.json({ error: "UDISE code is required" }, { status: 400 });
    }

    const updatedSchool = await prisma.school.update({
      where: { id: schoolId },
      data: {
        name: trimmed(body.name),
        principalName: trimmed(body.principalName),
        udiseCode: trimmed(body.udiseCode),
        email: body.email !== undefined ? normalizeEmailForSave(body.email) : undefined,
        phone: normalizeMobileForSave(body.phone),
        address: trimmed(body.address),
        district: trimmed(body.district),
        state: trimmed(body.state),
        location: trimmed(body.location),
        status: "Active",
        latitude: body.latitude,
        longitude: body.longitude,
        mapUrl: extractMapEmbedUrl(body.mapUrl),
        pincode: trimmed(body.pincode),
        img: body.img,
        totalStudents: toOptionalInt(body.totalStudents),
        totalTeachers: toOptionalInt(body.totalTeachers)
      }
    });

    return NextResponse.json({ success: true, data: updatedSchool });
  } catch (error) {
    console.error("Update school error:", error);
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
    const schoolId = await resolveSchoolId(id);

    if (!schoolId) {
      return NextResponse.json({ error: "School not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Decouple students studying at this school
      await tx.student.updateMany({
        where: { schoolId },
        data: { schoolId: null }
      });

      // 2. Decouple fellows placed at this school (M2M)
      await tx.fellowSchool.deleteMany({ where: { schoolId } });

      // 3. Delete school-program links
      await tx.schoolProgram.deleteMany({ where: { schoolId } });

      // 4. Delete school record
      await tx.school.delete({ where: { id: schoolId } });
    });

    return NextResponse.json({ success: true, message: "School deleted successfully" });
  } catch (error) {
    console.error("Delete school error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
