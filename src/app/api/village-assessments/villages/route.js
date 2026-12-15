import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Canonical village names for participant create/edit dropdowns. Available to
 * any signed-in user because the shared participant modal is also opened by
 * education staff when linking a student's parents. Only names are returned.
 */
export async function GET(req) {
  try {
    const { error } = await authenticateUser(req);
    if (error) return error;

    const rows = await prisma.villageAssessment.findMany({
      select: { villageName: true },
      orderBy: { villageName: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: rows.map((row) => row.villageName),
    });
  } catch (error) {
    console.error("Fetch village options error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
