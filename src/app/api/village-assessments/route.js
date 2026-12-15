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

export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "participants", "READ"))) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to view village assessments" },
        { status: 403 }
      );
    }

    const rows = await prisma.villageAssessment.findMany({
      orderBy: { villageName: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: rows.map(serializeVillageAssessment),
    });
  } catch (error) {
    console.error("Fetch village assessments error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "participants", "WRITE"))) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to save village assessments" },
        { status: 403 }
      );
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
    const existing = await prisma.villageAssessment.findUnique({
      where: { villageKey },
      select: { id: true, villageName: true },
    });
    if (existing) {
      return NextResponse.json(
        {
          error: `A village assessment for "${existing.villageName}" already exists. Open it to update the village instead.`,
          existingId: existing.id,
        },
        { status: 409 }
      );
    }

    const created = await prisma.villageAssessment.create({
      data: {
        villageName: data.villageName,
        villageKey,
        locationDetails: data.locationDetails,
        visitDate: toAssessmentDate(data.visitDate),
        surveyDate: toAssessmentDate(data.surveyDate),
        surveyorName: data.surveyorName,
        partnerOrg: data.partnerOrg,
        responses: data,
        createdById: user.id,
      },
    });

    return NextResponse.json(
      { success: true, data: serializeVillageAssessment(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create village assessment error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
