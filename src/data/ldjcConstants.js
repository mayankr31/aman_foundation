export const LDJC_TITLE_CATEGORIES = {
  C: { label: "Connect", count: 5 },
  E: { label: "Envision", count: 5 },
  P: { label: "Plan", count: 5 },
  X: { label: "Execute", count: 5 },
  R: { label: "Reflect", count: 5 },
};

export const LDJC_TITLES = (() => {
  const result = [];
  for (const [category, { count }] of Object.entries(LDJC_TITLE_CATEGORIES)) {
    for (let i = 1; i <= count; i++) {
      result.push(`${category}${i}`);
    }
  }
  return result;
})();

export const LDJC_LEVELS = ["Novice", "Beginner", "Proficient", "Advanced"];

export const LDJC_RATING_OPTIONS = [
  "Additional Support Required",
  "Some progress meet but additional support required",
  "Expected progress made",
  "Significant progress made",
];

export const LDJC_SECTIONS = {
  leadingClassroom: "Leading the classroom",
  leadingMyself: "Leading myself",
  visitingHomes: "Visiting Homes and Communities",
  schoolDevelopment: "School Development",
  y2Fellow: "(Only for Y2 Fellows)\na. Change Projects\nb. Post-Fellowship Clarity",
};

/*
 * Question definitions:
 * - type: "text" = textarea with bullet points
 * - type: "titles" = Leading Myself title+level selections
 * - type: "rating" = dropdown rating
 *
 * For sections like "leadingMyself" that are soms titles and soms text,
 * the type is set on the section level in the LDJC_QUESTIONS array.
 */

export const LDJC_QUESTIONS = [
  // Q1: Where am I starting the year?
  {
    id: "Q1",
    label: "Q1. Where am I starting the year?",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q2: What is my Mid Year target?
  {
    id: "Q2",
    label: "Q2. What is my Mid Year target?",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q3: How do I intend to work towards the goal?
  {
    id: "Q3",
    label: "Q3. How do I intend to work towards the goal?",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "text" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q4: Self Reflection progress made my MidLine
  {
    id: "Q4",
    label: "Q4. Self Reflection progress made my MidLine",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q5: Self Rating
  {
    id: "Q5",
    label: "Q5. Self Rating",
    sections: [
      { key: "leadingClassroom", type: "rating" },
      { key: "leadingMyself", type: "rating" },
      { key: "visitingHomes", type: "rating" },
      { key: "schoolDevelopment", type: "rating" },
    ],
  },
  // Q6: Manager Reflection
  {
    id: "Q6",
    label: "Q6. Manager Reflection",
    isManagerOnly: true,
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q7: Manager rating
  {
    id: "Q7",
    label: "Q7. Manager Rating",
    isManagerOnly: true,
    sections: [
      { key: "leadingClassroom", type: "rating" },
      { key: "leadingMyself", type: "rating" },
      { key: "visitingHomes", type: "rating" },
      { key: "schoolDevelopment", type: "rating" },
    ],
  },
  // Q8: What will be my end of the year target?
  {
    id: "Q8",
    label: "Q8. What will be my end of the year target?",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q9: How do I intend to work towards the goal?
  {
    id: "Q9",
    label: "Q9. How do I intend to work towards the goal?",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "text" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q10: Self Reflection Progress made by endline
  {
    id: "Q10",
    label: "Q10. Self Reflection Progress made by endline",
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q11: Self Rating
  {
    id: "Q11",
    label: "Q11. Self Rating",
    sections: [
      { key: "leadingClassroom", type: "rating" },
      { key: "leadingMyself", type: "rating" },
      { key: "visitingHomes", type: "rating" },
      { key: "schoolDevelopment", type: "rating" },
    ],
  },
  // Q12: Manager Reflection
  {
    id: "Q12",
    label: "Q12. Manager Reflection",
    isManagerOnly: true,
    sections: [
      { key: "leadingClassroom", type: "text" },
      { key: "leadingMyself", type: "titles" },
      { key: "visitingHomes", type: "text" },
      { key: "schoolDevelopment", type: "text" },
    ],
  },
  // Q13: Manager Rating
  {
    id: "Q13",
    label: "Q13. Manager Rating",
    isManagerOnly: true,
    sections: [
      { key: "leadingClassroom", type: "rating" },
      { key: "leadingMyself", type: "rating" },
      { key: "visitingHomes", type: "rating" },
      { key: "schoolDevelopment", type: "rating" },
    ],
  },
];

export function getDefaultLdjcResponses() {
  const obj = {};
  for (const q of LDJC_QUESTIONS) {
    obj[q.id] = {};
    for (const s of q.sections) {
      if (s.type === "titles") {
        obj[q.id][s.key] = [];
      } else if (s.type === "rating") {
        obj[q.id][s.key] = "";
      } else {
        obj[q.id][s.key] = "";
      }
    }
    obj[q.id].y2Fellow = "";
  }
  return obj;
}

// Questions the fellow owns vs questions only the reporting manager owns.
export const LDJC_MANAGER_QUESTION_IDS = LDJC_QUESTIONS.filter(
  (q) => q.isManagerOnly === true
).map((q) => q.id);

export const LDJC_FELLOW_QUESTION_IDS = LDJC_QUESTIONS.filter(
  (q) => q.isManagerOnly !== true
).map((q) => q.id);

export const LDJC_STATUS = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  REVIEWED: "REVIEWED",
  PARTIALLY_LOCKED: "PARTIALLY_LOCKED",
  LOCKED: "LOCKED",
};

export const LDJC_STATUS_LABELS = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  REVIEWED: "Reviewed",
  PARTIALLY_LOCKED: "Partially Locked",
  LOCKED: "Locked",
};

export const LDJC_PHASE = {
  MID_YEAR: "MID_YEAR",
  END_YEAR: "END_YEAR",
};

export const LDJC_PHASE_LABELS = {
  MID_YEAR: "Mid-Year",
  END_YEAR: "End-of-Year",
};

export const LDJC_MID_YEAR_QUESTION_IDS = [
  "Q1",
  "Q2",
  "Q3",
  "Q4",
  "Q5",
  "Q6",
  "Q7",
];

export const LDJC_END_YEAR_QUESTION_IDS = [
  "Q8",
  "Q9",
  "Q10",
  "Q11",
  "Q12",
  "Q13",
];

export function getLdjcQuestionPhase(questionId) {
  return LDJC_MID_YEAR_QUESTION_IDS.includes(questionId)
    ? LDJC_PHASE.MID_YEAR
    : LDJC_PHASE.END_YEAR;
}

export function getLdjcPhaseQuestionIds(phase) {
  return phase === LDJC_PHASE.MID_YEAR
    ? LDJC_MID_YEAR_QUESTION_IDS
    : LDJC_END_YEAR_QUESTION_IDS;
}

/**
 * Copies only the allowed question blocks from `incoming` over `existing`.
 * Used so a fellow save can never overwrite manager answers and a manager
 * review can never overwrite fellow answers.
 */
export function mergeLdjcResponses(existing, incoming, questionIds) {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...existing }
      : {};
  const source =
    incoming && typeof incoming === "object" && !Array.isArray(incoming)
      ? incoming
      : {};

  for (const id of questionIds) {
    if (source[id] === undefined) continue;
    base[id] = source[id];
  }
  return base;
}
