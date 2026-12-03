import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { canManageAssessmentTemplates } from "@/lib/assessmentTemplates";

export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const categories = await prisma.FLNCategory.findMany({
      include: {
        questions: { orderBy: { order: "asc" } }
      },
      orderBy: { order: "asc" }
    });

    return NextResponse.json({ success: true, data: categories });
  } catch (error) {
    console.error("Fetch FLN categories error:", error);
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

    if (!(await canManageAssessmentTemplates(user))) {
      return NextResponse.json(
        { error: "Forbidden: Only Admin or assigned program staff can manage assessment questions" },
        { status: 403 }
      );
    }

    const { name, order } = await req.json();
    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const category = await prisma.FLNCategory.create({
      data: { name, order: order ?? 0 }
    });

    return NextResponse.json({ success: true, data: category }, { status: 201 });
  } catch (error) {
    console.error("Create FLN category error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
