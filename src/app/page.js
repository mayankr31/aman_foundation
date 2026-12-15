"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import AttendanceModal from "@/components/AttendanceModal";
import HolidayBanner from "@/components/dashboard/HolidayBanner";
import AttendanceTimer from "@/components/AttendanceTimer";
import { getISTDateKey } from "@/lib/time";
import SectionCard from "@/components/dashboard/SectionCard";
import TaskAnalytics from "@/components/dashboard/TaskAnalytics";
import TeamToday from "@/components/dashboard/TeamToday";
import { getDashboardSections } from "@/lib/dashboardSections";

export default function Dashboard() {
  const { user, token, can } = useAuth();
  const [dashboardConfig, setDashboardConfig] = useState({ source: "default", kpiKeys: null, linkKeys: null });
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [todayAttendance, setTodayAttendance] = useState(null);

  const role = user?.roleName;
  const userId = user?.id;

  const fetchTodayAttendance = useCallback(async () => {
    if (!token || !userId) return null;

    try {
      const res = await fetch("/api/attendance?self=1", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;

      const json = await res.json();
      const today = getISTDateKey();
      return (
        (json.data || []).find(
          (entry) => entry.userId === userId && entry.logdate === today
        ) || null
      );
    } catch (err) {
      console.error("Failed to load today's attendance:", err);
      return null;
    }
  }, [token, userId]);

  const loadTodayAttendance = useCallback(async () => {
    const log = await fetchTodayAttendance();
    setTodayAttendance(log);
  }, [fetchTodayAttendance]);

  useEffect(() => {
    if (!role) return;
    let cancelled = false;

    fetchTodayAttendance().then((log) => {
      if (!cancelled) setTodayAttendance(log);
    });

    // Refresh on the next IST day so yesterday's timer/log does not linger.
    const interval = setInterval(() => {
      fetchTodayAttendance().then((log) => {
        if (!cancelled) setTodayAttendance(log);
      });
    }, 60000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [role, fetchTodayAttendance]);

  const attendanceLabel = !todayAttendance?.intimelog
    ? "Check In"
    : !todayAttendance?.outtimelog
      ? "Check Out"
      : "Shift Completed";
  const attendanceIcon = !todayAttendance?.intimelog
    ? "login"
    : !todayAttendance?.outtimelog
      ? "logout"
      : "check_circle";

  const attendanceButtonClass = !todayAttendance?.intimelog
    ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20 hover:shadow-emerald-700/30"
    : !todayAttendance?.outtimelog
      ? "bg-red-600 hover:bg-red-700 shadow-red-600/20 hover:shadow-red-700/30"
      : "bg-slate-600 hover:bg-slate-700 shadow-slate-600/20 hover:shadow-slate-700/30";

  const closeAttendanceModal = () => {
    setIsAttendanceModalOpen(false);
    loadTodayAttendance();
  };

  useEffect(() => {
    if (!token || !role) return;

    let cancelled = false;

    // Only the quick-link selection is served by the dashboard config now;
    // KPIs live on the Education and Livelihood hubs.
    fetch("/api/dashboard/config", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled || !json.success) return;
        setDashboardConfig(json.data);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Dashboard config load error:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [token, role]);

  const sections = role ? getDashboardSections(role, can, dashboardConfig.linkKeys) : [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 pb-24 sm:space-y-6 sm:p-6 md:p-10">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="page-title text-on-surface">
            Dashboard
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            {user?.name ? `Welcome back, ${user.name}` : "Overview of your programs and impact"}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {role && todayAttendance?.intimelog && (
            <AttendanceTimer log={todayAttendance} compact />
          )}
          {role && can("self-attendance", "WRITE") && (
            <button
              onClick={() => setIsAttendanceModalOpen(true)}
              className={`px-4 py-2 rounded-full text-white text-sm font-semibold shadow-[0_8px_24px_rgba(15,23,42,0.12)] transition-all flex items-center gap-2 cursor-pointer ${attendanceButtonClass}`}
            >
              <span className="material-symbols-outlined text-lg">{attendanceIcon}</span>
              {attendanceLabel}
            </button>
          )}
        </div>
      </div>

      <HolidayBanner />

      <TaskAnalytics />

      <TeamToday />

      {/* Quick Links */}
      {sections.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
                apps
              </span>
              <h2 className="text-base font-bold tracking-tight text-on-surface">Quick Links</h2>
              <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-bold text-on-surface-variant">
                {sections.length} {sections.length === 1 ? "section" : "sections"}
              </span>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Jump to a module
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {sections.map((section) => (
              <SectionCard key={section.id} section={section} />
            ))}
          </div>
        </section>
      )}

      <AttendanceModal
        isOpen={isAttendanceModalOpen}
        onClose={closeAttendanceModal}
        onStatusChange={setTodayAttendance}
      />
    </div>
  );
}
