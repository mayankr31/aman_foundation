"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { formatDate, formatDateTime } from "@/lib/date";
import DateInput from "@/components/ui/DateInput";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import usePagination from "@/lib/usePagination";
import { getISTDateKey } from "@/lib/time";
import { validateTaskDeadline } from "@/lib/taskDeadline";
import { formatRoleLabel } from "@/lib/roles";
import {
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MAX_WORDS,
  countTaskTitleWords,
  validateTaskTitle,
} from "@/lib/taskTitle";
import {
  TASK_TIME_SLOT_CLASSES,
  TASK_TIME_SLOT_LABELS,
  defaultTaskTimeSlot,
  normalizeTaskTimeSlot,
} from "@/lib/taskSlots";
import TaskFormFields, {
  TASK_FIELD_CLASS,
  TASK_PRIORITIES as PRIORITIES,
  TASK_STATUSES as STATUSES,
  TaskDocumentsField,
  toDateInput,
} from "@/components/tasks/TaskFormFields";

const STATUS_CLASS = {
  Pending: "bg-amber-100 text-amber-800",
  "In Progress": "bg-blue-100 text-blue-800",
  Completed: "bg-emerald-100 text-emerald-800",
  Blocked: "bg-rose-100 text-rose-800",
  Cancelled: "bg-slate-200 text-slate-600",
};

const PRIORITY_CLASS = {
  Low: "bg-slate-100 text-slate-600",
  Medium: "bg-blue-50 text-blue-700",
  High: "bg-amber-100 text-amber-800",
  Urgent: "bg-rose-100 text-rose-800",
};

const STATUS_RANK = { Pending: 0, "In Progress": 1, Blocked: 2, Completed: 3, Cancelled: 4 };
const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "deadline", label: "Deadline" },
  { value: "priority", label: "Priority" },
  { value: "status", label: "Status" },
];

const FIELD_CLASS = TASK_FIELD_CLASS;
const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-60";
const FILTER_CLASS =
  "rounded-full border border-outline-variant/60 bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none";

