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

    const { searchParams } = new URL(req.url);
    const includeArchived = searchParams.get("includeArchived") === "1";

    const subjects = await prisma.SubjectAssessmentTemplate.findMany({
      where: includeArchived ? {} : { archived: false },
      orderBy: { order: "asc" }
    });

    return NextResponse.json({ success: true, data: subjects });
  } catch (error) {
    console.error("Fetch subject templates error:", error);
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

    const { name, options, order } = await req.json();
    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const subject = await prisma.SubjectAssessmentTemplate.create({
      data: {
        name,
        options: options || [],
        order: order ?? 0
      }
    });

    return NextResponse.json({ success: true, data: subject }, { status: 201 });
  } catch (error) {
    console.error("Create subject template error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
