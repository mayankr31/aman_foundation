import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { getFellowIdByUserId, isProgramManager } from "@/lib/scope";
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


const toNullableInt = (value) =>
  value === undefined || value === null || String(value).trim() === "" ? null : Number(value);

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

export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const where = {};
    if (user.role.name === "FELLOW") {
      where.fellows = {
        some: {
          fellow: { userId: user.id }
        }
      };
    } else if (isProgramStaffRole(user?.role?.name)) {
      where.programManagers = {
        some: { userId: user.id }
      };
    }

    const schools = await prisma.school.findMany({
      where,
      include: {
        _count: {
          select: { programs: true, students: true, fellows: true }
        }
      },
      orderBy: { name: "asc" }
    });

    const mappedSchools = schools.map((s) => ({
      ...s,
      programs: s._count.programs,
      enrolled: s._count.students,
      fellowsCount: s._count.fellows
    }));

    return NextResponse.json({ success: true, data: mappedSchools });
  } catch (error) {
    console.error("Fetch schools error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const isFellow = user.role.name === "FELLOW";
    const isPm = isProgramManager(user);

    let fellowProfileId = null;
    if (isFellow) {
      fellowProfileId = await getFellowIdByUserId(user.id);
      if (!fellowProfileId) {
        return NextResponse.json({ error: "Forbidden: Fellow profile not found" }, { status: 403 });
      }
    }

    const body = await req.json();
    const {
      name,
      principalName,
      udiseCode,
      email,
      phone,
      address,
      district,
      state,
      location,
      latitude,
      longitude,
      mapUrl,
      pincode,
      img,
      totalStudents,
      totalTeachers
    } = body;

    if (!trimmed(name)) {
      return NextResponse.json({ error: "School name is required" }, { status: 400 });
    }
    if (!trimmed(principalName)) {
      return NextResponse.json({ error: "Principal / Headmaster name is required" }, { status: 400 });
    }
    if (!trimmed(udiseCode)) {
      return NextResponse.json({ error: "UDISE code is required" }, { status: 400 });
    }

    const validationMessage = firstError([
      validateEmail(email),
      validateMobile(phone, { required: true }),
      validateRequired(address, "Address"),
      validateRequired(district, "District"),
      validateRequired(state, "State"),
      validateRequired(location, "Location / City"),
      validateMapUrl(mapUrl),
      validatePincode(pincode),
      validateInteger(totalStudents, { required: true, min: 0, max: 100000 }),
      validateInteger(totalTeachers, { required: true, min: 0, max: 100000 }),
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    const school = await prisma.$transaction(async (tx) => {
      const created = await tx.school.create({
        data: {
          name: trimmed(name),
          principalName: trimmed(principalName),
          udiseCode: trimmed(udiseCode),
          email: normalizeEmailForSave(email),
          phone: normalizeMobileForSave(phone),
          address: trimmed(address),
          district: trimmed(district),
          state: trimmed(state),
          location: trimmed(location),
          status: "Active",
          latitude,
          longitude,
          mapUrl: extractMapEmbedUrl(mapUrl),
          pincode: trimmed(pincode),
          img,
          totalStudents: toNullableInt(totalStudents),
          totalTeachers: toNullableInt(totalTeachers)
        }
      });

      // Field-scoped creators are limited to their assigned schools, so link
      // the new school immediately; otherwise it would be invisible to them.
      if (fellowProfileId) {
        await tx.fellowSchool.create({
          data: { fellowId: fellowProfileId, schoolId: created.id }
        });
      } else if (isPm) {
        await tx.programManagerSchool.create({
          data: { userId: user.id, schoolId: created.id }
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, data: school }, { status: 201 });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json({ error: "A school with this name already exists" }, { status: 409 });
    }
    console.error("Create school error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
