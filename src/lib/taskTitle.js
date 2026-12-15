// Shared task-title limits.
//
// Kept free of Prisma/server-only imports so both client forms (Tasks page,
// MonthlyPlanner) and API routes can validate against exactly the same rule.
// `@/lib/tasks` re-exports these helpers for server code that already imports
// the task utilities from there.

export const TASK_TITLE_MAX_CHARS = 100;
export const TASK_TITLE_MAX_WORDS = 12;

export function countTaskTitleWords(value) {
  return String(value ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Returns an error message when the title breaks the shared limit, otherwise
 * null. Blank titles are only rejected when `required` is true.
 */
export function validateTaskTitle(value, { required = false } = {}) {
  const title = String(value ?? "").trim();
  if (!title) return required ? "Task title is required." : null;
  if (title.length > TASK_TITLE_MAX_CHARS) {
    return `Task title must be ${TASK_TITLE_MAX_CHARS} characters or fewer.`;
  }
  if (countTaskTitleWords(title) > TASK_TITLE_MAX_WORDS) {
    return `Task title must be ${TASK_TITLE_MAX_WORDS} words or fewer.`;
  }
  return null;
}
