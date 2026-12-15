import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import {
  firstAssessmentError,
  validateVillageAssessment,
  villageNameKey,
} from "@/lib/villageAssessmentSchema";
import {
  serializeVillageAssessment,
  toAssessmentDate,
} from "@/lib/villageAssessmentServer";

export const dynamic = "force-dynamic";

async function requirePermission(req, action) {
  const { user, error } = await authenticateUser(req);
  if (error) return { error };
  if (!(await checkPermission(user, "dashboard", "participants", action))) {
    return {
      error: NextResponse.json(
        {
          error: `Forbidden: Insufficient permissions to ${
            action === "WRITE" ? "modify" : "view"
          } village assessments`,
        },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET(req, { params }) {
  try {
    const { error } = await requirePermission(req, "READ");
    if (error) return error;

    const { id } = await params;
    const row = await prisma.villageAssessment.findUnique({ where: { id } });
    if (!row) {
      return NextResponse.json({ error: "Village assessment not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: serializeVillageAssessment(row) });
  } catch (error) {
    console.error("Fetch village assessment error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const { error } = await requirePermission(req, "WRITE");
    if (error) return error;

    const { id } = await params;
    const existing = await prisma.villageAssessment.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Village assessment not found" }, { status: 404 });
    }

    const body = await req.json();
    const { data, errors } = validateVillageAssessment(body);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        { error: firstAssessmentError(errors), errors },
        { status: 400 }
      );
    }

    const villageKey = villageNameKey(data.villageName);
    const duplicate = await prisma.villageAssessment.findFirst({
      where: { villageKey, NOT: { id } },
      select: { id: true, villageName: true },
    });
    if (duplicate) {
      return NextResponse.json(
        {
          error: `A village assessment for "${duplicate.villageName}" already exists.`,
          existingId: duplicate.id,
        },
        { status: 409 }
      );
    }

    const updated = await prisma.villageAssessment.update({
      where: { id },
      data: {
        villageName: data.villageName,
        villageKey,
        locationDetails: data.locationDetails,
        visitDate: toAssessmentDate(data.visitDate),
        surveyDate: toAssessmentDate(data.surveyDate),
        surveyorName: data.surveyorName,
        partnerOrg: data.partnerOrg,
        responses: data,
      },
    });

    return NextResponse.json({ success: true, data: serializeVillageAssessment(updated) });
  } catch (error) {
    console.error("Update village assessment error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const { error } = await requirePermission(req, "WRITE");
    if (error) return error;

    const { id } = await params;
    const existing = await prisma.villageAssessment.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Village assessment not found" }, { status: 404 });
    }

    await prisma.villageAssessment.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete village assessment error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
