"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { formatDate } from "@/lib/date";
import { getISTDateKey } from "@/lib/time";
import { validateTaskDeadline } from "@/lib/taskDeadline";
import { canDeleteTaskRecord } from "@/lib/taskPermissions";
import Modal from "@/components/ui/Modal";
import TaskFormFields from "@/components/tasks/TaskFormFields";
import {
  TASK_TIME_SLOT_CLASSES,
  TASK_TIME_SLOT_LABELS,
  defaultTaskTimeSlot,
  normalizeTaskTimeSlot,
} from "@/lib/taskSlots";
import {
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MAX_WORDS,
  countTaskTitleWords,
  validateTaskTitle,
} from "@/lib/taskTitle";

const PRIORITY_CLASS = {
  Low: "bg-slate-100 text-slate-600",
  Medium: "bg-blue-50 text-blue-700",
  High: "bg-amber-100 text-amber-800",
  Urgent: "bg-rose-100 text-rose-800",
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-60";

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createEmptyTaskForm(plannedDate = getISTDateKey()) {
  return {
    title: "",
    description: "",
    priority: "Medium",
    timeSlot: defaultTaskTimeSlot(),
    plannedDate,
    deadline: "",
  };
}

export default function MonthlyPlanner({
  fellowId = null,
  userId = null,
  title = "Monthly Planner",
  canEdit = true,
}) {
  const { token, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showDayModal, setShowDayModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => createEmptyTaskForm(getISTDateKey()));

  const taskEndpoint = fellowId
    ? `/api/fellows/${fellowId}/tasks`
    : userId
      ? `/api/program-managers/${userId}/tasks`
      : null;

  const canDelete = (task) =>
    canDeleteTaskRecord(user, {
      assignedById: task.assignedBy?.id || task.assignedById || null,
      assigneeId: task.assignee?.id || task.assigneeId || null,
    });

  const fetchTasks = async () => {
    if (!taskEndpoint) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, "0");
      const res = await fetch(`${taskEndpoint}?month=${year}-${month}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setTasks(data.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!taskEndpoint) {
      setLoading(false);
      return;
    }
    if (token) {
      fetchTasks();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskEndpoint, currentDate, token]);

  const moveMonth = (offset) => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + offset, 1));
  };

  const goToToday = () => setCurrentDate(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const todayKey = toDateKey(new Date());

  const days = useMemo(() => {
    const result = [];
    for (let i = 0; i < firstDay; i += 1) result.push(null);
    for (let i = 1; i <= daysInMonth; i += 1) result.push(new Date(year, month, i));
    return result;
  }, [firstDay, daysInMonth, year, month]);

  const tasksByDay = useMemo(() => {
    const map = new Map();
    tasks.forEach((task) => {
      if (!task.plannedDate) return;
      const parsed = new Date(task.plannedDate);
      if (Number.isNaN(parsed.getTime())) return;
      const key = toDateKey(parsed);
      const bucket = map.get(key);
      if (bucket) bucket.push(task);
      else map.set(key, [task]);
    });
    return map;
  }, [tasks]);

  const summary = useMemo(() => {
    const now = new Date();
    let completed = 0;
    let cancelled = 0;
    let overdue = 0;
    tasks.forEach((task) => {
      if (task.status === "Completed") completed += 1;
      else if (task.status === "Cancelled") cancelled += 1;
      else if (task.deadline && new Date(task.deadline) < now) overdue += 1;
    });
    return {
      total: tasks.length,
      completed,
      pending: tasks.length - completed - cancelled,
      overdue,
    };
  }, [tasks]);

  const selectedDayTasks = tasksByDay.get(selectedDate) || [];

  const handleDayClick = (date) => {
    if (!date) return;
    const key = toDateKey(date);
    setSelectedDate(key);
    setForm(createEmptyTaskForm(key));
    setShowDayModal(true);
    setShowAddModal(false);
  };

  const handleAddTask = async (event) => {
    event.preventDefault();
    if (!taskEndpoint || !canEdit || saving) return;
    const titleError = validateTaskTitle(form.title, { required: true });
    if (titleError) {
      toast.error(titleError);
      return;
    }
    const dateError = validateTaskDeadline(form.plannedDate || selectedDate, form.deadline);
    if (dateError) {
      toast.error(dateError);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(taskEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim(),
          plannedDate: form.plannedDate || selectedDate,
          deadline: form.deadline || null,
          priority: form.priority,
          timeSlot: form.timeSlot,
          isPlanned: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.error || "Failed to add task");
      }
      setTasks((prev) => [...prev, data.data]);
      setShowAddModal(false);
      setShowDayModal(true);
      setForm(createEmptyTaskForm(selectedDate));
      toast.success("Task added");
    } catch (err) {
      console.error(err);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleTaskStatus = async (taskId, currentStatus) => {
    if (!canEdit) return;
    const newStatus = currentStatus === "Completed" ? "Pending" : "Completed";
    const completionDate = newStatus === "Completed" ? new Date().toISOString() : null;
    const previousTasks = tasks;

    // Optimistic update
    setTasks((prev) => prev.map((task) => (task.id === taskId ? { ...task, status: newStatus, completionDate } : task)));

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update task");
      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskId ? { ...task, completionDate: data.data?.completionDate ?? completionDate } : task
        )
      );
    } catch (err) {
      console.error(err);
      setTasks(previousTasks);
      toast.error("Could not update task");
    }
  };

  const handleDeleteTask = async (task, event) => {
    event.stopPropagation();
    const confirmed = await confirm({
      title: "Delete Task",
      message: `Delete "${task.title}" permanently? This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setTasks((prev) => prev.filter((item) => item.id !== task.id));
        toast.success("Task deleted");
      } else {
        toast.error("Failed to delete task");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete task");
    }
  };

  const getIsSunday = (dateStr) => {
    if (!dateStr) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).getDay() === 0;
  };

  const monthLabel = currentDate.toLocaleString("default", { month: "long", year: "numeric" });
  const words = countTaskTitleWords(form.title);
  const titleOverLimit = form.title.length > TASK_TITLE_MAX_CHARS || words > TASK_TITLE_MAX_WORDS;
  const titleError = titleOverLimit ? validateTaskTitle(form.title) : null;

  return (
    <div className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-3 font-sans shadow-ambient sm:p-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-headline text-lg font-bold text-on-surface sm:text-xl">{title}</h3>
          <p className="text-[11px] text-on-surface-variant">Tap a day to view or add planned tasks.</p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:flex-nowrap sm:justify-end sm:gap-2">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            aria-label="Previous month"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_left</span>
          </button>
          <span className="min-w-0 flex-1 text-center text-sm font-bold text-on-surface sm:min-w-[7.5rem] sm:flex-none">{monthLabel}</span>
          <button
            type="button"
            onClick={() => moveMonth(1)}
            aria-label="Next month"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_right</span>
          </button>
          <button
            type="button"
            onClick={goToToday}
            className="shrink-0 whitespace-nowrap rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container-high cursor-pointer"
          >
            Today
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Pending", value: summary.pending, icon: "pending_actions", tone: "text-amber-700 bg-amber-100" },
          { label: "Completed", value: summary.completed, icon: "task_alt", tone: "text-emerald-700 bg-emerald-100" },
          { label: "Overdue", value: summary.overdue, icon: "warning", tone: "text-rose-700 bg-rose-100" },
          { label: "Total", value: summary.total, icon: "checklist", tone: "text-slate-700 bg-slate-100" },
        ].map((card) => (
          <div
            key={card.label}
            className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/30 bg-surface-container-low/40 px-2.5 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">{card.label}</p>
              <p className="text-base font-bold leading-tight text-on-surface sm:text-lg">{card.value}</p>
            </div>
            <span className={`material-symbols-outlined shrink-0 rounded-lg p-1.5 text-[16px] ${card.tone}`}>{card.icon}</span>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-on-surface-variant">Loading tasks...</div>
      ) : (
        <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1 text-center text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
            >
              {day}
            </div>
          ))}

          {days.map((date, index) => {
            if (!date) {
              return (
                <div
                  key={`empty-${index}`}
                  className="min-h-[64px] rounded-lg border border-transparent sm:min-h-[92px]"
                />
              );
            }

            const dateKey = toDateKey(date);
            const dayTasks = tasksByDay.get(dateKey) || [];
            const completedCount = dayTasks.filter((task) => task.status === "Completed").length;
            const pendingCount = dayTasks.filter(
              (task) => task.status !== "Completed" && task.status !== "Cancelled"
            ).length;
            const isToday = dateKey === todayKey;
            const isSunday = date.getDay() === 0;

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => handleDayClick(date)}
                aria-label={`Tasks for ${formatDate(dateKey)}`}
                className={`group flex min-w-0 min-h-[64px] flex-col overflow-hidden rounded-lg border p-1 text-left transition-colors sm:min-h-[92px] sm:p-1.5 ${
                  isToday
                    ? "border-primary/60 bg-primary/5"
                    : "border-outline-variant/30 hover:border-outline-variant/60 hover:bg-surface-container-low/60"
                } ${!isToday && isSunday ? "bg-surface-container-low/40" : ""}`}
              >
                <span className="flex w-full min-w-0 items-center justify-between gap-0.5 overflow-hidden">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold sm:h-6 sm:w-6 sm:text-xs ${
                      isToday ? "bg-primary text-white" : "text-on-surface"
                    }`}
                  >
                    {date.getDate()}
                  </span>
                  {canEdit && !isSunday && (
                    <span className="material-symbols-outlined hidden shrink-0 text-[13px] leading-none text-primary/70 group-hover:text-primary sm:inline-block">
                      add
                    </span>
                  )}
                </span>

                <span className="mt-1 flex flex-1 flex-col items-stretch justify-start gap-0.5">
                  {dayTasks.length > 0 ? (
                    <>
                      {pendingCount > 0 && (
                        <span className="hidden rounded-md border border-rose-100 bg-rose-50 px-1 py-0.5 text-center text-[11px] font-bold text-rose-700 sm:block dark:border-rose-900/30 dark:bg-rose-950/20 dark:text-rose-300">
                          {pendingCount} Pending
                        </span>
                      )}
                      {completedCount > 0 && (
                        <span className="hidden rounded-md border border-emerald-100 bg-emerald-50 px-1 py-0.5 text-center text-[11px] font-bold text-emerald-700 sm:block dark:border-emerald-900/30 dark:bg-emerald-950/20 dark:text-emerald-300">
                          {completedCount} Completed
                        </span>
                      )}
                      <span className="flex items-center justify-center gap-1 text-[11px] font-bold sm:hidden">
                        {pendingCount > 0 && <span className="text-rose-600">{pendingCount}P</span>}
                        {completedCount > 0 && <span className="text-emerald-600">{completedCount}C</span>}
                      </span>
                    </>
                  ) : isSunday ? (
                    <span className="hidden text-[11px] font-medium text-on-surface-variant/70 sm:block">Weekend</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {showDayModal && (
        <Modal
          title={`Tasks for ${formatDate(selectedDate)}`}
          subtitle={`${selectedDayTasks.length} task${selectedDayTasks.length === 1 ? "" : "s"} planned`}
          icon={<span className="material-symbols-outlined text-[20px]">calendar_month</span>}
          size="md"
          onClose={() => setShowDayModal(false)}
          footer={
            !canEdit ? (
              <p className="text-center text-xs font-semibold text-on-surface-variant">
                You can view this planner but cannot change its tasks.
              </p>
            ) : getIsSunday(selectedDate) ? (
              <p className="text-center text-xs font-semibold text-on-surface-variant">
                Task addition is disabled on Sunday (weekend/holiday).
              </p>
            ) : (
              <div className="flex w-full justify-stretch sm:justify-end">
                <ModalActionButton
                  type="button"
                  onClick={() => {
                    setShowDayModal(false);
                    setShowAddModal(true);
                  }}
                  className={`${PRIMARY_BTN} w-full sm:w-auto`}
                >
                  <span className="material-symbols-outlined text-[18px]">add</span> Add Task
                </ModalActionButton>
              </div>
            )
          }
        >
          <div className="space-y-2">
            {selectedDayTasks.length === 0 ? (
              <p className="py-4 text-center text-sm text-on-surface-variant">No tasks planned for this day.</p>
            ) : (
              selectedDayTasks.map((task) => {
                const slot = normalizeTaskTimeSlot(task.timeSlot);
                return (
                  <div
                    key={task.id}
                    className="group/taskitem flex items-start gap-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low/50 p-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={task.status === "Completed"}
                      onChange={() => toggleTaskStatus(task.id, task.status)}
                      disabled={!canEdit}
                      aria-label={`Mark ${task.title} as ${task.status === "Completed" ? "pending" : "completed"}`}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary disabled:cursor-not-allowed"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold break-words ${
                          task.status === "Completed"
                            ? "font-normal text-on-surface-variant line-through"
                            : "text-on-surface"
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${PRIORITY_CLASS[task.priority] || PRIORITY_CLASS.Medium}`}>
                          {task.priority || "Medium"}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${TASK_TIME_SLOT_CLASSES[slot]}`}>
                          {TASK_TIME_SLOT_LABELS[slot]}
                        </span>
                      </div>
                      {task.description && (
                        <p className="mt-1 text-xs text-on-surface-variant">{task.description}</p>
                      )}
                      {task.status === "Completed" && task.completionDate && (
                        <p className="mt-1 text-[11px] font-medium text-emerald-600">
                          Completed on {formatDate(task.completionDate)}
                        </p>
                      )}
                    </div>
                    {canEdit && canDelete(task) && (
                      <button
                        type="button"
                        onClick={(event) => handleDeleteTask(task, event)}
                        title="Delete Task"
                        aria-label={`Delete ${task.title}`}
                        className="flex shrink-0 cursor-pointer p-1 text-rose-400 transition-colors hover:text-rose-600"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none">delete</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Modal>
      )}

      {showAddModal && (
        <Modal
          title="Add Task"
          subtitle={form.plannedDate ? `Planned for ${formatDate(form.plannedDate)}` : undefined}
          icon={<span className="material-symbols-outlined text-[20px]">add_task</span>}
          size="md"
          onClose={() => {
            if (!saving) {
              setShowAddModal(false);
              setShowDayModal(true);
            }
          }}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <ModalActionButton
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setShowDayModal(true);
                }}
                disabled={saving}
                className={SECONDARY_BTN}
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="planner-task-form"
                disabled={saving || titleOverLimit || Boolean(titleError)}
                className={PRIMARY_BTN}
              >
                {saving ? "Saving..." : "Save Task"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="planner-task-form" onSubmit={handleAddTask} className="space-y-3">
            <TaskFormFields form={form} setForm={setForm} titleLabel="Task Title" />
          </form>
        </Modal>
      )}
    </div>
  );
}
