import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { canManageAssessmentTemplates } from "@/lib/assessmentTemplates";

export async function PUT(req, context) {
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

    const { subjectId } = await context.params;
    const { name, options, order, archived } = await req.json();

    const existing = await prisma.SubjectAssessmentTemplate.findUnique({ where: { id: subjectId } });
    if (!existing) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    // Restoring an archived subject is restricted to admins, matching archive.
    if (archived !== undefined && user.role.name !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 });
    }

    const updated = await prisma.SubjectAssessmentTemplate.update({
      where: { id: subjectId },
      data: {
        name: name ?? existing.name,
        options: options ?? existing.options,
        order: order !== undefined ? order : existing.order,
        ...(archived !== undefined ? { archived: Boolean(archived) } : {})
      }
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update subject template error:", error);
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

    const { subjectId } = await context.params;

    const existing = await prisma.SubjectAssessmentTemplate.findUnique({ where: { id: subjectId } });
    if (!existing) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    // Subjects already used in assessments cannot be hard-deleted because the
    // responses reference them. Archive instead so new forms stop offering it
    // while all historical assessment data stays intact.
    await prisma.SubjectAssessmentTemplate.update({
      where: { id: subjectId },
      data: { archived: true }
    });

    return NextResponse.json({ success: true, archived: true, message: "Subject archived successfully" });
  } catch (error) {
    console.error("Archive subject template error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
