"use client";

import DateInput from "@/components/ui/DateInput";
import SearchableSelect from "@/components/ui/SearchableSelect";
import FilePreviewLink from "@/components/files/FilePreviewLink";
import {
  TASK_TITLE_MAX_CHARS,
  TASK_TITLE_MAX_WORDS,
  countTaskTitleWords,
  validateTaskTitle,
} from "@/lib/taskTitle";
import {
  TASK_TIME_SLOTS,
  TASK_TIME_SLOT_LABELS,
} from "@/lib/taskSlots";

export const TASK_STATUSES = ["Pending", "In Progress", "Completed", "Blocked", "Cancelled"];
export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export const TASK_FIELD_CLASS =
  "w-full rounded-lg border border-outline-variant bg-transparent px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-60";
export const TASK_LABEL_CLASS = "text-[11px] font-bold uppercase tracking-wide text-on-surface-variant";

export function toDateInput(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

/** Title input with the shared character/word limit counter. */
export function TaskTitleInput({ value, onChange, label = "Title" }) {
  const words = countTaskTitleWords(value);
  const overChars = String(value || "").length > TASK_TITLE_MAX_CHARS;
  const overWords = words > TASK_TITLE_MAX_WORDS;
  const error = overChars || overWords ? validateTaskTitle(value) : null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <label className={TASK_LABEL_CLASS}>{label}</label>
        <span className={`text-[11px] font-medium ${overChars || overWords ? "text-error" : "text-on-surface-variant"}`}>
          {String(value || "").length}/{TASK_TITLE_MAX_CHARS} chars · {words}/{TASK_TITLE_MAX_WORDS} words
        </span>
      </div>
      <input
        value={value}
        maxLength={TASK_TITLE_MAX_CHARS}
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g. Submit monthly school attendance report"
        aria-invalid={Boolean(error)}
        className={TASK_FIELD_CLASS}
      />
      {error ? (
        <p className="text-[11px] font-medium text-error">{error}</p>
      ) : (
        <p className="text-[11px] text-on-surface-variant">
          Keep it short — up to {TASK_TITLE_MAX_WORDS} words or {TASK_TITLE_MAX_CHARS} characters.
        </p>
      )}
    </div>
  );
}

/**
 * Shared task form used by the Tasks page (create + edit) and Monthly Planner
 * add-task modal so all task forms keep the same layout and validation.
 */
export default function TaskFormFields({
  form,
  setForm,
  includeAssignee = false,
  assigneeOptions = [],
  hasTeam = false,
  includeStatus = false,
  titleLabel = "Title",
}) {
  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-3">
      <TaskTitleInput
        value={form.title}
        onChange={(value) => updateField("title", value)}
        label={titleLabel}
      />

      <div className="flex flex-col gap-1">
        <label className={TASK_LABEL_CLASS}>Description</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(event) => updateField("description", event.target.value)}
          placeholder="Add context, links or acceptance criteria..."
          className={TASK_FIELD_CLASS}
        />
      </div>

      {includeAssignee && (
        <div className="flex flex-col gap-1">
          <label className={TASK_LABEL_CLASS}>Assign To</label>
          <SearchableSelect
            value={form.assigneeId || ""}
            onChange={(value) => updateField("assigneeId", value)}
            options={assigneeOptions}
            placeholder="Select a person"
            searchPlaceholder="Search people..."
            emptyText="No matching people"
          />
          {hasTeam && (
            <p className="text-[11px] text-on-surface-variant">
              You can assign tasks to people who report to you.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {includeStatus && (
          <div className="flex flex-col gap-1">
            <label className={TASK_LABEL_CLASS}>Status</label>
            <select
              value={form.status || "Pending"}
              onChange={(event) => updateField("status", event.target.value)}
              className={TASK_FIELD_CLASS}
            >
              {TASK_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className={TASK_LABEL_CLASS}>Priority</label>
          <select
            value={form.priority || "Medium"}
            onChange={(event) => updateField("priority", event.target.value)}
            className={TASK_FIELD_CLASS}
          >
            {TASK_PRIORITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={TASK_LABEL_CLASS}>Time Slot</label>
          <select
            value={form.timeSlot}
            onChange={(event) => updateField("timeSlot", event.target.value)}
            className={TASK_FIELD_CLASS}
          >
            {TASK_TIME_SLOTS.map((slot) => (
              <option key={slot} value={slot}>
                {TASK_TIME_SLOT_LABELS[slot]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={TASK_LABEL_CLASS}>Planned Date</label>
          <DateInput
            value={form.plannedDate}
            onChange={(event) => updateField("plannedDate", event.target.value)}
            className={`${TASK_FIELD_CLASS} w-full`}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className={TASK_LABEL_CLASS}>
            Deadline<span className="text-error ml-0.5">*</span>
          </label>
          <DateInput
            min={form.plannedDate || undefined}
            value={form.deadline}
            onChange={(event) => updateField("deadline", event.target.value)}
            className={`${TASK_FIELD_CLASS} w-full`}
            required
          />
        </div>
      </div>
    </div>
  );
}

/** Shared Documents block for create/edit task modals. */
export function TaskDocumentsField({
  inputId,
  onFilesSelected,
  helperText,
  pendingFiles = [],
  documents = [],
  onRemoveDocument,
  showRemove = false,
  disabled = false,
  hideInput = false,
}) {
  return (
    <div className="flex flex-col gap-1">
      {!hideInput && (
        <>
          <label className={TASK_LABEL_CLASS} htmlFor={inputId}>Documents</label>
          <input
            id={inputId}
            type="file"
            multiple
            disabled={disabled}
            onChange={onFilesSelected}
            className="block w-full text-xs text-on-surface-variant file:mr-3 file:rounded-full file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-[11px] file:font-bold file:text-white disabled:opacity-60"
          />
        </>
      )}
      {helperText && (
        <p className="text-[11px] text-on-surface-variant">{helperText}</p>
      )}
      {pendingFiles.length > 0 && (
        <p className="text-[11px] text-on-surface-variant">
          {pendingFiles.length} file(s) will be uploaded with the task.
        </p>
      )}
      {documents.length > 0 && (
        <div className="mt-1 space-y-1.5">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center gap-2 rounded-lg bg-surface-container-low/70 px-2.5 py-1.5"
            >
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">description</span>
              <FilePreviewLink
                href={doc.url}
                name={doc.name}
                className="min-w-0 flex-1 truncate text-xs font-medium text-blue-600 hover:underline"
              >
                {doc.name}
              </FilePreviewLink>
              {showRemove && (
                <button
                  type="button"
                  onClick={() => onRemoveDocument?.(doc)}
                  className="shrink-0 text-rose-500 transition-colors hover:text-rose-700"
                  aria-label={`Remove ${doc.name}`}
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
