import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { getFellowIdByUserId, isProgramManager, getManagedCentreIds } from "@/lib/scope";
import {
  validateEmail,
  validateMobile,
  validateInteger,
  validateRequired,
  firstError,
  normalizeEmailForSave,
  normalizeMobileForSave,
} from "@/lib/validation";
import { extractMapEmbedUrl, isValidMapEmbedUrl } from "@/lib/mapUrl";

const toNullableInt = (value) =>
  value === undefined || value === null || String(value).trim() === "" ? null : Number(value);

const trimmed = (value) => (value === undefined || value === null ? "" : String(value).trim());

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
    } else if (isProgramManager(user)) {
      const managedCentreIds = await getManagedCentreIds(user.id);
      where.id = { in: managedCentreIds };
    }

    const centres = await prisma.afterSchoolCentre.findMany({
      where,
      include: {
        _count: {
          select: { programs: true, students: true, fellows: true }
        }
      },
      orderBy: { name: "asc" }
    });

    const mappedCentres = centres.map((c) => ({
      ...c,
      programs: c._count.programs,
      enrolled: c._count.students,
      fellowsCount: c._count.fellows
    }));

    return NextResponse.json({ success: true, data: mappedCentres });
  } catch (error) {
    console.error("Fetch after school centres error:", error);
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
      coordinatorName,
      email,
      phone,
      address,
      location,
      mapUrl,
      img,
      totalStudents,
      totalTeachers
    } = body;

    if (!trimmed(name)) {
      return NextResponse.json({ error: "Centre name is required" }, { status: 400 });
    }
    if (!trimmed(coordinatorName)) {
      return NextResponse.json({ error: "Coordinator name is required" }, { status: 400 });
    }

    const validationMessage = firstError([
      validateEmail(email),
      validateMobile(phone, { required: true }),
      validateRequired(address, "Address"),
      validateRequired(location, "Location / City"),
      validateMapUrl(mapUrl),
      validateInteger(totalStudents, { required: true, min: 0, max: 100000 }),
      validateInteger(totalTeachers, { required: true, min: 0, max: 100000 }),
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    const centre = await prisma.$transaction(async (tx) => {
      const created = await tx.afterSchoolCentre.create({
        data: {
          name: trimmed(name),
          coordinatorName: trimmed(coordinatorName),
          email: normalizeEmailForSave(email),
          phone: normalizeMobileForSave(phone),
          address: trimmed(address),
          location: trimmed(location),
          status: "Active",
          mapUrl: extractMapEmbedUrl(mapUrl),
          img,
          totalStudents: toNullableInt(totalStudents),
          totalTeachers: toNullableInt(totalTeachers)
        }
      });

      // Field-scoped creators are limited to their assigned centres, so link
      // the new centre immediately; otherwise it would be invisible to them.
      if (fellowProfileId) {
        await tx.fellowAfterSchoolCentre.create({
          data: { fellowId: fellowProfileId, centreId: created.id }
        });
      } else if (isPm) {
        await tx.programManagerAfterSchoolCentre.create({
          data: { userId: user.id, centreId: created.id }
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, data: centre }, { status: 201 });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json({ error: "An after school centre with this name already exists" }, { status: 409 });
    }
    console.error("Create after school centre error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
