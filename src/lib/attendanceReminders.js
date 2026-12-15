import { prisma } from "@/lib/prisma";
import { getISTDateKey, istDayStart, istDayEnd } from "@/lib/time";
import { isWorkingDay, SHIFT_START_LABEL, SHIFT_END_LABEL } from "@/lib/attendanceMetrics";
import { sendPushToUsers } from "@/lib/push";

const IST_OFFSET_MS = 330 * 60 * 1000;

export function getISTParts(now = new Date()) {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  return {
    dateKey: getISTDateKey(now),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

async function getSubscribedActiveUsers() {
  return prisma.user.findMany({
    where: {
      status: "ACTIVE",
      pushSubscriptions: { some: {} },
    },
    select: { id: true },
  });
}

async function getApprovedLeaveUserIds(dateKey) {
  const dayStart = istDayStart(dateKey);
  const dayEnd = istDayEnd(dateKey);
  if (!dayStart || !dayEnd) return new Set();

  const leaves = await prisma.leave.findMany({
    where: {
      status: "APPROVED",
      startDate: { lte: dayEnd },
      OR: [
        { endDate: { gte: dayStart } },
        { endDate: null, startDate: { gte: dayStart } },
      ],
    },
    select: { userId: true },
  });
  return new Set(leaves.map((leave) => leave.userId));
}

export async function sendAttendanceReminders(kind, now = new Date()) {
  const dateKey = getISTDateKey(now);

  const users = await getSubscribedActiveUsers();
  if (!users.length) {
    return { kind, dateKey, recipients: 0, sent: 0, failed: 0 };
  }

  const logs = await prisma.attendanceLog.findMany({
    where: { logdate: dateKey },
    select: { userId: true, intimelog: true, outtimelog: true },
  });
  const logsByUser = new Map();
  for (const log of logs) {
    if (!logsByUser.has(log.userId)) logsByUser.set(log.userId, []);
    logsByUser.get(log.userId).push(log);
  }

  let targetIds;
  if (kind === "checkin") {
    const onLeave = await getApprovedLeaveUserIds(dateKey);
    targetIds = users
      .map((user) => user.id)
      .filter((userId) => {
        if (onLeave.has(userId)) return false;
        const userLogs = logsByUser.get(userId) || [];
        return !userLogs.some((log) => log.intimelog);
      });
  } else if (kind === "checkout") {
    targetIds = users
      .map((user) => user.id)
      .filter((userId) => {
        const userLogs = logsByUser.get(userId) || [];
        return userLogs.some((log) => log.intimelog) && !userLogs.some((log) => log.outtimelog);
      });
  } else {
    throw new Error("Reminder kind must be 'checkin' or 'checkout'");
  }

  const isCheckIn = kind === "checkin";
  const result = await sendPushToUsers(targetIds, {
    title: isCheckIn ? "Time to check in" : "Time to check out",
    body: isCheckIn
      ? `Please check in for your shift (${SHIFT_START_LABEL} - ${SHIFT_END_LABEL}).`
      : `Don't forget to check out before ending your shift (${SHIFT_END_LABEL}).`,
    url: "/",
    tag: `attendance-${kind}-${dateKey}`,
  });

  return { kind, dateKey, recipients: targetIds.length, ...result };
}

/**
 * Called by the lightweight server-side minute timer (and safe to call
 * repeatedly). Sends check-in reminders at 9:00 AM IST and check-out reminders
 * at 5:00 PM IST on working days (Monday-Saturday), once per day.
 */
export async function runAttendanceReminderTick(now = new Date()) {
  const { dateKey, hour, minute } = getISTParts(now);
  if (hour !== 9 && hour !== 17) return null;
  if (minute >= 5) return null;
  if (!isWorkingDay(dateKey)) return null;

  const kind = hour === 9 ? "checkin" : "checkout";
  if (!globalThis.__attendanceReminderSent) globalThis.__attendanceReminderSent = new Set();
  const key = `${dateKey}:${kind}`;
  if (globalThis.__attendanceReminderSent.has(key)) return null;

  globalThis.__attendanceReminderSent.add(key);
  return sendAttendanceReminders(kind, now);
}
