import { NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import { authenticateUser } from "../../../lib/auth";
import { getFellowIdByUserId } from "../../../lib/scope";
import { getAncestorUserIds, getHierarchyScopedUserIds } from "../../../lib/hierarchy";
import { checkPermission } from "@/lib/permissions";
import {
  notifyUsers,
  getAdminUserIds,
  getProgramStaffForFellow,
  NOTIFICATION_TYPES,
} from "@/lib/notifications";
import {
  addDays,
  daysInclusive,
  ensureLeaveConfigs,
  parseDateOnly,
  typeKeyFromName,
  validateLeaveQuota,
} from "@/lib/leaves";
import { isProgramStaffRole } from "@/lib/roles";

const REASON_MAX_CHARS = 300;
const REASON_MAX_WORDS = 50;

function reasonLimitError(reason) {
  const text = String(reason ?? "").trim();
  if (text.length > REASON_MAX_CHARS) {
    return `Leave reason must be ${REASON_MAX_CHARS} characters or fewer`;
  }
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  if (words > REASON_MAX_WORDS) {
    return `Leave reason must be ${REASON_MAX_WORDS} words or fewer`;
  }
  return null;
}


export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "leaves", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for leaves" }, { status: 403 });
    }

    // Only Admin/HR roles can see all leaves. PROGRAM_MANAGER sees their team's + own. Others (like FELLOW) see only their own.
    let where;
    if (["ADMIN", "HR", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"].includes(user.role?.name)) {
      where = undefined;
    } else if (isProgramStaffRole(user?.role?.name)) {
      const team = (await getHierarchyScopedUserIds(user, { includeSelf: true })) || [user.id];
      where = { userId: { in: team.length ? team : [user.id] } };
    } else {
      where = { userId: user.id };
    }

    const leaves = await prisma.leave.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, role: { select: { name: true, displayName: true, rank: true } }, leavesTaken: true, leavesRemaining: true } },
        compOffCredit: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: leaves });
  } catch (error) {
    console.error("GET leaves error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "leaves", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for leaves" }, { status: 403 });
    }

    const body = await req.json();
    const { type, dates, reason } = body;
    const reasonError = reasonLimitError(reason);
    if (reasonError) {
      return NextResponse.json({ error: reasonError }, { status: 400 });
    }
    const configs = await ensureLeaveConfigs();
    const leaveTypeKey = body.leaveTypeKey || typeKeyFromName(type, configs);
    const config = configs.find((c) => c.key === leaveTypeKey);
    if (!config) {
      return NextResponse.json({ error: "Please select a valid leave type" }, { status: 400 });
    }
    if (!config.active) {
      return NextResponse.json({ error: "This leave type is no longer available" }, { status: 400 });
    }

    const startDate = parseDateOnly(body.startDate || body.singleDate || dates);
    const endDate = parseDateOnly(body.endDate || body.singleDate || dates) || startDate;
    if (!startDate || !endDate || endDate < startDate) {
      return NextResponse.json({ error: "Please select valid leave dates" }, { status: 400 });
    }

    const holidayName = String(body.holidayName || "").trim();
    if (config.holidayNameRequired && !holidayName) {
      return NextResponse.json({ error: "Enter the name of the approved holiday" }, { status: 400 });
    }

    const days = daysInclusive(startDate, endDate);
    let compOffWorkedDate = null;
    let compOffCreditId = null;
    let policyFlags = [];

    if (leaveTypeKey === "COMP_OFF") {
      compOffWorkedDate = parseDateOnly(body.compOffWorkedDate);
      if (!compOffWorkedDate) {
        return NextResponse.json({ error: "Select the date you worked on a non-working day" }, { status: 400 });
      }

      // Comp-off is earned only by working a weekly off (Sunday) or a public
      // holiday. The credit itself is created when attendance is checked in.
      const workedDateKey = compOffWorkedDate.toISOString().slice(0, 10);
      const isWeeklyOff = compOffWorkedDate.getUTCDay() === 0;
      const publicHoliday = isWeeklyOff
        ? null
        : await prisma.holiday.findFirst({
            where: { dateKey: workedDateKey, active: true, type: "PUBLIC" },
            select: { id: true },
          });
      if (!isWeeklyOff && !publicHoliday) {
        return NextResponse.json(
          { error: "Comp-off can only be claimed for a Sunday or public holiday you worked." },
          { status: 400 }
        );
      }

      if (compOffWorkedDate >= startDate) {
        return NextResponse.json({ error: "The comp-off leave date must be after the worked date" }, { status: 400 });
      }
      const expiry = addDays(compOffWorkedDate, Number(config.validityDays || 90));
      if (startDate > expiry) {
        return NextResponse.json(
          { error: `Compensatory leave must be availed within ${Number(config.validityDays || 90)} days of the worked date` },
          { status: 400 }
        );
      }

      const existingCredit = await prisma.compOffCredit.findUnique({
        where: { userId_workedDate: { userId: user.id, workedDate: compOffWorkedDate } },
      });
      if (!existingCredit) {
        return NextResponse.json(
          {
            error:
              "No comp-off credit found for that day. Comp-off is granted automatically when you check in on a Sunday or public holiday.",
          },
          { status: 400 }
        );
      }
      if (new Date(existingCredit.expiresAt) < new Date()) {
        return NextResponse.json({ error: "This comp-off credit has expired" }, { status: 400 });
      }
      if (existingCredit.status !== "Available") {
        return NextResponse.json({ error: "This comp-off has already been used or reserved" }, { status: 400 });
      }
      if (Number(existingCredit.days) < days) {
        return NextResponse.json({ error: "Requested days exceed the available comp-off credit" }, { status: 400 });
      }

      const credit = await prisma.compOffCredit.update({
        where: { id: existingCredit.id },
        data: { status: "Reserved" },
      });
      compOffCreditId = credit.id;
    } else {
      const validation = await validateLeaveQuota({ userId: user.id, leaveTypeKey, startDate, endDate });
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }
      policyFlags = validation.warnings || [];
    }

    const medicalCertificateRequired = policyFlags.includes("MEDICAL_CERTIFICATE_REQUIRED");
    const leave = await prisma.leave.create({
      data: {
        userId: user.id,
        type: config.name,
        leaveTypeKey,
        startDate,
        endDate,
        days,
        dates: body.dates || `${startDate.toISOString().slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}`,
        reason,
        holidayName: holidayName || null,
        compOffWorkedDate,
        compOffCreditId,
        medicalCertificateRequired,
        policyFlags,
        status: "PENDING",
      },
      include: { compOffCredit: true },
    });

    // Fellows notify the program staff who manage them plus admins. Every other
    // role (PROGRAM_MANAGER and the new program roles) notifies admins only for now.
    let recipients;
    const [admins, managers] = await Promise.all([
      getAdminUserIds(),
      getAncestorUserIds(user.id),
    ]);
    if (user.role?.name === "FELLOW") {
      const fellowId = await getFellowIdByUserId(user.id);
      const programStaff = await getProgramStaffForFellow(fellowId);
      recipients = [...programStaff, ...managers, ...admins];
    } else {
      recipients = [...managers, ...admins];
    }

    const certificateNote = medicalCertificateRequired ? " A medical certificate is required at the office." : "";
    await notifyUsers(recipients, {
      type: NOTIFICATION_TYPES.LEAVE_REQUESTED,
      title: "New Leave Request",
      message: `${user.name || "A staff member"} has requested ${config.name} for approval.${certificateNote}`,
      link: `/hr/leaves`,
      actorId: user.id,
      dedupeKey: `leave-request:${leave.id}`,
    });

    return NextResponse.json({ success: true, data: leave }, { status: 201 });
  } catch (error) {
    console.error("POST leave error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
