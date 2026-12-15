import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { canAccessSchool } from "@/lib/scope";

async function resolveSchoolId(id) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) return id;
  const name = decodeURIComponent(id).replace(/-/g, " ");
  const school = await prisma.school.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  return school ? school.id : null;
}

export async function GET(req, context) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { id } = await context.params;
    const schoolId = await resolveSchoolId(id);

    if (!schoolId) {
      return NextResponse.json({ error: "School not found" }, { status: 404 });
    }

    if (!(await canAccessSchool(user, schoolId))) {
      return NextResponse.json({ error: "Forbidden: You are not assigned to this school" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const yearParam = searchParams.get("year");
    if (monthParam !== null && yearParam !== null) {
      const month = parseInt(monthParam, 10);
      const year = parseInt(yearParam, 10);
      if (isNaN(month) || isNaN(year) || month < 1 || month > 12) {
        return NextResponse.json({ error: "Invalid month or year" }, { status: 400 });
      }

      const startOfMonth = new Date(year, month - 1, 1, 0, 0, 0, 0);
      const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);
      const logs = await prisma.studentAttendanceDayLog.findMany({
        where: {
          date: { gte: startOfMonth, lte: endOfMonth },
          log: { student: { schoolId } }
        },
        select: { date: true, status: true }
      });

      const dailyStats = {};
      logs.forEach((log) => {
        const dateStr = `${log.date.getFullYear()}-${String(log.date.getMonth() + 1).padStart(2, "0")}-${String(log.date.getDate()).padStart(2, "0")}`;
        if (!dailyStats[dateStr]) dailyStats[dateStr] = { total: 0, present: 0 };
        dailyStats[dateStr].total += 1;
        if (log.status === "Present" || log.status === "Late" || log.status === "Excused") {
          dailyStats[dateStr].present += 1;
        }
      });

      const calendarData = Object.keys(dailyStats).map((date) => ({
        date,
        present: dailyStats[date].present,
        total: dailyStats[date].total,
        percentage: dailyStats[date].total > 0
          ? Math.round((dailyStats[date].present / dailyStats[date].total) * 100)
          : 0
      }));

      return NextResponse.json({ success: true, data: calendarData });
    }

    const dateStr = searchParams.get("date");
    if (!dateStr) {
      return NextResponse.json({ error: "Date is required" }, { status: 400 });
    }

    const [y, m, d] = dateStr.split('-');
    const startOfDay = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10), 0, 0, 0, 0);
    const endOfDay = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10), 23, 59, 59, 999);
    
    if (isNaN(startOfDay.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    const logs = await prisma.studentAttendanceDayLog.findMany({
      where: {
        date: { gte: startOfDay, lte: endOfDay },
        log: {
          student: {
            schoolId
          }
        }
      },
      include: {
        log: {
          select: { studentId: true }
        }
      }
    });

    const studentStatuses = logs.map(l => ({
      studentId: l.log.studentId,
      status: l.status
    }));

    const [learningAssessments, homework] = await Promise.all([
      prisma.learningAssessment.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay }, schoolId },
        select: { studentId: true, canRead: true }
      }),
      prisma.studentHomework.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay }, schoolId },
        select: { studentId: true, homeworkStatus: true }
      })
    ]);

    return NextResponse.json({
      success: true,
      data: studentStatuses,
      learningAssessments,
      homework
    });
  } catch (error) {
    console.error("Fetch attendance error:", error);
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
    const schoolId = await resolveSchoolId(id);

    if (!schoolId) {
      return NextResponse.json({ error: "School not found" }, { status: 404 });
    }

    if (!(await canAccessSchool(user, schoolId))) {
      return NextResponse.json({ error: "Forbidden: You are not assigned to this school" }, { status: 403 });
    }

    const body = await req.json();
    const { date, studentStatuses, learningAssessments, homework } = body;
    // studentStatuses: Array<{ studentId: string, status: string }>
    // learningAssessments (optional): Array<{ studentId: string, canRead: boolean }>
    // homework (optional): Array<{ studentId: string, status: string }>

    if (!date || !studentStatuses || !Array.isArray(studentStatuses)) {
      return NextResponse.json({ error: "Date and studentStatuses array are required" }, { status: 400 });
    }

    const [y, m, d] = date.split('-');
    const startOfDay = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10), 0, 0, 0, 0);
    const endOfDay = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10), 23, 59, 59, 999);

    if (isNaN(startOfDay.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }
    
    // Format month as "Jan 2026"
    const monthStr = startOfDay.toLocaleString('en-US', { month: 'short', year: 'numeric' });

    await prisma.$transaction(async (tx) => {
      for (const { studentId, status } of studentStatuses) {
        // Find or create StudentAttendanceLog for the month
        let log = await tx.studentAttendanceLog.findFirst({
          where: { studentId, month: monthStr }
        });

        if (!log) {
          log = await tx.studentAttendanceLog.create({
            data: {
              studentId,
              month: monthStr,
              present: 0,
              total: 0,
              percentage: 0
            }
          });
        }

        const existingDayLog = await tx.studentAttendanceDayLog.findFirst({
          where: {
            logId: log.id,
            date: { gte: startOfDay, lte: endOfDay }
          }
        });

        if (existingDayLog) {
          if (existingDayLog.status !== status) {
            await tx.studentAttendanceDayLog.update({
              where: { id: existingDayLog.id },
              data: { status }
            });
          }
        } else {
          await tx.studentAttendanceDayLog.create({
            data: {
              logId: log.id,
              date: startOfDay,
              status
            }
          });
        }

        // Recompute month log
        const allDays = await tx.studentAttendanceDayLog.findMany({
          where: { logId: log.id }
        });
        const total = allDays.length;
        const present = allDays.filter(d => d.status === "Present" || d.status === "Late").length;
        const percentage = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;

        await tx.studentAttendanceLog.update({
          where: { id: log.id },
          data: { present, total, percentage }
        });

        // Recompute overall student attendance
        const allLogs = await tx.studentAttendanceLog.findMany({
          where: { studentId }
        });
        const overallTotal = allLogs.reduce((acc, curr) => acc + curr.total, 0);
        const overallPresent = allLogs.reduce((acc, curr) => acc + curr.present, 0);
        const overallPercentage = overallTotal > 0 ? parseFloat(((overallPresent / overallTotal) * 100).toFixed(2)) : 0;

        await tx.student.update({
          where: { id: studentId },
          data: { attendance: overallPercentage }
        });
      }

      if (learningAssessments && Array.isArray(learningAssessments)) {
        for (const { studentId, canRead } of learningAssessments) {
          const existing = await tx.learningAssessment.findFirst({
            where: { studentId, date: { gte: startOfDay, lte: endOfDay } }
          });
          if (existing) {
            if (existing.canRead !== canRead) {
              await tx.learningAssessment.update({
                where: { id: existing.id },
                data: { canRead }
              });
            }
          } else {
            await tx.learningAssessment.create({
              data: { studentId, schoolId, date: startOfDay, canRead }
            });
          }
        }
      }

      if (homework && Array.isArray(homework)) {
        for (const { studentId, status: hwStatus } of homework) {
          const existing = await tx.studentHomework.findFirst({
            where: { studentId, date: { gte: startOfDay, lte: endOfDay } }
          });
          if (existing) {
            if (existing.homeworkStatus !== hwStatus) {
              await tx.studentHomework.update({
                where: { id: existing.id },
                data: { homeworkStatus: hwStatus }
              });
            }
          } else {
            await tx.studentHomework.create({
              data: { studentId, schoolId, date: startOfDay, homeworkStatus: hwStatus }
            });
          }
        }
      }
    });

    return NextResponse.json({ success: true, message: "Attendance marked successfully" });
  } catch (error) {
    console.error("Bulk attendance error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