function TaskDetailModal({
  task,
  onClose,
  token,
  onChanged,
  canManage,
  currentUserId,
  canWrite,
  assigneeOptions = [],
  hasTeam = false,
}) {
  const [comments, setComments] = useState(task.comments || []);
  const [documents, setDocuments] = useState(task.documents || []);
  const [newComment, setNewComment] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({
    title: task.title || "",
    description: task.description || "",
    assigneeId: task.assignee?.id || task.assigneeId || currentUserId || "",
    plannedDate: toDateInput(task.plannedDate),
    deadline: toDateInput(task.deadline),
    status: task.status || "Pending",
    priority: task.priority || "Medium",
    timeSlot: normalizeTaskTimeSlot(task.timeSlot),
  });
  const toast = useToast();
  const confirm = useConfirm();

  const titleError = validateTaskTitle(form.title, { required: true });
  const titleOverLimit =
    form.title.length > TASK_TITLE_MAX_CHARS || countTaskTitleWords(form.title) > TASK_TITLE_MAX_WORDS;

  const saveChanges = async () => {
    if (titleError) {
      toast.error(titleError);
      return;
    }
    const dateError = validateTaskDeadline(form.plannedDate, form.deadline);
    if (dateError) {
      toast.error(dateError);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          assigneeId: form.assigneeId || task.assignee?.id || task.assigneeId,
          plannedDate: form.plannedDate || null,
          deadline: form.deadline,
          status: form.status,
          priority: form.priority,
          timeSlot: form.timeSlot,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update task");
      onChanged?.(data.data);
      setForm({
        title: data.data.title || "",
        description: data.data.description || "",
        assigneeId: data.data.assignee?.id || data.data.assigneeId || "",
        plannedDate: toDateInput(data.data.plannedDate),
        deadline: toDateInput(data.data.deadline),
        status: data.data.status || "Pending",
        priority: data.data.priority || "Medium",
        timeSlot: normalizeTaskTimeSlot(data.data.timeSlot),
      });
      setEditing(false);
      toast.success("Task updated");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const addComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: newComment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add comment");
      setComments((prev) => [...prev, data.data]);
      setNewComment("");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const uploadDocuments = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      const res = await fetch(`/api/tasks/${task.id}/documents`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload documents");
      setDocuments((prev) => [...prev, ...data.data]);
      toast.success("Documents uploaded");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const deleteDocument = async (doc) => {
    const confirmed = await confirm({
      title: "Remove Document",
      message: `Remove "${doc.name}" from this task? This cannot be undone.`,
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}/documents?documentId=${doc.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to delete document");
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
      toast.success("Document removed");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const deleteComment = async (comment) => {
    const confirmed = await confirm({
      title: "Delete Comment",
      message: "Delete this comment permanently?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}/comments?commentId=${comment.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to delete comment");
      setComments((prev) => prev.filter((item) => item.id !== comment.id));
      toast.success("Comment deleted");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const deleteTask = async () => {
    const confirmed = await confirm({
      title: "Delete Task",
      message: "Delete this task permanently? This cannot be undone.",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to delete task");
      toast.success("Task deleted");
      onChanged?.(null);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const canDelete =
    task.assignedBy?.id === currentUserId ||
    (!task.assignedBy && task.assignee?.id === currentUserId) ||
    canManage;

  const timeSlot = normalizeTaskTimeSlot(task.timeSlot);

  const footer = editing ? (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <ModalActionButton type="button" onClick={() => setEditing(false)} className={SECONDARY_BTN}>
        Cancel
      </ModalActionButton>
      <ModalActionButton
        type="submit"
        form="task-edit-form"
        disabled={saving || titleOverLimit || Boolean(titleError)}
        className={PRIMARY_BTN}
      >
        {saving ? "Saving..." : "Save Changes"}
      </ModalActionButton>
    </div>
  ) : (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="w-full sm:w-auto">
        {canWrite && canDelete && (
          <ModalActionButton
            type="button"
            onClick={deleteTask}
            disabled={deleting}
            className="text-rose-600 hover:text-rose-700"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
            {deleting ? "Deleting..." : "Delete task"}
          </ModalActionButton>
        )}
      </div>
      <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:items-center">
        {canWrite && (
          <ModalActionButton type="button" onClick={() => setEditing(true)} className={PRIMARY_BTN}>
            <span className="material-symbols-outlined text-[16px]">edit</span> Edit
          </ModalActionButton>
        )}
        <ModalActionButton type="button" onClick={onClose} className={SECONDARY_BTN}>
          Close
        </ModalActionButton>
      </div>
    </div>
  );

  return (
    <Modal
      title={editing ? "Edit Task" : "Task Details"}
      subtitle={
        editing
          ? "Update the task details."
          : `Assigned to ${task.assignee?.name || "—"}${task.assignedBy ? ` by ${task.assignedBy.name}` : ""}`
      }
      icon={<span className="material-symbols-outlined text-[20px]">{editing ? "edit" : "task_alt"}</span>}
      size={editing ? "md" : "lg"}
      onClose={onClose}
      footer={footer}
    >
      {!editing && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${STATUS_CLASS[task.status] || "bg-slate-100 text-slate-700"}`}>
            {task.status}
          </span>
          <span className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${PRIORITY_CLASS[task.priority] || ""}`}>
            {task.priority}
          </span>
          <span className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${TASK_TIME_SLOT_CLASSES[timeSlot]}`}>
            {TASK_TIME_SLOT_LABELS[timeSlot]}
          </span>
          {task.assignedBy && (
            <span className="rounded bg-teal-100 px-2 py-0.5 text-[11px] font-bold uppercase text-teal-800">Assigned</span>
          )}
        </div>
      )}

      {!editing ? (
        <>
          <h3 className="mt-2 break-words text-base font-bold text-on-surface sm:text-lg">{task.title}</h3>
          <p className="mt-1 text-[11px] text-on-surface-variant">
            {task.assignee?.name || "Unassigned"}
            {task.assignedBy ? ` · assigned by ${task.assignedBy.name}` : ""} · created {formatDateTime(task.createdAt)}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Assigned", value: formatDate(task.createdAt) },
              { label: "Planned", value: formatDate(task.plannedDate) },
              { label: "Deadline", value: formatDate(task.deadline) },
              { label: "Completed", value: formatDate(task.completionDate) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-surface-container-low/70 p-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">{item.label}</p>
                <p className="mt-0.5 text-xs font-semibold text-on-surface">{item.value}</p>
              </div>
            ))}
          </div>

          {task.description && (
            <p className="mt-3 whitespace-pre-wrap text-sm text-on-surface-variant">{task.description}</p>
          )}
        </>
      ) : (
        <form
          id="task-edit-form"
          onSubmit={(event) => {
            event.preventDefault();
            saveChanges();
          }}
          className="mt-3 space-y-3"
        >
          <TaskFormFields
            form={form}
            setForm={setForm}
            includeAssignee
            includeStatus
            assigneeOptions={assigneeOptions}
            hasTeam={hasTeam}
          />
          {canWrite && (
            <TaskDocumentsField
              inputId="task-edit-documents"
              onFilesSelected={uploadDocuments}
              disabled={uploading}
              helperText={uploading ? "Uploading..." : documents.length === 0 ? "No documents attached yet." : "Add more documents"}
              documents={documents}
              onRemoveDocument={deleteDocument}
              showRemove={canWrite}
            />
          )}
        </form>
      )}

      {!editing && (
        <section className="mt-4">
          <TaskDocumentsField
            inputId="task-detail-documents"
            onFilesSelected={uploadDocuments}
            disabled={uploading}
            hideInput={!canWrite}
            helperText={
              canWrite
                ? uploading
                  ? "Uploading..."
                  : documents.length === 0
                    ? "No documents attached yet."
                    : "Add more documents"
                : documents.length === 0
                  ? "No documents attached."
                  : undefined
            }
            documents={documents}
            onRemoveDocument={deleteDocument}
            showRemove={canWrite}
          />
        </section>
      )}

      {!editing && (
        <section className="mt-4">
          <h4 className="mb-1.5 text-sm font-bold text-on-surface">Comments</h4>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {comments.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No comments yet.</p>
            ) : (
              comments.map((comment) => (
                <div
                  key={comment.id}
                  className="rounded-lg border border-outline-variant/30 bg-surface-container-low/60 p-2.5"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-on-surface">{comment.author?.name || "User"}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[11px] text-on-surface-variant">{formatDateTime(comment.createdAt)}</span>
                      {canWrite && (comment.author?.id === currentUserId || canManage) && (
                        <button
                          type="button"
                          onClick={() => deleteComment(comment)}
                          className="text-rose-500 transition-colors hover:text-rose-700"
                          aria-label="Delete comment"
                        >
                          <span className="material-symbols-outlined text-[15px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-xs text-on-surface-variant">{comment.text}</p>
                </div>
              ))
            )}
          </div>
          {canWrite && (
            <form onSubmit={addComment} className="mt-2 flex gap-2">
              <input
                value={newComment}
                onChange={(event) => setNewComment(event.target.value)}
                placeholder="Add a comment..."
                className={`${FIELD_CLASS} flex-1`}
              />
              <button type="submit" className={PRIMARY_BTN}>
                Post
              </button>
            </form>
          )}
        </section>
      )}
    </Modal>
  );
}

function TasksPageContent() {
  const { token, user, can } = useAuth();
  const toast = useToast();
  const searchParams = useSearchParams();

  const [view, setView] = useState(user?.roleName === "ADMIN" ? "all" : "mine");
  const [createFiles, setCreateFiles] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [canViewTeam, setCanViewTeam] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [assignables, setAssignables] = useState([]);
  const [hasTeam, setHasTeam] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    assigneeId: "",
    plannedDate: getISTDateKey(),
    deadline: "",
    status: "Pending",
    priority: "Medium",
    timeSlot: defaultTaskTimeSlot(),
  });

  const isAdmin = user?.roleName === "ADMIN";
  const isFellow = user?.roleName === "FELLOW";
  const canWrite = can("tasks", "WRITE");
  const userId = user?.id;

  const createTitleError = validateTaskTitle(form.title, { required: true });
  const createTitleOverLimit =
    form.title.length > TASK_TITLE_MAX_CHARS || countTaskTitleWords(form.title) > TASK_TITLE_MAX_WORDS;

  const filteredTasks = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matches = term
      ? tasks.filter((task) =>
          [task.title, task.description, task.assignee?.name, task.assignedBy?.name]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(term))
        )
      : tasks;

    const sorted = [...matches];
    const newestFirst = (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    sorted.sort((a, b) => {
      if (sortBy === "deadline") {
        const aTime = a.deadline ? new Date(a.deadline).getTime() : Number.POSITIVE_INFINITY;
        const bTime = b.deadline ? new Date(b.deadline).getTime() : Number.POSITIVE_INFINITY;
        return aTime - bTime || newestFirst(a, b);
      }
      if (sortBy === "priority") {
        return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || newestFirst(a, b);
      }
      if (sortBy === "status") {
        return (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) || newestFirst(a, b);
      }
      return newestFirst(a, b);
    });
    return sorted;
  }, [tasks, search, sortBy]);

  const {
    currentPage,
    setCurrentPage,
    pageItems: pagedTasks,
  } = usePagination(filteredTasks, 15);

  useEffect(() => {
    setCurrentPage(1);
  }, [view, statusFilter, priorityFilter, dateFrom, dateTo, search, sortBy, setCurrentPage]);

  useEffect(() => {
    if (isFellow && view !== "mine") setView("mine");
  }, [isFellow, view]);

  const loadTasks = useCallback(async () => {
    if (!token) return;
    if (dateFrom && dateTo && dateFrom > dateTo) {
      toast.error("From date must be on or before To date");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({ view });
      if (statusFilter) params.set("status", statusFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      const res = await fetch(`/api/tasks?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load tasks");
      setTasks(data.data || []);
      setCanViewTeam(Boolean(data.meta?.hasTeam));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, view, statusFilter, priorityFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    const taskId = searchParams.get("task");
    if (!taskId || !tasks.length) return;
    const found = tasks.find((task) => task.id === taskId);
    if (found) setSelectedTask(found);
  }, [searchParams, tasks]);

  const loadAssignables = useCallback(async () => {
    if (!token) return [];
    try {
      const res = await fetch("/api/tasks/assignable", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) return [];
      const people = data.data || [];
      setAssignables(people);
      setHasTeam(!!data.meta?.hasTeam);
      setForm((prev) => ({ ...prev, assigneeId: prev.assigneeId || userId }));
      return people;
    } catch {
      // Assignment list is optional; users can still create personal tasks.
      return [];
    }
  }, [token, userId]);

  useEffect(() => {
    loadAssignables();
  }, [loadAssignables]);

  const openCreate = async () => {
    setShowCreate(true);
    setCreateFiles([]);
    setForm((prev) => ({ ...prev, timeSlot: defaultTaskTimeSlot() }));
    await loadAssignables();
  };

  const createTask = async (e) => {
    e.preventDefault();
    if (createTitleError) {
      toast.error(createTitleError);
      return;
    }
    const dateError = validateTaskDeadline(form.plannedDate, form.deadline);
    if (dateError) {
      toast.error(dateError);
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          assigneeId: form.assigneeId || user.id,
          plannedDate: form.plannedDate || getISTDateKey(),
          deadline: form.deadline,
          status: form.status,
          priority: form.priority,
          timeSlot: form.timeSlot,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create task");

      if (createFiles.length > 0) {
        const formData = new FormData();
        createFiles.forEach((file) => formData.append("files", file));
        const uploadRes = await fetch(`/api/tasks/${data.data.id}/documents`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        if (!uploadRes.ok) {
          toast.error("Task created, but documents could not be uploaded.");
        }
      }

      toast.success("Task created");
      setShowCreate(false);
      setCreateFiles([]);
      setForm({
        title: "",
        description: "",
        assigneeId: user.id,
        plannedDate: getISTDateKey(),
        deadline: "",
        status: "Pending",
        priority: "Medium",
        timeSlot: defaultTaskTimeSlot(),
      });
      loadTasks();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  };

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.status === "Completed").length;
    const overdue = tasks.filter(
      (task) =>
        task.status !== "Completed" &&
        task.status !== "Cancelled" &&
        task.deadline &&
        new Date(task.deadline) < new Date()
    ).length;
    return { total, completed, pending: total - completed, overdue };
  }, [tasks]);

  const handleChanged = (updated) => {
    if (!updated) {
      setSelectedTask(null);
      loadTasks();
      return;
    }
    setTasks((prev) => prev.map((task) => (task.id === updated.id ? updated : task)));
    setSelectedTask(updated);
  };

  const assigneeOptions = useMemo(() => {
    const options = [{ value: user?.id || "", label: `${user?.name || "Me"} (me)` }];
    assignables
      .filter((person) => person.id !== user?.id)
      .forEach((person) => {
        options.push({
          value: person.id,
          label: `${person.name} (${formatRoleLabel(person.role)})`,
        });
      });
    return options;
  }, [assignables, user?.id, user?.name]);

  const viewTabs = isAdmin
    ? [
        { key: "all", label: "All Tasks" },
        { key: "mine", label: "My Tasks" },
        { key: "assigned-by-me", label: "Assigned by Me" },
      ]
    : [
        { key: "mine", label: "My Tasks" },
        ...(!isFellow && canViewTeam ? [{ key: "team", label: "Team Tasks" }] : []),
        ...(!isFellow ? [{ key: "assigned-by-me", label: "Assigned by Me" }] : []),
      ];

  const hasActiveFilters = Boolean(statusFilter || priorityFilter || dateFrom || dateTo || search);

  return (
    <div className={pageContainerClass({ className: "space-y-4" })}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title text-on-surface">Tasks</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Plan daily work, track assigned tasks and collaborate with your team.
          </p>
        </div>
        {canWrite && (
          <button type="button" onClick={openCreate} className={PRIMARY_BTN}>
            <span className="material-symbols-outlined text-[18px]">add</span> New Task
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {[
          { label: "Total", value: stats.total, icon: "checklist", tone: "text-slate-700 bg-slate-100" },
          { label: "Completed", value: stats.completed, icon: "task_alt", tone: "text-emerald-700 bg-emerald-100" },
          { label: "Pending", value: stats.pending, icon: "pending_actions", tone: "text-amber-700 bg-amber-100" },
          { label: "Overdue", value: stats.overdue, icon: "warning", tone: "text-rose-700 bg-rose-100" },
        ].map((card) => (
          <div
            key={card.label}
            className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                {card.label}
              </p>
              <p className="text-lg font-bold leading-tight text-on-surface sm:text-xl">{card.value}</p>
            </div>
            <span className={`material-symbols-outlined shrink-0 rounded-lg p-2 text-[18px] ${card.tone}`}>
              {card.icon}
            </span>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest">
        <div className="space-y-2.5 border-b border-outline-variant/20 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
              {viewTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setView(tab.key)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                    view === tab.key
                      ? "bg-primary text-white"
                      : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <label htmlFor="task-sort" className="hidden text-[11px] font-bold uppercase tracking-wide text-on-surface-variant sm:block">
                Sort
              </label>
              <select
                id="task-sort"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                className={FILTER_CLASS}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                search
              </span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks or people..."
                className="w-full rounded-full border border-outline-variant/60 bg-surface-container-lowest py-1.5 pl-9 pr-3 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={FILTER_CLASS}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              className={FILTER_CLASS}
              aria-label="Filter by priority"
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <DateInput
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(event) => setDateFrom(event.target.value)}
                placeholder="From"
                aria-label="From date"
                className="w-32 max-w-full rounded-full border border-outline-variant/60 bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-on-surface-variant">to</span>
              <DateInput
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(event) => setDateTo(event.target.value)}
                placeholder="To"
                aria-label="To date"
                className="w-32 max-w-full rounded-full border border-outline-variant/60 bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("");
                  setPriorityFilter("");
                  setDateFrom("");
                  setDateTo("");
                }}
                className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-1.5 text-xs font-bold text-on-surface-variant transition-colors hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-[15px]">close</span>
                Clear
              </button>
            )}
            <p className="w-full text-[11px] text-on-surface-variant sm:w-auto">
              Date range matches tasks planned or due in the range.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-14 text-center text-sm text-on-surface-variant">Loading tasks...</div>
        ) : filteredTasks.length === 0 ? (
          <div className="py-14 text-center">
            <span className="material-symbols-outlined text-4xl text-on-surface-variant/50">checklist</span>
            <p className="mt-2 text-sm text-on-surface-variant">
              {hasActiveFilters ? "No tasks match your search or filters." : "No tasks found for this view."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/20">
            {pagedTasks.map((task) => {
              const isOverdue =
                task.status !== "Completed" &&
                task.status !== "Cancelled" &&
                task.deadline &&
                new Date(task.deadline) < new Date();
              const slot = normalizeTaskTimeSlot(task.timeSlot);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedTask(task)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2 text-left transition-colors hover:bg-surface-container/60 sm:px-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                >
                  <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2.5">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        task.status === "Completed" ? "bg-emerald-500" : isOverdue ? "bg-rose-500" : "bg-amber-500"
                      }`}
                    />
                    <p
                      className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${
                        task.status === "Completed" ? "text-on-surface-variant line-through" : "text-on-surface"
                      }`}
                      title={task.title}
                    >
                      {task.title}
                    </p>
                  </div>
                  <div className="col-span-2 col-start-1 row-start-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 pl-4 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:flex-nowrap lg:justify-end lg:pl-0 xl:col-start-3">
                    <span className={`shrink-0 rounded px-1.5 py-px text-[10px] font-bold uppercase leading-4 ${STATUS_CLASS[task.status] || ""}`}>
                      {task.status}
                    </span>
                    <span className={`shrink-0 rounded px-1.5 py-px text-[10px] font-bold uppercase leading-4 ${PRIORITY_CLASS[task.priority] || ""}`}>
                      {task.priority}
                    </span>
                    <span className={`hidden shrink-0 rounded px-1.5 py-px text-[10px] font-bold uppercase leading-4 sm:inline-block ${TASK_TIME_SLOT_CLASSES[slot]}`}>
                      {TASK_TIME_SLOT_LABELS[slot]}
                    </span>
                    {task.assignee && (
                      <span className="flex min-w-0 items-center gap-0.5 text-[11px] font-medium text-on-surface-variant">
                        <span className="material-symbols-outlined text-[13px]">person</span>
                        <span className="truncate">{task.assignee.name}</span>
                      </span>
                    )}
                    {task.assignedBy && (
                      <span className="hidden shrink-0 text-[11px] text-on-surface-variant lg:inline">
                        · by {task.assignedBy.name}
                      </span>
                    )}
                    {task.documents?.length > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-on-surface-variant">
                        <span className="material-symbols-outlined text-[13px]">attachment</span>
                        {task.documents.length}
                      </span>
                    )}
                    <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-on-surface-variant">
                      <span className="material-symbols-outlined text-[13px]">chat_bubble</span>
                      {task.comments?.length || 0}
                    </span>
                  </div>
                  <div className="col-start-2 row-start-1 shrink-0 text-right lg:col-start-3 xl:col-start-2 xl:text-center">
                    <p className={`whitespace-nowrap text-[11px] font-bold ${isOverdue ? "text-rose-600" : "text-on-surface-variant"}`}>
                      {task.deadline ? `Due ${formatDate(task.deadline)}` : `Planned ${formatDate(task.plannedDate)}`}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {!loading && (
          <Pagination
            currentPage={currentPage}
            totalItems={filteredTasks.length}
            itemsPerPage={15}
            onPageChange={setCurrentPage}
          />
        )}
      </section>

      {showCreate && (
        <Modal
          title="Create Task"
          subtitle="Plan the work and assign it to yourself or your team."
          icon={<span className="material-symbols-outlined text-[20px]">add_task</span>}
          size="md"
          onClose={() => {
            if (!creating) setShowCreate(false);
          }}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <ModalActionButton
                type="button"
                onClick={() => setShowCreate(false)}
                disabled={creating}
                className={SECONDARY_BTN}
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="task-create-form"
                disabled={creating || createTitleOverLimit || Boolean(createTitleError)}
                className={PRIMARY_BTN}
              >
                {creating ? "Creating..." : "Create Task"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="task-create-form" onSubmit={createTask} className="space-y-3">
            <TaskFormFields
              form={form}
              setForm={setForm}
              includeAssignee
              includeStatus
              assigneeOptions={assigneeOptions}
              hasTeam={hasTeam}
            />
            <TaskDocumentsField
              inputId="task-create-documents"
              onFilesSelected={(event) => setCreateFiles(Array.from(event.target.files || []))}
              pendingFiles={createFiles}
              helperText="Attach files to this task. You can also add more later."
            />
          </form>
        </Modal>
      )}

      {selectedTask && (
        <TaskDetailModal
          key={selectedTask.id}
          task={selectedTask}
          token={token}
          onClose={() => setSelectedTask(null)}
          onChanged={handleChanged}
          canManage={isAdmin}
          currentUserId={user.id}
          canWrite={canWrite}
          assigneeOptions={assigneeOptions}
          hasTeam={hasTeam}
        />
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading tasks...</div>}>
      <TasksPageContent />
    </Suspense>
  );
}
