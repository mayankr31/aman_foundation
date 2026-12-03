import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import {
  notifyUsers,
  getReviewerUserIdsForFellow,
  getFellowUserId,
  NOTIFICATION_TYPES,
} from "@/lib/notifications";
import { checkPermission } from "@/lib/permissions";
import {
  LDJC_FELLOW_QUESTION_IDS,
  LDJC_MANAGER_QUESTION_IDS,
  LDJC_STATUS,
  mergeLdjcResponses,
} from "@/data/ldjcConstants";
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

    const { id, ldjcId } = await context.params;
    const fellowId = await resolveFellowId(id);
    if (!fellowId) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const ldjcRecord = await prisma.goalSheet.findFirst({
      where: { id: ldjcId, fellowId },
    });

    if (!ldjcRecord) {
      return NextResponse.json({ error: "LDJC not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: ldjcRecord });
  } catch (err) {
    console.error("Fetch LDJC error:", err);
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

    const { id, ldjcId } = await context.params;
    const fellowId = await resolveFellowId(id);
    if (!fellowId) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const ldjcRecord = await prisma.goalSheet.findFirst({
      where: { id: ldjcId, fellowId },
    });

    if (!ldjcRecord) {
      return NextResponse.json({ error: "LDJC not found" }, { status: 404 });
    }

    // Locked conversations are completely read-only.
    if (ldjcRecord.status === LDJC_STATUS.LOCKED) {
      return NextResponse.json(
        { error: "This LDJC conversation is locked and can no longer be edited" },
        { status: 403 }
      );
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
        { error: "Forbidden: You cannot modify this LDJC" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { action, responses, status, portfolioLink } = body;

    // ── Manager review / contribution ───────────────────────────────
    if (action === "review") {
      if (!access.canFinalize) {
        return NextResponse.json(
          { error: "Forbidden: Only the reporting manager or assigned program staff can review this LDJC" },
          { status: 403 }
        );
      }

      const reviewAllowedIds = access.isAdmin
        ? [...LDJC_FELLOW_QUESTION_IDS, ...LDJC_MANAGER_QUESTION_IDS]
        : LDJC_MANAGER_QUESTION_IDS;
      const updated = await prisma.goalSheet.update({
        where: { id: ldjcId },
        data: {
          responses: mergeLdjcResponses(
            ldjcRecord.responses,
            responses,
            reviewAllowedIds
          ),
          status: LDJC_STATUS.REVIEWED,
          reviewedAt: new Date(),
        },
      });

      const fellowUserId = await getFellowUserId(fellowId);
      await notifyUsers([fellowUserId], {
        type: NOTIFICATION_TYPES.LDJC_REVIEWED,
        title: "LDJC Reviewed",
        message: `${user.name || "Your manager"} has reviewed your LDJC.`,
        link: `/profile?tab=ldjc`,
        actorId: user.id,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // ── Final submit / end conversation ─────────────────────────────
    if (action === "finalSubmit") {
      if (!access.canFinalize) {
        return NextResponse.json(
          { error: "Forbidden: Only the reporting manager or assigned program staff can finalize this LDJC" },
          { status: 403 }
        );
      }
      if (ldjcRecord.status !== LDJC_STATUS.REVIEWED && !ldjcRecord.reviewedAt) {
        return NextResponse.json(
          { error: "Please save a manager review before final submission" },
          { status: 400 }
        );
      }

      const finalAllowedIds = access.isAdmin
        ? [...LDJC_FELLOW_QUESTION_IDS, ...LDJC_MANAGER_QUESTION_IDS]
        : LDJC_MANAGER_QUESTION_IDS;
      const updated = await prisma.goalSheet.update({
        where: { id: ldjcId },
        data: {
          responses: mergeLdjcResponses(
            ldjcRecord.responses,
            responses,
            finalAllowedIds
          ),
          status: LDJC_STATUS.LOCKED,
          lockedAt: new Date(),
          lockedById: user.id,
        },
      });

      const fellowUserId = await getFellowUserId(fellowId);
      await notifyUsers([fellowUserId], {
        type: NOTIFICATION_TYPES.LDJC_FINALIZED,
        title: "LDJC Conversation Locked",
        message: `${user.name || "Your manager"} has completed and locked your LDJC conversation.`,
        link: `/profile?tab=ldjc`,
        actorId: user.id,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // ── Regular save (fellow draft/submit or manager edit) ──────────
    const isManagerActor =
      access.canFinalize && !access.isOwner;
    const allowedQuestionIds = access.isAdmin
      ? [...LDJC_FELLOW_QUESTION_IDS, ...LDJC_MANAGER_QUESTION_IDS]
      : isManagerActor
        ? LDJC_MANAGER_QUESTION_IDS
        : LDJC_FELLOW_QUESTION_IDS;

    const updateData = {};
    if (responses !== undefined) {
      updateData.responses = mergeLdjcResponses(
        ldjcRecord.responses,
        responses,
        allowedQuestionIds
      );
    }
    if (portfolioLink !== undefined) {
      updateData.portfolioLink = portfolioLink;
    }

    let nextStatus = ldjcRecord.status;
    if (status !== undefined) {
      if (access.isOwner && !access.canFinalize) {
        nextStatus =
          status === LDJC_STATUS.SUBMITTED
            ? LDJC_STATUS.SUBMITTED
            : LDJC_STATUS.DRAFT;
      } else if ([LDJC_STATUS.DRAFT, LDJC_STATUS.SUBMITTED, LDJC_STATUS.REVIEWED].includes(status)) {
        nextStatus = status;
      }
    } else if (access.isOwner && !access.canFinalize && ldjcRecord.status === LDJC_STATUS.REVIEWED) {
      // The fellow edited after a review — the manager needs to review again.
      nextStatus = LDJC_STATUS.SUBMITTED;
    }
    updateData.status = nextStatus;
    if (
      access.isOwner &&
      !access.canFinalize &&
      nextStatus !== LDJC_STATUS.REVIEWED
    ) {
      // Any fellow edit invalidates the previous manager review.
      updateData.reviewedAt = null;
    }

    const updated = await prisma.goalSheet.update({
      where: { id: ldjcId },
      data: updateData,
    });

    // Notify reviewers when the fellow submits or updates their own LDJC.
    if (access.isOwner && nextStatus === LDJC_STATUS.SUBMITTED) {
      const reviewers = await getReviewerUserIdsForFellow(fellowId);
      await notifyUsers(reviewers, {
        type: NOTIFICATION_TYPES.LDJC_SUBMITTED,
        title: "LDJC Updated",
        message: `${fellow.name || "A fellow"} has updated their LDJC. It's time for review.`,
        link: `/education/fellows/${fellowId}?tab=ldjc`,
        actorId: user.id,
      });
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    console.error("Update LDJC error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;
    if (user.role?.name !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only the Executive Director can delete records" },
        { status: 403 }
      );
    }


    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id, ldjcId } = await context.params;
    const fellowId = await resolveFellowId(id);
    if (!fellowId) {
      return NextResponse.json({ error: "Fellow not found" }, { status: 404 });
    }

    const fellow = await prisma.fellow.findUnique({ where: { id: fellowId } });

    if (user.role.name !== "ADMIN" && user.id !== fellow?.userId) {
      return NextResponse.json(
        { error: "Forbidden: You cannot delete LDJC entries for this fellow" },
        { status: 403 }
      );
    }

    await prisma.goalSheet.delete({
      where: { id: ldjcId },
    });

    return NextResponse.json({ success: true, message: "LDJC deleted successfully" });
  } catch (err) {
    console.error("Delete LDJC error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
