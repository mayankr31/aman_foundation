import { prisma } from "@/lib/prisma";
import { currentSession, deriveSession } from "@/data/assessmentOptions";
import { summarizeFormLevels } from "@/lib/assessmentLevels";

export const SUMMARY_PHASES = ["BASELINE", "MIDLINE", "ENDLINE"];
const CURRENT_PHASE_ORDER = ["ENDLINE", "MIDLINE", "BASELINE"];

/**
 * Builds a per-student learning summary for Baseline, Midline and Endline
 * within one academic session.
 *
 * Returns: {
 *   [studentId]: {
 *     session, source, phases,
 *     currentLevel,   // reading fluency (highest qualified category)
 *     currentSubjects,// latest subject levels
 *     growth
 *   }
 * }
 */
function summarizeForm(form, categories, totalMaxMarks) {
  const levels = summarizeFormLevels(form, categories);
  const hasFln = (form.flnResponses || []).length > 0;
  if (!hasFln && levels.subjects.length === 0) return null;

  return {
    date: form.date,
    score: levels.rfScore,
    maxScore: totalMaxMarks,
    scorePercent: levels.rfPercent,
    // A student who did not clear the lowest category is still on the
    // progression ladder — label them below Emergent rather than blank.
    level: levels.rfLevel,
    levelKey: levels.rfLevelKey,
    levelOrder: levels.rfLevelOrder,
    subjects: levels.subjects,
  };
}

export async function getStudentAssessmentSummaries({
  students,
  source = "school",
  session,
}) {
  const studentIds = (students || []).map((student) => student.id).filter(Boolean);
  if (!studentIds.length) return {};

  const academicSession = session || currentSession();
  const isAfterSchool = source === "afterSchool";

  // Narrow the query to the selected academic session (April → March) so the
  // org-wide lists do not load every historical form and response.
  const [startYear, endYear] = String(academicSession).split("-").map(Number);
  const sessionDateFilter =
    Number.isFinite(startYear) && Number.isFinite(endYear)
      ? { gte: new Date(startYear, 3, 1), lt: new Date(endYear, 3, 1) }
      : undefined;
  const where = {
    studentId: { in: studentIds },
    ...(sessionDateFilter ? { date: sessionDateFilter } : {}),
  };

  const [categories, forms] = await Promise.all([
    prisma.FLNCategory.findMany({
      include: { questions: true },
      orderBy: { order: "asc" },
    }),
    isAfterSchool
      ? prisma.AfterSchoolAssessmentForm.findMany({
          where,
          include: {
            subjectResponses: {
              include: {
                subjectTemplate: { select: { id: true, name: true, order: true } },
              },
            },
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
          where,
          include: {
            subjectResponses: {
              include: {
                subjectTemplate: { select: { id: true, name: true, order: true } },
              },
            },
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

    const currentLevelPhase = CURRENT_PHASE_ORDER.find(
      (phase) => phases[phase]?.levelKey
    );
    const currentLevelData = currentLevelPhase ? phases[currentLevelPhase] : null;

    // Subject levels can be recorded without a reading-fluency score (and vice
    // versa), so resolve their latest phase independently.
    const currentSubjectsPhase = CURRENT_PHASE_ORDER.find(
      (phase) => phases[phase]?.subjects?.length
    );
    const currentSubjectsData = currentSubjectsPhase
      ? phases[currentSubjectsPhase]
      : null;

    result[studentId] = {
      session: academicSession,
      source,
      phases,
      currentLevel: currentLevelData
        ? {
            phase: currentLevelPhase,
            level: currentLevelData.level,
            levelKey: currentLevelData.levelKey,
            levelOrder: currentLevelData.levelOrder,
            scorePercent: currentLevelData.scorePercent,
            date: currentLevelData.date,
          }
        : null,
      currentSubjects: currentSubjectsData?.subjects || [],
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

