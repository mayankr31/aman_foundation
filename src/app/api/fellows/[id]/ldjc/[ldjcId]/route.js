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
  LDJC_PHASE,
  LDJC_STATUS,
  getLdjcPhaseQuestionIds,
  mergeLdjcResponses,
} from "@/data/ldjcConstants";
import { getLdjcAccess } from "@/lib/ldjcPermissions";

function isPhaseLocked(record, phase) {
  if (record.status === LDJC_STATUS.LOCKED) return true;
  return phase === LDJC_PHASE.MID_YEAR
    ? Boolean(record.midYearLockedAt)
    : Boolean(record.endYearLockedAt);
}

function isFullyLocked(record) {
  return (
    record.status === LDJC_STATUS.LOCKED ||
    (Boolean(record.midYearLockedAt) && Boolean(record.endYearLockedAt))
  );
}

function isPhaseReviewed(record, phase) {
  const explicit =
    phase === LDJC_PHASE.MID_YEAR
      ? record.midYearReviewedAt
      : record.endYearReviewedAt;
  if (explicit) return true;

  // Legacy records only have a single reviewedAt timestamp.
  const hasPhaseReview = Boolean(
    record.midYearReviewedAt || record.endYearReviewedAt
  );
  return (
    !hasPhaseReview &&
    (Boolean(record.reviewedAt) || record.status === LDJC_STATUS.REVIEWED)
  );
}

