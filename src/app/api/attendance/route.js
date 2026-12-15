import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { getAncestorUserIds, getHierarchyScopedUserIds } from "@/lib/hierarchy";
import { todayOwnTaskWhere } from "@/lib/tasks";
import {
  formatISTTime,
  formatWorkHours,
  getISTDateKey,
  istDayEnd,
} from "@/lib/time";
import { parseLegacyTime } from "@/lib/attendanceMetrics";
import { accrueCompOffForWorkedDate } from "@/lib/compOff";
import { getAdminUserIds, notifyUsers, NOTIFICATION_TYPES } from "@/lib/notifications";

export const dynamic = "force-dynamic";

const CHECK_IN_TYPE = NOTIFICATION_TYPES.ATTENDANCE_CHECK_IN || "ATTENDANCE_CHECK_IN";
const CHECK_OUT_TYPE = NOTIFICATION_TYPES.ATTENDANCE_CHECK_OUT || "ATTENDANCE_CHECK_OUT";

async function getAttendanceReviewerUserIds(userId) {
  const [ancestors, admins, hrReviewers] = await Promise.all([
    getAncestorUserIds(userId),
    getAdminUserIds(),
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        role: { name: { in: ["HR", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"] } },
      },
      select: { id: true },
    }),
  ]);

  // Nearest reporting manager first, then HR and admin reviewers.
  return [
    ...new Set([
      ...(ancestors.length ? [ancestors[0]] : []),
      ...hrReviewers.map((reviewer) => reviewer.id),
      ...admins,
    ]),
  ];
}

async function notifyAttendance(user, action, logdate, timeLabel) {
  try {
    const recipients = await getAttendanceReviewerUserIds(user.id);
    if (!recipients.length) return;
    const isCheckIn = action === "CHECK_IN";
    await notifyUsers(recipients, {
      type: isCheckIn ? CHECK_IN_TYPE : CHECK_OUT_TYPE,
      title: isCheckIn ? "Employee Checked In" : "Employee Checked Out",
      message: `${user.name || user.email || "An employee"} checked ${
        isCheckIn ? "in" : "out"
      } at ${timeLabel || "—"}${logdate ? ` on ${logdate}` : ""}.`,
      link: "/hr/attendance",
      actorId: user.id,
      dedupeKey: `attendance-${isCheckIn ? "check-in" : "check-out"}:${user.id}:${logdate || "day"}`,
    });
  } catch (notificationError) {
    console.error("Attendance notification error:", notificationError);
  }
}

function dateKeyOf(value) {
  if (!value) return null;
  return getISTDateKey(new Date(value));
}

function parseFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function sanitizeLatitude(value) {
  const number = parseFiniteNumber(value);
  return number !== null && number >= -90 && number <= 90 ? number : null;
}

function sanitizeLongitude(value) {
  const number = parseFiniteNumber(value);
  return number !== null && number >= -180 && number <= 180 ? number : null;
}

function sanitizeAccuracy(value) {
  const number = parseFiniteNumber(value);
  return number !== null && number >= 0 ? number : null;
}

function sanitizeSelfieUrl(value) {
  if (typeof value !== "string") return null;
  const url = value.trim();
  return /^\/(?:api\/)?uploads\/attendance-selfies\/[A-Za-z0-9._-]+$/.test(url) ? url : null;
}

function validateLocation(latValue, lngValue, accuracyValue, label) {
  const lat = sanitizeLatitude(latValue);
  const lng = sanitizeLongitude(lngValue);
  const accuracy = sanitizeAccuracy(accuracyValue);

  if (lat === null || lng === null) {
    return { error: `${label} location is required. Turn on location/GPS and try again.` };
  }
  if (accuracy === null) {
    return { error: `${label} location accuracy could not be verified. Turn on location/GPS and try again.` };
  }

  return { lat, lng, accuracy };
}

async function closeStaleShifts(userIds = null) {
  if (Array.isArray(userIds) && userIds.length === 0) return;
  const today = getISTDateKey();
  const stale = await prisma.attendanceLog.findMany({
    where: {
      ...(Array.isArray(userIds) ? { userId: { in: userIds } } : {}),
      intimelog: { not: null },
      outtimelog: null,
      logdate: { not: null, lt: today },
    },
  });

  for (const log of stale) {
    const dayEnd = istDayEnd(log.logdate);
    const checkInAt = log.checkInAt
      ? new Date(log.checkInAt)
      : parseLegacyTime(log.intimelog, log.logdate);
    if (!dayEnd) continue;
    const workSeconds = checkInAt
      ? Math.max(0, Math.floor((dayEnd.getTime() - checkInAt.getTime()) / 1000))
      : null;
    await prisma.attendanceLog.update({
      where: { id: log.id },
      data: {
        checkOutAt: dayEnd,
        outtimelog: formatISTTime(dayEnd),
        workSeconds,
        workhours: workSeconds != null ? formatWorkHours(workSeconds) : log.workhours,
        workstatus: "Auto checked out at midnight",
      },
    });
  }
}

