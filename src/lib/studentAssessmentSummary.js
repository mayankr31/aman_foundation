import { prisma } from "@/lib/prisma";
import { currentSession, deriveSession } from "@/data/assessmentOptions";

export const SUMMARY_PHASES = ["BASELINE", "MIDLINE", "ENDLINE"];
const PASS_RATIO = 0.7;
const CURRENT_PHASE_ORDER = ["ENDLINE", "MIDLINE", "BASELINE"];
const UNQUALIFIED_KEY = "__UNQUALIFIED";
const UNQUALIFIED_LEVEL = "Below Emergent";

function round(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Highest FLN category the student qualifies for. A category qualifies when the
 * student scores at least 70% of that category's total marks. Mirrors the
 * tracking logic used by the fellow/school student-data reports.
 */
function resolveFlnLevel(flnResponses, categories) {
  if (!flnResponses?.length) return null;

  const perCategoryScore = {};
  for (const response of flnResponses) {
    const categoryId = response.flnQuestion?.categoryId;
    if (!categoryId) continue;
    perCategoryScore[categoryId] =
      (perCategoryScore[categoryId] || 0) + (response.score || 0);
  }

  let resolved = null;
  for (const category of categories) {
    const maxMarks = (category.questions || []).reduce(
      (sum, question) => sum + (question.marks || 0),
      0
    );
    if (maxMarks <= 0) continue;
    const scored = perCategoryScore[category.id] || 0;
    if (scored / maxMarks >= PASS_RATIO) {
      resolved = category;
    }
  }
  return resolved;
}

function summarizeForm(form, categories, totalMaxMarks) {
  const flnResponses = form.flnResponses || [];
  if (!flnResponses.length) return null;

  const score = flnResponses.reduce(
    (sum, response) => sum + (Number(response.score) || 0),
    0
  );
  const category = resolveFlnLevel(flnResponses, categories);

  return {
    date: form.date,
    score: round(score, 1),
    maxScore: totalMaxMarks,
    scorePercent:
      totalMaxMarks > 0 ? round((score / totalMaxMarks) * 100, 1) : null,
    // A student who did not clear the lowest category is still on the
    // progression ladder — label them below Emergent rather than blank.
    level: category?.name || UNQUALIFIED_LEVEL,
    levelKey: category?.id || UNQUALIFIED_KEY,
    levelOrder: category?.order ?? -1,
  };
}

/**
 * Builds a per-student Reading Fluency summary for Baseline, Midline and
 * Endline within one academic session.
 *
 * Returns: { [studentId]: { session, phases, currentLevel, growth } }
 */
export async function getStudentAssessmentSummaries({
  students,
  source = "school",
  session,
}) {
  const studentIds = (students || []).map((student) => student.id).filter(Boolean);
  if (!studentIds.length) return {};

  const academicSession = session || currentSession();
  const isAfterSchool = source === "afterSchool";

  const [categories, forms] = await Promise.all([
    prisma.FLNCategory.findMany({
      include: { questions: true },
      orderBy: { order: "asc" },
    }),
    isAfterSchool
      ? prisma.AfterSchoolAssessmentForm.findMany({
          where: { studentId: { in: studentIds } },
          include: {
            flnResponses: {
              include: {
                flnQuestion: {
                  include: {
                    category: { select: { id: true, name: true, order: true } },
                  },
                },
              },
            },
          },
          orderBy: { date: "asc" },
        })
      : prisma.AssessmentForm.findMany({
          where: { studentId: { in: studentIds } },
          include: {
            flnResponses: {
              include: {
                flnQuestion: {
                  include: {
                    category: { select: { id: true, name: true, order: true } },
                  },
                },
              },
            },
          },
          orderBy: { date: "asc" },
        }),
  ]);

  const totalMaxMarks = categories.reduce(
    (total, category) =>
      total +
      (category.questions || []).reduce(
        (sum, question) => sum + (question.marks || 0),
        0
      ),
    0
  );

  // Keep the latest form per student + phase in the selected session.
  const latestForms = new Map();
  for (const form of forms) {
    if (!SUMMARY_PHASES.includes(form.assessmentType)) continue;
    if (deriveSession(form.date) !== academicSession) continue;

    const key = `${form.studentId}|${form.assessmentType}`;
    const existing = latestForms.get(key);
    if (!existing || new Date(form.date) > new Date(existing.date)) {
      latestForms.set(key, form);
    }
  }

  const result = {};
  for (const studentId of studentIds) {
    const phases = { BASELINE: null, MIDLINE: null, ENDLINE: null };

    for (const phase of SUMMARY_PHASES) {
      const form = latestForms.get(`${studentId}|${phase}`);
      if (!form) continue;
      phases[phase] = summarizeForm(form, categories, totalMaxMarks);
    }

    const currentPhase = CURRENT_PHASE_ORDER.find(
      (phase) => phases[phase]?.levelKey
    );
    const current = currentPhase ? phases[currentPhase] : null;

    result[studentId] = {
      session: academicSession,
      source,
      phases,
      currentLevel: current
        ? {
            phase: currentPhase,
            level: current.level,
            levelKey: current.levelKey,
            levelOrder: current.levelOrder,
            scorePercent: current.scorePercent,
            date: current.date,
          }
        : null,
      growth: SUMMARY_PHASES.map((phase) => ({
        phase,
        scorePercent: phases[phase]?.scorePercent ?? null,
        level: phases[phase]?.level ?? null,
        levelOrder: phases[phase]?.levelOrder ?? null,
      })),
    };
  }

  return result;
}
