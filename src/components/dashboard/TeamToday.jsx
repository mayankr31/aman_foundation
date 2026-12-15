"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { formatDate } from "@/lib/date";
import { formatRoleLabel } from "@/lib/roles";
import Avatar from "@/components/ui/Avatar";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";

const SECTION_FILTERS = [
  { key: "all", label: "All" },
  { key: "birthdays", label: "Birthdays" },
  { key: "upcoming", label: "Upcoming" },
  { key: "leave", label: "On Leave" },
];

function formatBirthdayDate(dateKey) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}

function Initial({ name, avatar, tone = "teal" }) {
  const initial = (name || "?").charAt(0).toUpperCase();
  const classes =
    tone === "amber"
      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
      : "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300";
  return (
    <div className={`w-9 h-9 rounded-full overflow-hidden flex items-center justify-center font-bold text-sm shrink-0 ${classes}`}>
      <Avatar src={avatar} name={name} fallback={initial} />
    </div>
  );
}

function ListSearch({ value, onChange, placeholder, id }) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-56">
      <span className="material-symbols-outlined pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[16px] text-slate-400">
        search
      </span>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-8 w-full rounded-lg border border-outline-variant/30 bg-transparent pl-7 pr-2 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none"
      />
    </div>
  );
}

export default function TeamToday() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sectionFilter, setSectionFilter] = useState("all");
  const [birthdaySearch, setBirthdaySearch] = useState("");
  const [leaveSearch, setLeaveSearch] = useState("");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    fetch("/api/dashboard/team-today", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) setData(json.data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const upcomingDays = data?.upcomingBirthdayDays || 30;

  const filteredBirthdays = useMemo(() => {
    const term = birthdaySearch.trim().toLowerCase();
    return (data?.birthdays || []).filter((person) => {
      if (!term) return true;
      return `${person.name || ""} ${formatRoleLabel(person.role)} ${person.department || ""}`
        .toLowerCase()
        .includes(term);
    });
  }, [data, birthdaySearch]);

  const filteredUpcoming = useMemo(() => {
    const term = birthdaySearch.trim().toLowerCase();
    return (data?.upcomingBirthdays || []).filter((person) => {
      if (!term) return true;
      return `${person.name || ""} ${formatRoleLabel(person.role)} ${person.department || ""}`
        .toLowerCase()
        .includes(term);
    });
  }, [data, birthdaySearch]);

  const filteredLeave = useMemo(() => {
    const term = leaveSearch.trim().toLowerCase();
    return (data?.onLeave || []).filter((leave) => {
      if (!term) return true;
      const haystack = `${leave.user?.name || ""} ${formatRoleLabel(leave.user?.role)} ${(leave.leaveTypes || []).join(" ")}`;
      return haystack.toLowerCase().includes(term);
    });
  }, [data, leaveSearch]);

  const birthdaysPager = usePagination(filteredBirthdays, 4, { pageParam: "team-birthdays-today" });
  const upcomingPager = usePagination(filteredUpcoming, 5, { pageParam: "team-upcoming-birthdays" });
  const leavePager = usePagination(filteredLeave, 5, { pageParam: "team-leave" });

  if (loading || !data) return null;

  const showBirthdaysCard = sectionFilter !== "leave";
  const showTodayList = sectionFilter === "all" || sectionFilter === "birthdays";
  const showUpcomingList = sectionFilter === "all" || sectionFilter === "upcoming";
  const showLeaveCard = sectionFilter === "all" || sectionFilter === "leave";

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-on-surface tracking-tight">Today at Aman Foundation</h2>
          <p className="mt-1 text-xs text-on-surface-variant">{formatDate(data?.date || new Date())}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SECTION_FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setSectionFilter(option.key)}
              aria-pressed={sectionFilter === option.key}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                sectionFilter === option.key
                  ? "bg-primary text-white"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-4 ${showBirthdaysCard && showLeaveCard ? "lg:grid-cols-2" : ""}`}>
        {showBirthdaysCard && (
          <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-ambient sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-500">cake</span>
                <h3 className="font-bold text-on-surface">Birthdays</h3>
              </div>
              <span className="rounded-full border border-amber-100 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                {filteredBirthdays.length} today · {filteredUpcoming.length} upcoming
              </span>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2">
              <ListSearch
                id="birthday-search"
                value={birthdaySearch}
                onChange={(value) => {
                  setBirthdaySearch(value);
                  birthdaysPager.setCurrentPage(1);
                  upcomingPager.setCurrentPage(1);
                }}
                placeholder="Search birthdays by name"
              />
              {birthdaySearch && (
                <button
                  type="button"
                  onClick={() => {
                    setBirthdaySearch("");
                    birthdaysPager.setCurrentPage(1);
                    upcomingPager.setCurrentPage(1);
                  }}
                  className="cursor-pointer text-[11px] font-bold text-primary hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {showTodayList && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Today</p>
                  <span className="text-[11px] font-bold text-slate-500">{filteredBirthdays.length}</span>
                </div>
                {filteredBirthdays.length === 0 ? (
                  <p className="py-2 text-xs text-on-surface-variant">
                    {birthdaySearch ? "No birthdays match your search." : "No birthdays today."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {birthdaysPager.pageItems.map((person) => (
                      <div key={person.id} className="flex items-center gap-3 rounded-lg border border-amber-100/70 bg-amber-50/60 px-3 py-2.5 dark:border-amber-900/20 dark:bg-amber-900/10">
                        <Initial name={person.name} avatar={person.avatar} tone="amber" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-on-surface">{person.name}</p>
                          <p className="truncate text-[11px] text-on-surface-variant">
                            {formatRoleLabel(person.role)}
                            {person.department ? ` · ${person.department}` : ""}
                          </p>
                        </div>
                        <span className="text-lg" aria-hidden="true">🎂</span>
                      </div>
                    ))}
                  </div>
                )}
                <Pagination
                  currentPage={birthdaysPager.currentPage}
                  totalItems={filteredBirthdays.length}
                  itemsPerPage={4}
                  onPageChange={birthdaysPager.setCurrentPage}
                  className="-mx-4 sm:-mx-5"
                />
              </div>
            )}

            {showTodayList && showUpcomingList && <div className="my-3 h-px bg-outline-variant/20" />}

            {showUpcomingList && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Upcoming · next {upcomingDays} days
                  </p>
                  <span className="text-[11px] font-bold text-slate-500">{filteredUpcoming.length}</span>
                </div>
                {filteredUpcoming.length === 0 ? (
                  <p className="py-2 text-xs text-on-surface-variant">
                    {birthdaySearch ? "No upcoming birthdays match your search." : "No upcoming birthdays."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {upcomingPager.pageItems.map((person) => (
                      <div key={person.id} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                        <Initial name={person.name} avatar={person.avatar} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-on-surface">{person.name}</p>
                          <p className="truncate text-[11px] text-on-surface-variant">
                            {formatRoleLabel(person.role)}
                            {person.department ? ` · ${person.department}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                            {formatBirthdayDate(person.dateKey)}
                          </p>
                          <p className="text-[11px] text-on-surface-variant">
                            {person.daysUntil === 1 ? "Tomorrow" : `in ${person.daysUntil} days`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Pagination
                  currentPage={upcomingPager.currentPage}
                  totalItems={filteredUpcoming.length}
                  itemsPerPage={5}
                  onPageChange={upcomingPager.setCurrentPage}
                  className="-mx-4 sm:-mx-5"
                />
              </div>
            )}
          </div>
        )}

        {showLeaveCard && (
          <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-ambient sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-teal-600">event_busy</span>
                <h3 className="font-bold text-on-surface">On Leave Today</h3>
              </div>
              <span className="rounded-full border border-teal-100 bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700">
                {filteredLeave.length}
              </span>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2">
              <ListSearch
                id="leave-search"
                value={leaveSearch}
                onChange={(value) => {
                  setLeaveSearch(value);
                  leavePager.setCurrentPage(1);
                }}
                placeholder="Search people on leave"
              />
              {leaveSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setLeaveSearch("");
                    leavePager.setCurrentPage(1);
                  }}
                  className="cursor-pointer text-[11px] font-bold text-primary hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {filteredLeave.length === 0 ? (
              <p className="py-3 text-xs text-on-surface-variant">
                {leaveSearch ? "No one matches your search." : "No one is on leave today."}
              </p>
            ) : (
              <div className="space-y-2">
                {leavePager.pageItems.map((leave) => (
                  <div key={leave.id} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <Initial name={leave.user?.name} avatar={leave.user?.avatar} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-on-surface">{leave.user?.name || "Employee"}</p>
                      <p className="truncate text-[11px] text-on-surface-variant">
                        {formatRoleLabel(leave.user?.role)}
                        {leave.leaveTypes?.length ? ` · ${leave.leaveTypes.join(", ")}` : ""}
                      </p>
                    </div>
                    <span className="material-symbols-outlined text-slate-300" aria-hidden="true">beach_access</span>
                  </div>
                ))}
              </div>
            )}
            <Pagination
              currentPage={leavePager.currentPage}
              totalItems={filteredLeave.length}
              itemsPerPage={5}
              onPageChange={leavePager.setCurrentPage}
              className="-mx-4 sm:-mx-5"
            />
          </div>
        )}
      </div>
    </section>
  );
}