function phaseLabel(phase) {
  return phase === LDJC_PHASE.MID_YEAR ? "Mid-Year" : "End-of-Year";
}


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

    // Fully locked records are completely read-only.
    if (isFullyLocked(ldjcRecord)) {
      return NextResponse.json(
        { error: "This LDJC record is fully locked and can no longer be edited" },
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
    const { action, phase, responses, status, portfolioLink } = body;
    const requestedPhase = [LDJC_PHASE.MID_YEAR, LDJC_PHASE.END_YEAR].includes(
      phase
    )
      ? phase
      : null;

    // ── Phase review / contribution ─────────────────────────────────
    if (action === "review") {
      if (!access.canFinalize) {
        return NextResponse.json(
          { error: "Forbidden: Only the reporting manager or assigned program staff can review this LDJC" },
          { status: 403 }
        );
      }
      if (!requestedPhase) {
        return NextResponse.json({ error: "phase is required" }, { status: 400 });
      }
      if (isPhaseLocked(ldjcRecord, requestedPhase)) {
        return NextResponse.json(
          { error: `The ${phaseLabel(requestedPhase)} section is already locked` },
          { status: 403 }
        );
      }

      const now = new Date();
      const phaseQuestionIds = getLdjcPhaseQuestionIds(requestedPhase);
      const hasLockedPhase = [LDJC_PHASE.MID_YEAR, LDJC_PHASE.END_YEAR].some(
        (key) => isPhaseLocked(ldjcRecord, key)
      );
      const update = {
        // Assigned staff may contribute to every field, including goals.
        responses: mergeLdjcResponses(
          ldjcRecord.responses,
          responses,
          phaseQuestionIds
        ),
        reviewedAt: now,
        status: hasLockedPhase
          ? LDJC_STATUS.PARTIALLY_LOCKED
          : LDJC_STATUS.REVIEWED,
      };
      if (portfolioLink !== undefined) {
        update.portfolioLink = portfolioLink;
      }
      if (requestedPhase === LDJC_PHASE.MID_YEAR) {
        update.midYearReviewedAt = now;
      } else {
        update.endYearReviewedAt = now;
      }

      const updated = await prisma.goalSheet.update({
        where: { id: ldjcId },
        data: update,
      });

      const fellowUserId = await getFellowUserId(fellowId);
      await notifyUsers([fellowUserId], {
        type: NOTIFICATION_TYPES.LDJC_REVIEWED,
        title: `${phaseLabel(requestedPhase)} LDJC Reviewed`,
        message: `${user.name || "Your manager"} has reviewed your ${phaseLabel(
          requestedPhase
        ).toLowerCase()} LDJC.`,
        link: `/profile?tab=ldjc`,
        actorId: user.id,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // ── Phase final submit / lock ───────────────────────────────────
    if (action === "finalSubmit") {
      if (!access.canFinalize) {
        return NextResponse.json(
          { error: "Forbidden: Only the reporting manager or assigned program staff can finalize this LDJC" },
          { status: 403 }
        );
      }
      if (!requestedPhase) {
        return NextResponse.json({ error: "phase is required" }, { status: 400 });
      }
      if (isPhaseLocked(ldjcRecord, requestedPhase)) {
        return NextResponse.json(
          { error: `The ${phaseLabel(requestedPhase)} section is already locked` },
          { status: 400 }
        );
      }
      if (!isPhaseReviewed(ldjcRecord, requestedPhase)) {
        return NextResponse.json(
          { error: `Save a ${phaseLabel(requestedPhase)} review before final submission` },
          { status: 400 }
        );
      }
      if (
        requestedPhase === LDJC_PHASE.END_YEAR &&
        !isPhaseLocked(ldjcRecord, LDJC_PHASE.MID_YEAR)
      ) {
        return NextResponse.json(
          { error: "Complete and lock the Mid-Year section first" },
          { status: 400 }
        );
      }

      const now = new Date();
      const phaseQuestionIds = getLdjcPhaseQuestionIds(requestedPhase);
      const update = {
        responses: mergeLdjcResponses(
          ldjcRecord.responses,
          responses,
          phaseQuestionIds
        ),
      };
      if (portfolioLink !== undefined) {
        update.portfolioLink = portfolioLink;
      }

      if (requestedPhase === LDJC_PHASE.MID_YEAR) {
        update.midYearLockedAt = now;
        update.midYearLockedById = user.id;
        update.status = LDJC_STATUS.PARTIALLY_LOCKED;
      } else {
        update.endYearLockedAt = now;
        update.endYearLockedById = user.id;
        update.lockedAt = now;
        update.lockedById = user.id;
        update.status = LDJC_STATUS.LOCKED;
      }

      const updated = await prisma.goalSheet.update({
        where: { id: ldjcId },
        data: update,
      });

      const fellowUserId = await getFellowUserId(fellowId);
      await notifyUsers([fellowUserId], {
        type: NOTIFICATION_TYPES.LDJC_FINALIZED,
        title: `${phaseLabel(requestedPhase)} LDJC Locked`,
        message: `${user.name || "Your manager"} has completed and locked the ${phaseLabel(
          requestedPhase
        ).toLowerCase()} LDJC section.`,
        link: `/profile?tab=ldjc`,
        actorId: user.id,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // ── Regular save (fellow draft/submit or staff edit) ────────────
    const openPhases = [LDJC_PHASE.MID_YEAR, LDJC_PHASE.END_YEAR].filter(
      (key) => !isPhaseLocked(ldjcRecord, key)
    );
    if (!openPhases.length) {
      return NextResponse.json(
        { error: "This LDJC record is fully locked and can no longer be edited" },
        { status: 403 }
      );
    }

    const openQuestionIds = openPhases.flatMap((key) =>
      getLdjcPhaseQuestionIds(key)
    );
    const isManagerActor = access.canFinalize && !access.isOwner;
    const allowedQuestionIds = access.isAdmin || isManagerActor
      ? openQuestionIds
      : openQuestionIds.filter((id) =>
          LDJC_FELLOW_QUESTION_IDS.includes(id)
        );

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
    if (access.isOwner && !access.canFinalize) {
      // Any fellow save invalidates the review for the still-open phases.
      for (const openPhase of openPhases) {
        if (openPhase === LDJC_PHASE.MID_YEAR) {
          updateData.midYearReviewedAt = null;
        } else {
          updateData.endYearReviewedAt = null;
        }
      }
      updateData.reviewedAt = null;
      nextStatus =
        status === LDJC_STATUS.SUBMITTED
          ? LDJC_STATUS.SUBMITTED
          : LDJC_STATUS.DRAFT;
    } else if (
      status !== undefined &&
      [
        LDJC_STATUS.DRAFT,
        LDJC_STATUS.SUBMITTED,
        LDJC_STATUS.REVIEWED,
        LDJC_STATUS.PARTIALLY_LOCKED,
      ].includes(status)
    ) {
      nextStatus = status;
    }
    updateData.status = nextStatus;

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
