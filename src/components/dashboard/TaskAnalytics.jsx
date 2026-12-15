"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { getISTDateKey } from "@/lib/time";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";

const STATUS_COLORS = {
  Pending: "#f59e0b",
  "In Progress": "#3b82f6",
  Completed: "#10b981",
  Blocked: "#ef4444",
  Cancelled: "#94a3b8",
};

const PRIORITY_COLORS = {
  Low: "#94a3b8",
  Medium: "#3b82f6",
  High: "#f59e0b",
  Urgent: "#ef4444",
};

const STATUS_BADGE = {
  Pending: "bg-amber-100 text-amber-800",
  "In Progress": "bg-blue-100 text-blue-800",
  Completed: "bg-emerald-100 text-emerald-800",
  Blocked: "bg-rose-100 text-rose-800",
  Cancelled: "bg-slate-200 text-slate-600",
};

const STATUS_DOT = {
  Pending: "bg-amber-500",
  "In Progress": "bg-blue-500",
  Completed: "bg-emerald-500",
  Blocked: "bg-rose-500",
  Cancelled: "bg-slate-400",
};

function isIncompleteStatus(status) {
  return status !== "Completed" && status !== "Cancelled";
}

const STATUS_OPTIONS = ["Pending", "In Progress", "Completed", "Blocked", "Cancelled"];
const PRIORITY_OPTIONS = ["Urgent", "High", "Medium", "Low"];

// Readable, evenly spaced integer y-axis ticks (0 .. top).
function niceTicks(maxValue, count = 4) {
  const safeMax = Math.max(1, Math.ceil(maxValue || 0));
  const rawStep = safeMax / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep || 1));
  const residual = rawStep / magnitude;
  const step = Math.max(1, Math.round((residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10) * magnitude));
  const top = Math.ceil(safeMax / step) * step;
  const ticks = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return ticks;
}

function formatShortDateKey(dateKey) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function EmptyRow({ message }) {
  return <p className="py-6 text-center text-xs text-slate-500">{message}</p>;
}

const PRIORITY_BADGE = {
  Low: "bg-slate-100 text-slate-700",
  Medium: "bg-blue-100 text-blue-800",
  High: "bg-amber-100 text-amber-800",
  Urgent: "bg-rose-100 text-rose-800",
};

