import { validateDateOrder } from "@/lib/validation";
import { getISTDateKey } from "@/lib/time";

/** Deadline is mandatory for every task and cannot fall before the planned date. */
export function validateTaskDeadline(plannedDate, deadline) {
  if (!deadline || !String(deadline).trim()) {
    return "Deadline is required.";
  }
  return validateDateOrder(
    plannedDate || getISTDateKey(),
    deadline,
    { startLabel: "Planned date", endLabel: "Deadline" }
  );
}
