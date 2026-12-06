// Academic session is derived from the assessment date: months from April
// onwards belong to the session starting that year, Jan-Mar to the previous.
export const ACADEMIC_YEAR_START_MONTH = 3; // April (0-indexed)

export function deriveSession(dateOrString) {
  const d = new Date(dateOrString);
  const startYear = d.getMonth() >= ACADEMIC_YEAR_START_MONTH ? d.getFullYear() : d.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

export function currentSession() {
  return deriveSession(new Date());
}

// Most recent academic sessions, newest first (e.g. ["2026-2027", "2025-2026"]).
export function recentSessions(count = 4, from = new Date()) {
  const current = deriveSession(from);
  const startYear = parseInt(current.slice(0, 4), 10);
  return Array.from(
    { length: count },
    (_, index) => `${startYear - index}-${startYear - index + 1}`
  );
}

// Canonical progression order for subject assessment levels. This is the
// intended low-to-high order and is independent of the order stored in the
// SubjectAssessmentTemplate.options array.
export const LEVEL_ORDER = [
  "beginner",
  "letter",
  "words",
  "paragraph (std 1 level text)",
  "paragraph (std 2 level text)",
  "number recognition (1-9)",
  "number recognition (11-99)",
  "subtraction",
  "division",
];

const LAST_KEYS = new Set(["absent", "unknown", "n/a", "na"]);

function orderIndex(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (!key) return -1;
  if (LAST_KEYS.has(key)) return LEVEL_ORDER.length + 1;
  const idx = LEVEL_ORDER.indexOf(key);
  return idx === -1 ? LEVEL_ORDER.length : idx;
}

// Returns a new array of the options sorted by the canonical progression.
export function sortSubjectOptions(options = []) {
  return [...options].sort((a, b) => {
    const diff = orderIndex(a) - orderIndex(b);
    if (diff !== 0) return diff;
    return String(a).localeCompare(String(b));
  });
}