function DonutChart({ data, colors, emptyLabel = "No data yet." }) {
  const [active, setActive] = useState(null);
  const entries = Object.entries(data || {}).filter(([, value]) => value > 0);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const segments = entries.map(([label, value]) => {
    const length = total ? (value / total) * circumference : 0;
    const segment = { label, value, length, offset };
    offset += length;
    return segment;
  });

  if (!entries.length) {
    return <p className="text-xs text-slate-500 text-center py-8">{emptyLabel}</p>;
  }

  const activeEntry = active ? entries.find(([label]) => label === active) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="18" />
          {segments.map((segment) => (
            <circle
              key={segment.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={colors[segment.label] || "#64748b"}
              strokeWidth={active === segment.label ? "22" : "18"}
              strokeDasharray={`${segment.length} ${circumference - segment.length}`}
              strokeDashoffset={-segment.offset}
              strokeLinecap="butt"
              className="transition-all duration-200 cursor-pointer"
              onMouseEnter={() => setActive(segment.label)}
              onMouseLeave={() => setActive(null)}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-black text-slate-900 dark:text-white">
            {activeEntry ? activeEntry[1] : total}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
            {activeEntry ? activeEntry[0] : "Total"}
          </span>
        </div>
      </div>
      <div className="flex-1 w-full space-y-2">
        {entries.map(([label, value]) => {
          const percent = total ? Math.round((value / total) * 100) : 0;
          return (
            <button
              key={label}
              type="button"
              onMouseEnter={() => setActive(label)}
              onMouseLeave={() => setActive(null)}
              className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                active === label ? "bg-slate-100 dark:bg-slate-800" : ""
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: colors[label] || "#64748b" }} />
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-1">{label}</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{value}</span>
              <span className="w-9 text-right text-[11px] text-slate-500">{percent}%</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TrendChart({ trend }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const [visible, setVisible] = useState({ assigned: true, completed: true });
  const series = trend || [];
  const max = Math.max(1, ...series.map((item) => Math.max(item.assigned, item.completed)));
  const ticks = niceTicks(max);
  const axisMax = ticks[ticks.length - 1] || 1;
  const yPct = (value) => 100 - (Math.max(0, value) / axisMax) * 100;
  const xPct = (index) => ((index + 0.5) / Math.max(1, series.length)) * 100;
  const lineFor = (key) =>
    series.map((item, index) => `${xPct(index)},${yPct(item[key])}`).join(" ");
  const active = activeIndex != null ? series[activeIndex] : null;

  const labelStep = Math.max(1, Math.ceil(series.length / 6));
  const labelIndices = [];
  for (let index = 0; index < series.length; index += labelStep) labelIndices.push(index);
  if (series.length && !labelIndices.includes(series.length - 1)) {
    labelIndices.push(series.length - 1);
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Tasks
        </span>
        {[
          { key: "assigned", label: "Assigned", color: "#3b82f6" },
          { key: "completed", label: "Completed", color: "#10b981" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setVisible((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
            className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold transition-opacity cursor-pointer ${
              visible[item.key] ? "text-slate-600 dark:text-slate-300" : "text-slate-400 opacity-50"
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.label}
          </button>
        ))}
        {active && (
          <span className="ml-auto text-[11px] font-bold text-slate-500">
            {formatShortDateKey(active.date)}: {active.assigned} assigned · {active.completed} completed
          </span>
        )}
      </div>

      <div className="flex flex-1 gap-2">
        <div className="flex w-7 shrink-0 flex-col justify-between text-right text-[10px] font-semibold leading-none text-slate-500 tabular-nums sm:text-[11px]">
          {ticks
            .slice()
            .reverse()
            .map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
        </div>
        <div className="relative min-h-40 min-w-0 flex-1 sm:min-h-48">
          {ticks.map((tick) => (
            <span
              key={`grid-${tick}`}
              className="absolute inset-x-0 border-t border-slate-200 dark:border-slate-700/70"
              style={{ top: `${yPct(tick)}%` }}
            />
          ))}
          <span className="absolute inset-x-0 bottom-0 border-t-2 border-slate-300 dark:border-slate-600" />
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {visible.assigned && (
              <polyline
                fill="none"
                stroke="#3b82f6"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                points={lineFor("assigned")}
              />
            )}
            {visible.completed && (
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                points={lineFor("completed")}
              />
            )}
          </svg>

          {series.map((item, index) => (
            <button
              key={`hit-${item.date}`}
              type="button"
              aria-label={`${formatShortDateKey(item.date)}: ${item.assigned} assigned, ${item.completed} completed`}
              className="absolute inset-y-0 cursor-pointer border-0 bg-transparent p-0 focus:outline-none"
              style={{
                left: `${(index / Math.max(1, series.length)) * 100}%`,
                width: `${100 / Math.max(1, series.length)}%`,
              }}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
              onClick={() => setActiveIndex((current) => (current === index ? null : index))}
            />
          ))}

          {activeIndex != null && (
            <span
              className="pointer-events-none absolute inset-y-0 border-l border-dashed border-slate-400"
              style={{ left: `${xPct(activeIndex)}%` }}
            />
          )}

          {series.map((item, index) => (
            <span key={`dots-${item.date}`} className="pointer-events-none">
              {visible.assigned && (
                <span
                  className={`absolute rounded-full bg-blue-500 ${activeIndex === index ? "h-2.5 w-2.5" : "h-1.5 w-1.5"}`}
                  style={{
                    left: `${xPct(index)}%`,
                    top: `${yPct(item.assigned)}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                />
              )}
              {visible.completed && (
                <span
                  className={`absolute rounded-full bg-emerald-500 ${activeIndex === index ? "h-2.5 w-2.5" : "h-1.5 w-1.5"}`}
                  style={{
                    left: `${xPct(index)}%`,
                    top: `${yPct(item.completed)}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                />
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-2 flex gap-2">
        <div className="w-7 shrink-0" />
        <div className="relative h-4 min-w-0 flex-1">
          {labelIndices.map((index) => {
            const position = xPct(index);
            const align =
              position < 12 ? "translate-x-0" : position > 88 ? "-translate-x-full" : "-translate-x-1/2";
            return (
              <span
                key={`xlabel-${series[index].date}`}
                className={`absolute top-0 whitespace-nowrap text-[10px] font-semibold text-slate-500 sm:text-[11px] ${align}`}
                style={{ left: `${position}%` }}
              >
                {formatShortDateKey(series[index].date)}
              </span>
            );
          })}
        </div>
      </div>
      <p className="mt-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Date
      </p>
    </div>
  );
}

function TodayBarChart({ counts, date }) {
  const total = counts?.total || 0;
  const completed = counts?.completed || 0;
  const pending = counts?.pending || 0;
  const completionRate = total ? Math.round((completed / total) * 100) : 0;
  const ticks = niceTicks(Math.max(total, completed));
  const axisMax = ticks[ticks.length - 1] || 1;
  const yPct = (value) => 100 - (Math.max(0, value) / axisMax) * 100;
  const bars = [
    { label: "Assigned", value: total, color: "#3b82f6" },
    { label: "Completed", value: completed, color: "#10b981" },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Today · {formatDayLabel(date)}
        </p>
        <span className="text-[11px] font-bold text-amber-700">{pending} pending</span>
      </div>
      <div className="mb-2 flex items-center gap-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tasks</span>
        {bars.map((bar) => (
          <span key={bar.label} className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: bar.color }} />
            {bar.label}
          </span>
        ))}
      </div>

      <div className="flex flex-1 gap-2" role="img" aria-label="Assigned vs completed tasks for today">
        <div className="flex w-7 shrink-0 flex-col justify-between text-right text-[10px] font-semibold leading-none text-slate-500 tabular-nums sm:text-[11px]">
          {ticks
            .slice()
            .reverse()
            .map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
        </div>
        <div className="relative min-h-40 min-w-0 flex-1 sm:min-h-48">
          {ticks.map((tick) => (
            <span
              key={`grid-${tick}`}
              className="absolute inset-x-0 border-t border-slate-200 dark:border-slate-700/70"
              style={{ top: `${yPct(tick)}%` }}
            />
          ))}
          <span className="absolute inset-x-0 bottom-0 border-t-2 border-slate-300 dark:border-slate-600" />
          <div className="absolute inset-0 flex items-end justify-center gap-10 sm:gap-16">
            {bars.map((bar) => (
              <div
                key={bar.label}
                className="w-16 rounded-t-lg sm:w-24"
                style={{
                  height: `${bar.value > 0 ? Math.max((bar.value / axisMax) * 100, 2) : 0}%`,
                  backgroundColor: bar.color,
                }}
                title={`${bar.label}: ${bar.value}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex gap-2">
        <div className="w-7 shrink-0" />
        <div className="flex flex-1 justify-center gap-10 sm:gap-16">
          {bars.map((bar) => (
            <div key={bar.label} className="flex w-16 flex-col items-center sm:w-24">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {bar.label}
              </span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{bar.value}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Task status
      </p>
      <p className="mt-2 text-[11px] text-slate-500">
        {total ? `${completionRate}% of today's tasks are completed.` : "No tasks planned or due today."}
      </p>
    </div>
  );
}

function TodayTaskList({ tasks = [] }) {
  if (!tasks.length) {
    return <p className="text-xs text-slate-500">No tasks</p>;
  }

  return (
    <div className="space-y-1">
      {tasks.map((task) => (
        <div key={task.id} className="flex min-w-0 items-start gap-1.5">
          <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[task.status] || "bg-slate-400"}`} />
          <p className={`min-w-0 flex-1 break-words text-xs leading-snug ${
            task.status === "Completed"
              ? "line-through text-slate-400"
              : "text-slate-700 dark:text-slate-200"
          }`}>
            {task.title}
          </p>
          <span className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[task.status] || "bg-slate-100 text-slate-700"}`}>
            {task.status}
          </span>
        </div>
      ))}
    </div>
  );
}

function formatDayLabel(dateKey) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function CalendarHeatmap({ calendar, showingToday = false }) {
  const { token } = useAuth();
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const [monthDate, setMonthDate] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(null);
  const [dayTasks, setDayTasks] = useState([]);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState("");
  const [daySearch, setDaySearch] = useState("");
  const [dayStatus, setDayStatus] = useState("all");
  const [dayPriority, setDayPriority] = useState("all");

  useEffect(() => {
    if (!showingToday) return;
    const current = new Date();
    setMonthDate(new Date(current.getFullYear(), current.getMonth(), 1));
  }, [showingToday]);

  const filteredDayTasks = useMemo(() => {
    const term = daySearch.trim().toLowerCase();
    return dayTasks.filter((task) => {
      if (dayStatus !== "all" && task.status !== dayStatus) return false;
      if (dayPriority !== "all" && task.priority !== dayPriority) return false;
      if (!term) return true;
      return (
        (task.title || "").toLowerCase().includes(term) ||
        (task.assignee?.name || "").toLowerCase().includes(term)
      );
    });
  }, [dayTasks, daySearch, dayStatus, dayPriority]);

  const {
    pageItems: pagedDayTasks,
    currentPage: dayPage,
    setCurrentPage: setDayPage,
  } = usePagination(filteredDayTasks, 5, { pageParam: "task-analytics-day" });

  const openDay = async (dateKey) => {
    if (!token) return;
    setSelectedDate(dateKey);
    setDayTasks([]);
    setDayError("");
    setDaySearch("");
    setDayStatus("all");
    setDayPriority("all");
    setDayPage(1);
    setDayLoading(true);
    try {
      const res = await fetch(`/api/tasks/analytics?deadline=${encodeURIComponent(dateKey)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load tasks");
      setDayTasks(json.data?.tasks || []);
    } catch (err) {
      setDayError(err.message || "Failed to load tasks");
    } finally {
      setDayLoading(false);
    }
  };

  const closeDay = () => {
    setSelectedDate(null);
    setDayTasks([]);
    setDayError("");
  };

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const values = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const entry = calendar?.[key];
    const total = typeof entry === "number" ? entry : entry?.total || 0;
    const incomplete = typeof entry === "number" ? 0 : entry?.incomplete || 0;
    values.push({ day, key, total, incomplete });
  }
  const max = Math.max(1, ...values.map((item) => item.total));
  const dayIncompleteCount = dayTasks.filter((task) => isIncompleteStatus(task.status)).length;

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
      <div className="flex items-center justify-between mb-3 gap-2">
        <button
          type="button"
          onClick={() => setMonthDate(new Date(year, month - 1, 1))}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <span className="material-symbols-outlined text-[18px]">chevron_left</span>
        </button>
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
          {monthDate.toLocaleString("default", { month: "long", year: "numeric" })}
        </span>
        <button
          type="button"
          onClick={() => setMonthDate(new Date(year, month + 1, 1))}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <span className="material-symbols-outlined text-[18px]">chevron_right</span>
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7 gap-1">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <div
            key={day}
            className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-[11px]"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-1">
        {Array.from({ length: firstDay }).map((_, index) => (
          <div key={`empty-${index}`} className="min-h-8 rounded-lg bg-transparent" />
        ))}
        {values.map((item) => {
          const intensity = item.total === 0 ? 0.04 : 0.15 + (item.total / max) * 0.75;
          const hasIncomplete = item.incomplete > 0;
          const color = hasIncomplete ? "217, 119, 6" : "26, 122, 94";
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => item.total > 0 && openDay(item.key)}
              disabled={item.total === 0}
              title={`${item.day} ${monthDate.toLocaleString("default", { month: "short" })} ${year}: ${item.total} deadline${item.total === 1 ? "" : "s"}${hasIncomplete ? ` · ${item.incomplete} incomplete` : ""}`}
              className={`min-h-8 rounded-lg p-1 flex flex-col justify-between border transition-transform text-left ${
                item.total > 0 ? "cursor-pointer hover:scale-[1.04]" : "cursor-default"
              } ${
                item.key === todayKey
                  ? "border-emerald-500 ring-1 ring-emerald-500/40"
                  : "border-transparent"
              }`}
              style={{ backgroundColor: `rgba(${color}, ${intensity})` }}
            >
              <span className="text-[10px] font-bold leading-none text-slate-700 dark:text-slate-200 sm:text-[11px]">{item.day}</span>
              {item.total > 0 && (
                <span className={`self-end rounded px-1 text-[10px] font-black leading-tight text-white sm:text-[11px] ${hasIncomplete ? "bg-amber-600/80" : "bg-emerald-700/80"}`}>
                  {item.total}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-700/80" />
            Completed only
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-600/80" />
            Incomplete
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border-2 border-emerald-500" />
            Today
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {[0.04, 0.2, 0.4, 0.6, 0.9].map((alpha) => (
            <span key={alpha} className="h-3 w-3 rounded-sm" style={{ backgroundColor: `rgba(26, 122, 94, ${alpha})` }} />
          ))}
          <span>More</span>
        </div>
      </div>

      {showingToday && !values.some((item) => item.total > 0) && (
        <p className="mt-2 text-center text-[11px] text-slate-500">
          No tasks have a deadline today.
        </p>
      )}
      </div>

      {selectedDate && (
        <Modal
          title="Tasks due"
          subtitle={`${formatDayLabel(selectedDate)}${
            dayTasks.length > 0
              ? ` · ${dayTasks.length - dayIncompleteCount} completed, ${dayIncompleteCount} incomplete`
              : ""
          }`}
          icon={<span className="material-symbols-outlined text-[20px]">event_note</span>}
          onClose={closeDay}
          size="md"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton
                type="button"
                onClick={closeDay}
                className="cursor-pointer rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
          {dayLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading tasks...</p>
          ) : dayError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {dayError}
            </p>
          ) : dayTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No tasks have a deadline on this date.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <span className="material-symbols-outlined pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[16px] text-slate-400">
                    search
                  </span>
                  <input
                    type="text"
                    value={daySearch}
                    onChange={(event) => {
                      setDaySearch(event.target.value);
                      setDayPage(1);
                    }}
                    placeholder="Search task or assignee"
                    className="h-8 w-full rounded-lg border border-slate-200 bg-transparent pl-7 pr-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:text-slate-200"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    value={dayStatus}
                    onChange={(event) => {
                      setDayStatus(event.target.value);
                      setDayPage(1);
                    }}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-transparent px-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:flex-none"
                  >
                    <option value="all">All statuses</option>
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                  <select
                    value={dayPriority}
                    onChange={(event) => {
                      setDayPriority(event.target.value);
                      setDayPage(1);
                    }}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-transparent px-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:flex-none"
                  >
                    <option value="all">All priorities</option>
                    {PRIORITY_OPTIONS.map((priority) => (
                      <option key={priority} value={priority}>{priority}</option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="mb-2 text-[11px] font-semibold text-slate-500">
                Showing {filteredDayTasks.length} of {dayTasks.length} tasks
              </p>

              {filteredDayTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No tasks match these filters.
                </p>
              ) : (
                <div className="space-y-2">
                  {pagedDayTasks.map((task) => (
                    <div
                      key={task.id}
                      className={`rounded-xl border p-3 ${
                        isIncompleteStatus(task.status)
                          ? "border-amber-200 bg-amber-50/60 dark:border-amber-900/40 dark:bg-amber-900/10"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {task.title}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[task.status] || "bg-slate-100 text-slate-700"}`}>
                          {task.status}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${PRIORITY_BADGE[task.priority] || "bg-slate-100 text-slate-700"}`}>
                          {task.priority}
                        </span>
                        {task.assignee?.name && (
                          <span className="text-[11px] text-slate-500">
                            {task.assignee.name}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="-mx-4 sm:-mx-6">
                <Pagination
                  currentPage={dayPage}
                  totalItems={filteredDayTasks.length}
                  itemsPerPage={5}
                  onPageChange={setDayPage}
                />
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

function SortableTh({ label, column, sort, onSort, className = "" }) {
  const active = sort.key === column;
  return (
    <th scope="col" className={`py-2 ${className}`}>
      <button
        type="button"
        onClick={() => onSort(column)}
        aria-label={`Sort by ${label}${active ? ` (${sort.dir === "asc" ? "ascending" : "descending"})` : ""}`}
        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-slate-500 transition-colors hover:text-primary"
      >
        {label}
        <span className={`text-[11px] leading-none ${active ? "text-primary" : "text-slate-400"}`}>
          {active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

/**
 * Assignee breakdown with its own compact filters, sorting and pagination.
 * `showingToday` adds status/priority filters that apply to each person's tasks.
 */
function AssigneeSection({ rows = [], showingToday = false, badge, emptyText, pageParam }) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sort, setSort] = useState({ key: "total", dir: "desc" });

  const roleOptions = useMemo(
    () => [...new Set(rows.map((row) => row.role).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = rows
      .map((row) => {
        const tasks = showingToday
          ? (row.tasks || []).filter(
              (task) =>
                (statusFilter === "all" || task.status === statusFilter) &&
                (priorityFilter === "all" || task.priority === priorityFilter)
            )
          : [];
        return { ...row, tasks };
      })
      .filter((row) => {
        if (roleFilter !== "all" && row.role !== roleFilter) return false;
        if (showingToday && (statusFilter !== "all" || priorityFilter !== "all") && row.tasks.length === 0) {
          return false;
        }
        if (!term) return true;
        if ((row.name || "").toLowerCase().includes(term)) return true;
        return (row.tasks || []).some((task) => (task.title || "").toLowerCase().includes(term));
      });

    const direction = sort.dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const left = sort.key === "rate" ? a.completionRate : a[sort.key];
      const right = sort.key === "rate" ? b.completionRate : b[sort.key];
      if (typeof left === "string" || typeof right === "string") {
        return String(left || "").localeCompare(String(right || "")) * direction;
      }
      return ((left || 0) - (right || 0)) * direction;
    });
  }, [rows, showingToday, roleFilter, statusFilter, priorityFilter, search, sort]);

  const itemsPerPage = showingToday ? 8 : 10;
  const { pageItems, currentPage, setCurrentPage } = usePagination(filtered, itemsPerPage, { pageParam });

  const toggleSort = (key) =>
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" || key === "role" ? "asc" : "desc" }
    );

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setPriorityFilter("all");
    setCurrentPage(1);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">By Assignee</h3>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {badge}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-56">
          <span className="material-symbols-outlined pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[16px] text-slate-400">
            search
          </span>
          <input
            type="text"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCurrentPage(1);
            }}
            placeholder={showingToday ? "Search name or task" : "Search name"}
            className="h-8 w-full rounded-lg border border-slate-200 bg-transparent pl-7 pr-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:text-slate-200"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(event) => {
            setRoleFilter(event.target.value);
            setCurrentPage(1);
          }}
          className="h-8 min-w-0 rounded-lg border border-slate-200 bg-transparent px-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="all">All roles</option>
          {roleOptions.map((role) => (
            <option key={role} value={role}>
              {role.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        {showingToday && (
          <>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="h-8 min-w-0 rounded-lg border border-slate-200 bg-transparent px-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(event) => {
                setPriorityFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="h-8 min-w-0 rounded-lg border border-slate-200 bg-transparent px-2 text-xs text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All priorities</option>
              {PRIORITY_OPTIONS.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
          </>
        )}
        <button
          type="button"
          onClick={resetFilters}
          className="cursor-pointer text-[11px] font-bold text-primary hover:underline"
        >
          Reset
        </button>
      </div>

      <p className="mb-2 text-[11px] text-slate-500">
        {filtered.length} {filtered.length === 1 ? "person" : "people"} · sorted by{" "}
        {sort.key === "rate" ? "completion" : sort.key} ({sort.dir === "asc" ? "asc" : "desc"})
      </p>

      {filtered.length === 0 ? (
        <EmptyRow message={rows.length === 0 ? emptyText || "No assignee data yet." : "No assignees match these filters."} />
      ) : (
        <>
          {/* Mobile / tablet cards */}
          <div className="space-y-3 lg:hidden">
            {pageItems.map((row) => (
              <div key={row.id || row.name} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-slate-800 dark:text-slate-100">{row.name}</p>
                    <p className="text-[11px] text-slate-500">{row.role?.replaceAll("_", " ") || "—"}</p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-emerald-600">{row.completionRate}%</span>
                </div>

                {showingToday && (
                  <div className="mt-3">
                    <TodayTaskList tasks={row.tasks} />
                  </div>
                )}

                <div className={`mt-3 grid gap-2 text-center ${showingToday ? "grid-cols-2" : "grid-cols-3"}`}>
                  <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800/60">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total</p>
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{row.total}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 py-2 dark:bg-emerald-950/20">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Completed</p>
                    <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {showingToday ? `${row.completed} / ${row.total}` : row.completed}
                    </p>
                  </div>
                  {!showingToday && (
                    <div className="rounded-lg bg-rose-50 py-2 dark:bg-rose-950/20">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">Overdue</p>
                      <p className="text-sm font-bold text-rose-700 dark:text-rose-400">{row.overdue}</p>
                    </div>
                  )}
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full bg-emerald-500" style={{ width: `${row.completionRate}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <SortableTh label="Name" column="name" sort={sort} onSort={toggleSort} className="pr-4" />
                  <SortableTh label="Role" column="role" sort={sort} onSort={toggleSort} className="px-3" />
                  {showingToday && (
                    <th scope="col" className="px-3 py-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                      Today&apos;s Tasks
                    </th>
                  )}
                  <SortableTh label="Total" column="total" sort={sort} onSort={toggleSort} className="px-3" />
                  <SortableTh label="Completed" column="completed" sort={sort} onSort={toggleSort} className="px-3" />
                  <SortableTh
                    label={showingToday ? "Rate" : "Overdue"}
                    column={showingToday ? "rate" : "overdue"}
                    sort={sort}
                    onSort={toggleSort}
                    className="px-3"
                  />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row) => (
                  <tr key={row.id || row.name} className="border-b border-slate-100 last:border-none dark:border-slate-800">
                    <td className="py-3 pr-4 font-bold text-slate-800 dark:text-slate-100">{row.name}</td>
                    <td className="px-3 py-3 text-slate-500">{row.role?.replaceAll("_", " ") || "—"}</td>
                    {showingToday && (
                      <td className="max-w-md px-3 py-3">
                        <TodayTaskList tasks={row.tasks} />
                      </td>
                    )}
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{row.total}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-full bg-emerald-500" style={{ width: `${row.completionRate}%` }} />
                        </div>
                        <span className="font-semibold text-emerald-600">
                          {showingToday ? `${row.completed} / ${row.total}` : row.completed}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-semibold">
                      {showingToday ? (
                        <span className="text-slate-600 dark:text-slate-300">{row.completionRate}%</span>
                      ) : (
                        <span className="text-rose-600">{row.overdue}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="-mx-4 -mb-4 mt-2 sm:-mx-5 sm:-mb-5">
        <Pagination
          currentPage={currentPage}
          totalItems={filtered.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
        />
      </div>
    </section>
  );
}

/**
 * Task analytics panel for the dashboard.
 * Uses the same reporting-line scoped API (`/api/tasks/analytics`) so results
 * are identical to the previous standalone analytics page.
 */
export default function TaskAnalytics() {
  const { token, user, can } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [range, setRange] = useState("today");
  const showingToday = range === "today";

  const allowed = can("task-analytics") || user?.roleName === "ADMIN";

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch("/api/tasks/analytics", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load analytics");
      setData(json.data);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!allowed) return;
    load();
  }, [allowed, load]);

  if (!allowed) return null;

  return (
    <section id="task-analytics" className="space-y-4 scroll-mt-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">Task Analytics</h2>
          <p className="text-sm text-on-surface-variant mt-1">
            {user?.roleName === "ADMIN"
              ? "Organisation-wide task volume, completion and deadline trends."
              : user?.roleName === "FELLOW"
                ? "Your tasks and tasks you assigned."
                : "Your tasks, your team's tasks and tasks you assigned."}
          </p>
        </div>
        <div className="inline-flex shrink-0 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setRange("today")}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
              showingToday
                ? "bg-primary text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setRange("all")}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
              !showingToday
                ? "bg-primary text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            All time
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading analytics...</div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 p-4 text-sm">{error}</div>
      ) : data ? (
        <>
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
              {showingToday ? `Today · ${formatDayLabel(data.today?.date)}` : "All time"}
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              {(showingToday
                ? [
                    { label: "Total", value: data.today?.counts?.total ?? 0, icon: "checklist", color: "text-slate-700 bg-slate-100" },
                    { label: "Completed", value: data.today?.counts?.completed ?? 0, icon: "task_alt", color: "text-emerald-700 bg-emerald-100" },
                    { label: "Pending", value: data.today?.counts?.pending ?? 0, icon: "pending_actions", color: "text-amber-700 bg-amber-100" },
                    { label: "Overdue", value: data.today?.counts?.overdue ?? 0, icon: "warning", color: "text-rose-700 bg-rose-100" },
                    { label: "Due Today", value: data.counts.dueToday, icon: "today", color: "text-blue-700 bg-blue-100" },
                  ]
                : [
                    { label: "Total", value: data.counts.total, icon: "checklist", color: "text-slate-700 bg-slate-100" },
                    { label: "Completed", value: data.counts.completed, icon: "task_alt", color: "text-emerald-700 bg-emerald-100" },
                    { label: "Pending", value: data.counts.pending, icon: "pending_actions", color: "text-amber-700 bg-amber-100" },
                    { label: "Overdue", value: data.counts.overdue, icon: "warning", color: "text-rose-700 bg-rose-100" },
                    { label: "Due Today", value: data.counts.dueToday, icon: "today", color: "text-blue-700 bg-blue-100" },
                  ]
              ).map((card) => (
                <div key={card.label} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex items-center justify-between last:col-span-2 lg:last:col-span-1">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">{card.label}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">{card.value}</p>
                  </div>
                  <span className={`material-symbols-outlined rounded-xl p-2 ${card.color}`}>{card.icon}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="flex h-full flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Assigned vs Completed</h3>
                <span className="text-[11px] font-bold uppercase tracking-wide rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                  {showingToday ? `Today · ${formatDayLabel(data.today?.date)}` : "All time · last 30 days"}
                </span>
              </div>
              <div className="flex flex-1 flex-col">
                {showingToday ? (
                  <TodayBarChart counts={data.today?.counts} date={data.today?.date} />
                ) : (
                  <TrendChart trend={data.trend} />
                )}
              </div>
            </section>
            <section className="flex h-full flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Deadline Calendar</h3>
                <span className="text-[11px] font-bold uppercase tracking-wide rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                  {showingToday ? "Today" : "All time"}
                </span>
              </div>
              <div className="flex flex-1 flex-col">
                <CalendarHeatmap
                  calendar={showingToday ? data.today?.calendar : data.calendar}
                  showingToday={showingToday}
                />
              </div>
            </section>
            <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Tasks by Priority</h3>
                <span className="text-[11px] font-bold uppercase tracking-wide rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                  {showingToday ? `Today · ${formatDayLabel(data.today?.date)}` : "All time"}
                </span>
              </div>
              <DonutChart
                data={showingToday ? data.today?.byPriority : data.byPriority}
                colors={PRIORITY_COLORS}
                emptyLabel={showingToday ? "No tasks today." : "No priority data yet."}
              />
            </section>
            <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Tasks by Status</h3>
                <span className="text-[11px] font-bold uppercase tracking-wide rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                  {showingToday ? `Today · ${formatDayLabel(data.today?.date)}` : "All time"}
                </span>
              </div>
              <DonutChart
                data={showingToday ? data.today?.byStatus : data.byStatus}
                colors={STATUS_COLORS}
                emptyLabel={showingToday ? "No tasks today." : "No status data yet."}
              />
            </section>
          </div>

          {!showingToday && (
            <AssigneeSection
              rows={data.assignees || []}
              badge="All time"
              pageParam="task-analytics-assignees"
            />
          )}

          {showingToday && (
            <AssigneeSection
              rows={data.today?.assignees || []}
              showingToday
              badge={formatDayLabel(data.today?.date)}
              emptyText="No tasks planned or due today."
              pageParam="task-analytics-today"
            />
          )}
        </>
      ) : null}
    </section>
  );
}