export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    // Self attendance is separate from the HR attendance-log permission. A
    // user without the HR page permission can still fetch their own log/draft.
    const canViewTeam = await checkPermission(user, "dashboard", "attendance", "READ");
    const { searchParams } = new URL(req.url);
    const selfOnly = searchParams.get("self") === "1";

    let where = {};
    if (selfOnly) {
      where = { userId: user.id };
    } else if (user.role.name === "ADMIN" || user.role.name === "HR") {
      where = {};
    } else if (canViewTeam) {
      const scoped = (await getHierarchyScopedUserIds(user, { includeSelf: true })) || [user.id];
      where = { userId: { in: scoped } };
    } else {
      where = { userId: user.id };
    }

    const scopedUserIds = where.userId?.in || (where.userId ? [where.userId] : null);
    await closeStaleShifts(scopedUserIds);

    const logs = await prisma.attendanceLog.findMany({
      where,
      include: {
        user: {
          select: {
            name: true,
            email: true,
            department: true,
            role: { select: { name: true, displayName: true, rank: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const includeDrafts = searchParams.get("includeDrafts") === "1";

    // Lesson-plan drafts are only returned to their owner when explicitly
    // requested (the attendance modal). Management ledgers only show real
    // check-in records.
    const visibleLogs = includeDrafts
      ? logs.filter((log) => log.userId === user.id || !!log.intimelog)
      : logs.filter((log) => !!log.intimelog);

    const userIds = [...new Set(visibleLogs.map((log) => log.userId))];
    const tasks = userIds.length
      ? await prisma.task.findMany({
          where: { assigneeId: { in: userIds } },
          select: {
            id: true,
            assigneeId: true,
            title: true,
            description: true,
            plannedDate: true,
            deadline: true,
            status: true,
            completionDate: true,
            timeSlot: true,
          },
        })
      : [];

    const tasksByUserAndDate = {};
    for (const task of tasks) {
      const keys = new Set([dateKeyOf(task.plannedDate), dateKeyOf(task.deadline)].filter(Boolean));
      for (const key of keys) {
        const mapKey = `${task.assigneeId}_${key}`;
        if (!tasksByUserAndDate[mapKey]) tasksByUserAndDate[mapKey] = [];
        if (!tasksByUserAndDate[mapKey].some((t) => t.id === task.id)) {
          tasksByUserAndDate[mapKey].push(task);
        }
      }
    }

    const logsWithTasks = visibleLogs.map((log) => {
      const dateKey = log.logdate;
      const dayTasks = dateKey ? tasksByUserAndDate[`${log.userId}_${dateKey}`] || [] : [];
      return {
        ...log,
        taskDetails: dayTasks.map((t) => ({
          id: t.id,
          text: t.title,
          description: t.description,
          completed: t.status === "Completed",
          completionDate: t.completionDate,
          timeSlot: t.timeSlot,
        })),
      };
    });

    return NextResponse.json({ success: true, data: logsWithTasks });
  } catch (error) {
    console.error("Fetch attendance error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "self-attendance", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for self attendance" }, { status: 403 });
    }

    const body = await req.json();
    const today = getISTDateKey();
    const logdate = body.logdate && /^\d{4}-\d{2}-\d{2}$/.test(body.logdate) ? body.logdate : today;

    if (logdate !== today) {
      return NextResponse.json({ error: "Check-in is only allowed for today's IST date" }, { status: 400 });
    }

    const existing = await prisma.attendanceLog.findFirst({
      where: { userId: user.id, logdate },
    });
    if (existing?.intimelog) {
      return NextResponse.json({ success: true, data: existing });
    }

    // Every role must plan at least one task for the current day before
    // checking in. Carry-forward tasks from previous days do not count.
    const taskCount = await prisma.task.count({ where: todayOwnTaskWhere(user.id, today) });
    if (taskCount === 0) {
      return NextResponse.json(
        { error: "Add at least one task for today before checking in." },
        { status: 400 }
      );
    }

    // Fellows must record lesson-plan notes before checking in on a teaching day.
    const isFellow = user.role.name === "FELLOW";
    const isTeachingDay =
      typeof body.isTeachingDay === "boolean"
        ? body.isTeachingDay
        : existing?.isTeachingDay !== false;
    if (isFellow && isTeachingDay) {
      const lessonPlan = String(body.lessonPlanText ?? existing?.lessonPlanText ?? "").trim();
      if (!lessonPlan) {
        return NextResponse.json(
          { error: "Add lesson plan notes before checking in on a teaching day." },
          { status: 400 }
        );
      }
    }

    const location = validateLocation(
      body.checkInLat,
      body.checkInLng,
      body.checkInAccuracy,
      "Check-in"
    );
    if (location.error) {
      return NextResponse.json({ error: location.error }, { status: 400 });
    }

    const now = new Date();
    const logData = {
      email: user.email,
      logdate,
      intimelog: body.intimelog || formatISTTime(now),
      outtimelog: null,
      workhours: null,
      workstatus: body.workstatus || `Logged in at ${formatISTTime(now)}`,
      ef1: body.ef1 ?? existing?.ef1,
      ef2: body.ef2 ?? existing?.ef2,
      logininfo: body.logininfo,
      checkInLat: location.lat,
      checkInLng: location.lng,
      checkInAccuracy: location.accuracy,
      checkInSelfie: sanitizeSelfieUrl(body.checkInSelfie),
      lessonPlanText: body.lessonPlanText ?? existing?.lessonPlanText,
      isTeachingDay:
        typeof body.isTeachingDay === "boolean"
          ? body.isTeachingDay
          : existing?.isTeachingDay ?? null,
      checkInAt: now,
    };

    // A lesson plan may already have created a draft row for today.
    const log = existing
      ? await prisma.attendanceLog.update({ where: { id: existing.id }, data: logData })
      : await prisma.attendanceLog.create({ data: { userId: user.id, ...logData } });

    // Working a weekly off or public holiday earns one comp-off credit. This
    // must never block a check-in, so failures are only logged.
    try {
      await accrueCompOffForWorkedDate({ userId: user.id, dateKey: logdate });
    } catch (compOffError) {
      console.error("Comp-off accrual error:", compOffError);
    }

    await notifyAttendance(user, "CHECK_IN", logdate, log.intimelog || formatISTTime(now));

    return NextResponse.json({ success: true, data: log });
  } catch (error) {
    console.error("Create attendance error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "self-attendance", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for self attendance" }, { status: 403 });
    }

    const body = await req.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "Attendance log id is required" }, { status: 400 });
    }

    const existingLog = await prisma.attendanceLog.findUnique({ where: { id } });
    if (!existingLog) {
      return NextResponse.json({ error: "Attendance log not found" }, { status: 404 });
    }

    if (existingLog.userId !== user.id && user.role.name !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden: You can only update your own attendance" }, { status: 403 });
    }

    const isCheckout = body.checkout === true || body.outtimelog != null;
    const needsLocation = isCheckout && !existingLog.outtimelog;
    let checkoutLocation = null;

    if (needsLocation) {
      checkoutLocation = validateLocation(
        body.checkOutLat,
        body.checkOutLng,
        body.checkOutAccuracy,
        "Check-out"
      );
      if (checkoutLocation.error) {
        return NextResponse.json({ error: checkoutLocation.error }, { status: 400 });
      }
    }

    const hasCheckOutPayload =
      needsLocation ||
      body.checkOutLat !== undefined ||
      body.checkOutLng !== undefined ||
      body.checkOutAccuracy !== undefined;
    const data = {
      ...(body.lessonPlanText !== undefined && { lessonPlanText: body.lessonPlanText }),
      ...(typeof body.isTeachingDay === "boolean" && { isTeachingDay: body.isTeachingDay }),
      ...(body.ef1 !== undefined && { ef1: body.ef1 }),
      ...(body.ef2 !== undefined && { ef2: body.ef2 }),
      ...(body.logoutinfo !== undefined && { logoutinfo: body.logoutinfo }),
      ...(body.checkInSelfie !== undefined && {
        checkInSelfie: sanitizeSelfieUrl(body.checkInSelfie),
      }),
      ...(body.checkOutSelfie !== undefined && {
        checkOutSelfie: sanitizeSelfieUrl(body.checkOutSelfie),
      }),
      ...(hasCheckOutPayload && {
        checkOutLat: checkoutLocation ? checkoutLocation.lat : sanitizeLatitude(body.checkOutLat),
        checkOutLng: checkoutLocation ? checkoutLocation.lng : sanitizeLongitude(body.checkOutLng),
        checkOutAccuracy: checkoutLocation
          ? checkoutLocation.accuracy
          : sanitizeAccuracy(body.checkOutAccuracy),
      }),
    };

    if (isCheckout && !existingLog.outtimelog) {
      const now = new Date();
      const checkInAt = existingLog.checkInAt
        ? new Date(existingLog.checkInAt)
        : parseLegacyTime(existingLog.intimelog, existingLog.logdate);
      const workSeconds = checkInAt
        ? Math.max(0, Math.floor((now.getTime() - checkInAt.getTime()) / 1000))
        : 0;

      data.checkOutAt = now;
      data.outtimelog = body.outtimelog || formatISTTime(now);
      data.workSeconds = workSeconds;
      data.workhours = formatWorkHours(workSeconds);
      data.workstatus = body.workstatus || "Checked out";
    }

    const log = await prisma.attendanceLog.update({ where: { id }, data });

    if (isCheckout && !existingLog.outtimelog) {
      await notifyAttendance(user, "CHECK_OUT", log.logdate, log.outtimelog);
    }

    return NextResponse.json({ success: true, data: log });
  } catch (error) {
    console.error("Update attendance error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
