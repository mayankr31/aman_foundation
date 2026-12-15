// Server-side helpers for Village Assessment persistence and participant
// village validation. Do not import from client components.

import { prisma } from "@/lib/prisma";
import {
  normalizeVillageName,
  villageNameKey,
} from "@/lib/villageAssessmentSchema";

export function toAssessmentDate(isoDate) {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function isoDateOnly(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

/** Flattens a DB row into the form/summary shape used by the client. */
export function serializeVillageAssessment(row) {
  if (!row) return null;
  const { responses, ...core } = row;
  const answers = responses && typeof responses === "object" ? responses : {};
  return {
    ...answers,
    ...core,
    visitDate: isoDateOnly(row.visitDate),
    surveyDate: isoDateOnly(row.surveyDate),
  };
}

/**
 * Resolves a village submitted by a participant create/edit form.
 * New values must match a saved Village Assessment (by canonical key).
 * On edit, the participant's existing value is accepted unchanged even if no
 * assessment exists for it, so legacy records stay editable.
 */
export async function resolveParticipantVillage(rawVillage, { legacyVillage = null } = {}) {
  const requested = normalizeVillageName(rawVillage);
  if (!requested) {
    return { value: null, error: "Village is required. Select a village from the Village Assessment list." };
  }

  const assessment = await prisma.villageAssessment.findUnique({
    where: { villageKey: villageNameKey(requested) },
    select: { villageName: true },
  });
  if (assessment) {
    return { value: assessment.villageName, error: null };
  }

  const legacy = normalizeVillageName(legacyVillage);
  if (legacy && villageNameKey(legacy) === villageNameKey(requested)) {
    return { value: legacy, error: null };
  }

  return {
    value: null,
    error: "Select a village from the Village Assessment list. Ask an admin to add the village assessment first.",
  };
}
