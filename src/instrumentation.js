/**
 * Lightweight in-process scheduler for employee check-in / check-out Web Push
 * reminders (9:00 AM and 5:00 PM IST, Monday-Saturday).
 *
 * Works on long-running Node servers (next start / Docker). For serverless
 * deployments, schedule an external cron to call
 * /api/push/attendance-reminders?type=checkin and ?type=checkout instead.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.DISABLE_ATTENDANCE_REMINDERS === "true") return;
  if (globalThis.__attendanceReminderTimer) return;

  let reminderModule = null;
  const tick = async () => {
    try {
      if (!reminderModule) reminderModule = await import("./lib/attendanceReminders");
      await reminderModule.runAttendanceReminderTick();
    } catch (error) {
      console.error("Attendance reminder tick failed:", error);
    }
  };

  const timer = setInterval(tick, 60 * 1000);
  if (typeof timer.unref === "function") timer.unref();
  globalThis.__attendanceReminderTimer = timer;

  const initial = setTimeout(tick, 5000);
  if (typeof initial.unref === "function") initial.unref();
}
