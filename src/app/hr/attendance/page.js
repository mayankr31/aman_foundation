"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/useAuth";
import { useRouter } from "next/navigation";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import OnLeaveToday from "@/components/OnLeaveToday";
import { SHIFT_LABEL, computeAttendanceMetrics } from "@/lib/attendanceMetrics";
import { formatDate } from "@/lib/date";
import AttendanceLocation from "@/components/AttendanceLocation";
import {
  TASK_TIME_SLOT_CLASSES,
  TASK_TIME_SLOT_LABELS,
  normalizeTaskTimeSlot,
} from "@/lib/taskSlots";
import { isProgramStaffRole } from "@/lib/roles";


function logRecency(log) {
  return [log?.logdate || "", new Date(log?.checkInAt || log?.createdAt || 0).getTime()];
}

function isNewerLog(candidate, current) {
  const [candidateDate, candidateTime] = logRecency(candidate);
  const [currentDate, currentTime] = logRecency(current);
  if (candidateDate !== currentDate) return candidateDate > currentDate;
  return candidateTime > currentTime;
}

export default function HrAttendanceLogs() {
  const router = useRouter();
  const { token, user } = useAuth();
  const canReview = (user?.roleName === "ADMIN" || user?.roleName === "HR" || isProgramStaffRole(user?.roleName));
  
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Task Modal
  const [selectedTaskLog, setSelectedTaskLog] = useState(null);
  const [showTaskModal, setShowTaskModal] = useState(false);

  const fetchAttendance = async () => {
    setIsLoading(true);
    try {
      const attRes = await fetch('/api/attendance', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const attData = await attRes.json();
      if (attRes.ok) {
        setAttendanceLogs(attData.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAttendance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [attendanceFrom, setAttendanceFrom] = useState("");
  const [attendanceTo, setAttendanceTo] = useState("");
  const [attendanceSort, setAttendanceSort] = useState({ key: "login", dir: "desc" });

  const toggleAttendanceSort = (key) => {
    setAttendanceSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "employee" ? "asc" : "desc" }
    );
  };

  const renderSortHeader = (label, key, className = "") => (
    <th className={`py-3 px-4 ${className}`}>
      <button
        type="button"
        onClick={() => toggleAttendanceSort(key)}
        className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider transition-colors hover:text-primary cursor-pointer"
        aria-label={`Sort by ${label}`}
      >
        {label}
        <span className={`text-[11px] ${attendanceSort.key === key ? "text-primary" : "text-on-surface-variant/50"}`}>
          {attendanceSort.key === key ? (attendanceSort.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );



  const handleTaskClick = (log) => {
    setSelectedTaskLog(log);
    setShowTaskModal(true);
  };

  // Group logs by user, keeping each employee's most recent attendance date.
  const groupedAttendance = useMemo(() => {
    const map = new Map();
    attendanceLogs.forEach(log => {
      const existing = map.get(log.userId);
      if (!existing || isNewerLog(log, existing)) {
        map.set(log.userId, log);
      }
    });

    const search = attendanceSearch.trim().toLowerCase();
    const dayKey = (log) =>
      log.logdate || (log.createdAt ? new Date(log.createdAt).toISOString().slice(0, 10) : "");

    const filtered = Array.from(map.values()).filter(log => {
      const name = log.user?.name || log.email || "";
      if (search && !name.toLowerCase().includes(search)) return false;
      const key = dayKey(log);
      if (attendanceFrom && key < attendanceFrom) return false;
      if (attendanceTo && key > attendanceTo) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      let aValue;
      let bValue;
      switch (attendanceSort.key) {
        case "employee":
          aValue = (a.user?.name || a.email || "").toLowerCase();
          bValue = (b.user?.name || b.email || "").toLowerCase();
          break;
        case "status":
          aValue = (a.workstatus || "").toLowerCase();
          bValue = (b.workstatus || "").toLowerCase();
          break;
        case "hours":
          aValue = computeAttendanceMetrics(a)?.workSeconds || 0;
          bValue = computeAttendanceMetrics(b)?.workSeconds || 0;
          break;
        case "login":
        default: {
          aValue = new Date(a.checkInAt || a.createdAt || 0).getTime();
          bValue = new Date(b.checkInAt || b.createdAt || 0).getTime();
          const [aDate, aTime] = logRecency(a);
          const [bDate, bTime] = logRecency(b);
          if (aDate !== bDate) {
            aValue = aDate;
            bValue = bDate;
          } else if (aTime !== bTime) {
            aValue = aTime;
            bValue = bTime;
          }
        }
      }
      const comparison =
        typeof aValue === "number" && typeof bValue === "number"
          ? aValue - bValue
          : String(aValue).localeCompare(String(bValue), undefined, { sensitivity: "base" });
      return attendanceSort.dir === "asc" ? comparison : -comparison;
    });
  }, [attendanceLogs, attendanceSearch, attendanceFrom, attendanceTo, attendanceSort]);

  const { pageItems: pagedAttendance, currentPage, setCurrentPage } = usePagination(groupedAttendance, 10, { pageParam: "page" });

  const renderStatusPill = (status) => {
    let dotColor = "bg-emerald-500 animate-pulse";
    let badgeClass = "bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/30";
    if (status?.toLowerCase() === "no data" || status?.toLowerCase() === "absent") {
      dotColor = "bg-rose-500";
      badgeClass = "bg-rose-50 text-rose-700 border border-rose-100 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900/30";
    } else if (status?.toLowerCase().includes("logged in") || status?.toLowerCase().includes("working") || status?.toLowerCase().includes("check")) {
      dotColor = "bg-blue-500";
      badgeClass = "bg-blue-50 text-blue-700 border border-blue-100 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/30";
    }
    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${badgeClass}`}>
        <span className={`w-2 h-2 rounded-full ${dotColor}`}></span>
        {status || 'Working'}
      </span>
    );
  };

  return (
    <div className={pageContainerClass({ className: "flex-grow flex flex-col overflow-y-auto" })}>
      <Link href="/" className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit">
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">arrow_back</span>
        <span className="text-xs font-bold uppercase tracking-widest font-sans">Back to Dashboard</span>
      </Link>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-primary text-xs uppercase tracking-[0.05em] font-bold mb-2 block font-sans">
            {canReview ? "Administration Module" : "Self Service"}
          </p>
          <h2 className="page-title text-on-surface">
            {canReview ? "Human Resources & Personnel" : "My Attendance"}
          </h2>
        </div>
      </div>

      {canReview && <OnLeaveToday className="mb-6" />}

      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10 min-h-[450px]">
        {isLoading ? (
          <div className="p-10 text-center text-slate-500">Loading attendance data...</div>
        ) : (
          <div>
            <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-3 mb-2">
              <div>
                <h3 className="font-headline font-bold text-xl text-on-surface">
                  {canReview ? "Daily Attendance Ledger" : "My Attendance"}
                </h3>
                <p className="text-xs text-on-surface-variant mt-1">Office hours: {SHIFT_LABEL}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                {canReview && (
                  <input
                    type="search"
                    placeholder="Search employee..."
                    value={attendanceSearch}
                    onChange={(e) => setAttendanceSearch(e.target.value)}
                    className="w-full sm:w-auto px-4 py-2 border rounded-lg focus:outline-none focus:border-primary bg-transparent text-sm text-on-surface"
                    aria-label="Search employees"
                  />
                )}
                <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
                  From date
                  <input
                    type="date"
                    value={attendanceFrom}
                    max={attendanceTo || undefined}
                    onChange={(e) => setAttendanceFrom(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-outline-variant bg-transparent text-sm font-medium normal-case tracking-normal text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
                  To date
                  <input
                    type="date"
                    value={attendanceTo}
                    min={attendanceFrom || undefined}
                    onChange={(e) => setAttendanceTo(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-outline-variant bg-transparent text-sm font-medium normal-case tracking-normal text-on-surface focus:outline-none focus:border-primary"
                  />
                </label>
                {(attendanceFrom || attendanceTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAttendanceFrom("");
                      setAttendanceTo("");
                    }}
                    className="px-3 py-2 rounded-lg border border-outline-variant text-xs font-bold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
                  >
                    Clear dates
                  </button>
                )}
              </div>
            </div>
            <p className="mb-4 text-xs text-on-surface-variant">
              Showing latest record per employee within the selected dates.
            </p>
            
            <div className="space-y-3 md:hidden">
              {pagedAttendance.map((log) => {
                const name = log.user?.name || log.email || "Unknown";
                const initial = name.charAt(0).toUpperCase();
                const metrics = computeAttendanceMetrics(log);
                return (
                  <div
                    key={log.id}
                    data-list-item-key={log.userId}
                    onClick={() => router.push(`/hr/attendance/${log.userId}`)}
                    className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-3.5 shadow-ambient cursor-pointer"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600">
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface break-words">{name}</p>
                          <p className="text-[11px] text-on-surface-variant break-all">{log.email}</p>
                        </div>
                      </div>
                      <div className="shrink-0">{renderStatusPill(log.workstatus)}</div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-surface-container-low/60 p-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Work Hours</p>
                        <p className="mt-1 font-semibold text-on-surface">
                          {metrics?.autoClosed ? "—" : log.workhours || metrics?.workHours || "N/A"}
                        </p>
                        {metrics?.extraSeconds > 0 && (
                          <p className="text-[10px] font-bold text-emerald-600">+{metrics.extraHours} extra</p>
                        )}
                        {metrics?.autoClosed && (
                          <p className="text-[10px] font-semibold text-amber-600">Auto checkout</p>
                        )}
                      </div>
                      <div className="rounded-lg bg-surface-container-low/60 p-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Login Time</p>
                        <p className="mt-1 font-semibold text-on-surface">{log.intimelog || "N/A"}</p>
                      </div>
                      <div className="col-span-2 rounded-lg bg-surface-container-low/60 p-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Daily Tasks</p>
                        {log.taskDetails && log.taskDetails.length > 0 ? (
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handleTaskClick(log);
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[17px]">check_box</span>
                            {log.taskDetails.length} {log.taskDetails.length === 1 ? "task" : "tasks"}
                          </button>
                        ) : (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
                            <span className="material-symbols-outlined text-[17px]">close</span>
                            No tasks
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        router.push(`/hr/attendance/${log.userId}`);
                      }}
                      className="mt-3 w-full rounded-full bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                    >
                      View Details
                    </button>
                  </div>
                );
              })}
              {groupedAttendance.length === 0 && (
                <p className="rounded-xl border border-dashed border-outline-variant/30 py-8 text-center text-sm text-on-surface-variant">
                  No attendance records found.
                </p>
              )}
            </div>

            <div
              className="hidden w-full overflow-x-auto md:block"
              data-list-page-param="page"
              data-list-detail-prefix="/hr/attendance/"
            >
              <table className="mobile-card-table w-full min-w-[820px] table-fixed text-left border-collapse font-sans text-sm">
                <thead>
                  <tr className="border-b border-surface-container text-on-surface-variant font-semibold text-xs uppercase tracking-wider">
                    {renderSortHeader("Employee", "employee", "w-[22%]")}
                    {renderSortHeader("Status", "status", "w-[24%]")}
                    {renderSortHeader("Work Hours", "hours", "w-[13%]")}
                    {renderSortHeader("Login Time", "login", "w-[13%]")}
                    <th className="w-[15%] py-3 px-4">Daily Tasks</th>
                    <th className="w-[13%] py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedAttendance.map((log) => {
                    const name = log.user?.name || log.email || "Unknown";
                    const initial = name.charAt(0).toUpperCase();
                    const metrics = computeAttendanceMetrics(log);
                    
                    return (
                      <tr key={log.id} data-list-item-key={log.userId} onClick={() => router.push(`/hr/attendance/${log.userId}`)} className="border-b border-surface-container last:border-none hover:bg-surface-container-low/50 transition-colors cursor-pointer">
                        <td data-label="" className="py-4 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full flex items-center justify-center bg-blue-100 text-blue-600 font-bold text-sm shrink-0">
                              {initial}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-on-surface text-[13px] break-words">{name}</span>
                              <span className="text-[11px] text-on-surface-variant/70 break-words">{log.email}</span>
                            </div>
                          </div>
                        </td>
                        <td data-label="Status" className="py-4 px-3">{renderStatusPill(log.workstatus)}</td>
                        <td data-label="Work Hours" className="py-4 px-4 text-on-surface font-medium text-xs">
                          <div className="flex flex-col gap-0.5">
                            <span>{metrics?.autoClosed ? "—" : log.workhours || metrics?.workHours || "N/A"}</span>
                            {metrics?.extraSeconds > 0 && (
                              <span className="text-[11px] font-bold text-emerald-600">
                                +{metrics.extraHours} extra
                              </span>
                            )}
                            {metrics?.autoClosed && (
                              <span className="text-[11px] font-semibold text-amber-600">Auto checkout</span>
                            )}
                          </div>
                        </td>
                        <td data-label="Login Time" className="py-4 px-4 text-on-surface text-sm font-semibold">
                          <div className="flex flex-col gap-0.5">
                            <span>{log.intimelog || "N/A"}</span>
                          </div>
                        </td>
                        <td data-label="Daily Tasks" className="py-4 px-4">
                          <div className="flex items-center gap-1.5 text-xs font-medium">
                            {log.taskDetails && log.taskDetails.length > 0 ? (
                              <button onClick={(e) => { e.stopPropagation(); handleTaskClick(log); }} className="flex items-center gap-1 text-blue-600 hover:underline cursor-pointer">
                                <span className="material-symbols-outlined text-[18px]">check_box</span>
                                <span>{log.taskDetails.length} {log.taskDetails.length === 1 ? 'task' : 'tasks'}</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-1 text-slate-400">
                                <span className="material-symbols-outlined text-[18px]">close</span>
                                <span>No tasks</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td data-label="Actions" className="py-4 px-4 text-right">
                          <button 
                            onClick={() => router.push(`/hr/attendance/${log.userId}`)}
                            className="text-blue-600 hover:underline hover:opacity-85 font-bold cursor-pointer"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {groupedAttendance.length === 0 && (
                    <tr>
                      <td colSpan="6" className="py-8 text-center text-on-surface-variant">No attendance records found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={currentPage} totalItems={groupedAttendance.length} itemsPerPage={10} onPageChange={setCurrentPage} />
          </div>
        )}
      </div>

      {/* Task Detail Modal */}
      {showTaskModal && selectedTaskLog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-96 overflow-auto font-sans">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Daily Tasks{selectedTaskLog.logdate ? ` — ${formatDate(selectedTaskLog.logdate)}` : ""}
                </h3>
                <button
                  onClick={() => setShowTaskModal(false)}
                  className="text-gray-400 hover:text-gray-500 cursor-pointer"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <div className="space-y-3">
                {(() => {
                  const checklistItems = selectedTaskLog.taskDetails;
                  
                  if (Array.isArray(checklistItems) && checklistItems.length > 0) {
                    return (
                      <div>
                        <h4 className="font-medium text-gray-700 mb-2">Checklist Items:</h4>
                        <ul className="space-y-2">
                          {checklistItems.map((item, index) => {
                            const isCompleted = item.completed;
                            return (
                              <li key={item.id || index} className="flex items-start gap-1">
                                <span className={`mr-2 material-symbols-outlined text-[20px] shrink-0 ${isCompleted ? 'text-green-500' : 'text-gray-400'}`}>
                                  {isCompleted ? 'check_circle' : 'radio_button_unchecked'}
                                </span>
                                <div className="flex flex-col">
                                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded w-fit mb-1 ${TASK_TIME_SLOT_CLASSES[normalizeTaskTimeSlot(item.timeSlot)]}`}>
                                    {TASK_TIME_SLOT_LABELS[normalizeTaskTimeSlot(item.timeSlot)]}
                                  </span>
                                  <span className={isCompleted ? 'text-gray-600 line-through' : 'text-gray-700'}>
                                    {item.text}
                                  </span>
                                  {item.description && (
                                    <span className="text-xs text-slate-500 mt-0.5">{item.description}</span>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  }
                  return <p className="text-gray-500">No checklist items available</p>;
                })()}

                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Check In</p>
                      <p className="font-bold text-gray-800">{selectedTaskLog.intimelog || 'N/A'}</p>
                      <AttendanceLocation
                        lat={selectedTaskLog.checkInLat}
                        lng={selectedTaskLog.checkInLng}
                        accuracy={selectedTaskLog.checkInAccuracy}
                        className="mt-2"
                      />
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Check Out</p>
                      <p className="font-bold text-gray-800">{selectedTaskLog.outtimelog || 'N/A'}</p>
                      <AttendanceLocation
                        lat={selectedTaskLog.checkOutLat}
                        lng={selectedTaskLog.checkOutLng}
                        accuracy={selectedTaskLog.checkOutAccuracy}
                        className="mt-2"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setShowTaskModal(false)}
                  className="px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
