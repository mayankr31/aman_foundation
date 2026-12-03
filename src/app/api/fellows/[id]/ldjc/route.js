import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import {
  getDefaultLdjcResponses,
  LDJC_FELLOW_QUESTION_IDS,
  LDJC_MANAGER_QUESTION_IDS,
  LDJC_STATUS,
  mergeLdjcResponses,
} from "@/data/ldjcConstants";
import {
  notifyUsers,
  getReviewerUserIdsForFellow,
  NOTIFICATION_TYPES,
} from "@/lib/notifications";
import { checkPermission } from "@/lib/permissions";
import { getLdjcAccess } from "@/lib/ldjcPermissions";

async function resolveFellowId(id) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) return id;

  const name = decodeURIComponent(id).replace(/-/g, " ");
  const fellow = await prisma.fellow.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  return fellow ? fellow.id : null;
}

export async function GET(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const fellowId = await resolveFellowId(id);
    if (!fellowId) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const ldjcRecords = await prisma.goalSheet.findMany({
      where: { fellowId },
      orderBy: { date: "desc" },
    });

    return NextResponse.json({ success: true, data: ldjcRecords });
  } catch (err) {
    console.error("Fetch LDJC records error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const fellowId = await resolveFellowId(id);
    if (!fellowId) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const fellow = await prisma.fellow.findUnique({
      where: { id: fellowId },
      select: {
        id: true,
        name: true,
        userId: true,
        user: { select: { managerId: true } },
      },
    });
    if (!fellow) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const access = await getLdjcAccess(user, fellow);
    if (!access.canContribute) {
      return NextResponse.json(
        { error: "Forbidden: You cannot create LDJC entries for this fellow" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { date, responses, status, portfolioLink } = body;

    if (!date) {
      return NextResponse.json({ error: "Date is required" }, { status: 400 });
    }

    const nextStatus =
      status === LDJC_STATUS.SUBMITTED
        ? LDJC_STATUS.SUBMITTED
        : LDJC_STATUS.DRAFT;

    // A fellow may only write their own sections; managers and Admin may
    // create the whole draft.
    const allowedQuestionIds = access.canFinalize
      ? [...LDJC_FELLOW_QUESTION_IDS, ...LDJC_MANAGER_QUESTION_IDS]
      : LDJC_FELLOW_QUESTION_IDS;
    const mergedResponses = mergeLdjcResponses(
      getDefaultLdjcResponses(),
      responses,
      allowedQuestionIds
    );

    const ldjcRecord = await prisma.goalSheet.create({
      data: {
        fellowId,
        date: new Date(date),
        status: nextStatus,
        portfolioLink: portfolioLink || null,
        responses: mergedResponses,
      },
    });

    // Notify reviewers only when the fellow submits their own LDJC.
    if (access.isOwner && nextStatus === LDJC_STATUS.SUBMITTED) {
      const reviewers = await getReviewerUserIdsForFellow(fellowId);
      await notifyUsers(reviewers, {
        type: NOTIFICATION_TYPES.LDJC_SUBMITTED,
        title: "LDJC Submitted",
        message: `${fellow.name || "A fellow"} has submitted their LDJC. It's time for review.`,
        link: `/education/fellows/${fellowId}?tab=ldjc`,
        actorId: user.id,
      });
    }

    return NextResponse.json({ success: true, data: ldjcRecord }, { status: 201 });
  } catch (err) {
    console.error("Create LDJC error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
