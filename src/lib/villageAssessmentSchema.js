// Shared schema, option lists and validation for the Village Assessment form.
// Client-safe: used by the form, API routes and participant village validation.

import { toTenDigit, validateMobile } from "@/lib/validation";

export const COMMUNITY_TYPES = [
  "Farmers",
  "Agricultural Labourers",
  "Artisans / Handicraft Workers",
  "Fishermen",
  "Daily Wage Workers",
  "Government Employees",
  "Private Sector Employees",
  "Weavers / Handloom Workers",
  "Construction Workers",
  "Industrial Workers",
  "Scheduled Tribe",
  "Migrant Community",
  "Missed Out Communities",
];

export const MIGRANT_TYPES = ["Work-Based", "Seasonal", "Permanent"];

export const OCCUPATIONS = [
  "Agriculture & Allied Activities",
  "Livestock & Animal Husbandry",
  "Labor & Daily Wage Work",
  "Banjara / Trading Community",
  "Performing Arts (Folk Dance, Music)",
  "Hunting & Gathering",
  "Handicrafts / Artisans",
  "Weaving & Textile",
  "Other",
];

export const WATER_SOURCES = ["Piped Water", "Borewell", "Well", "River/Pond", "Other"];

export const HEALTH_FACILITIES = [
  "Primary Health Center",
  "Sub-Center",
  "Private Clinic",
  "None",
];

export const HEALTH_ISSUES = [
  "Malnutrition",
  "Maternal Health",
  "Waterborne Diseases",
  "Typhoid",
  "Cholera",
  "Anemia",
  "Tuberculosis",
  "Cancer",
  "HIV",
  "Poor menstrual hygiene",
  "Dengue",
  "Malaria",
  "Chikungunya",
  "Silicosis",
  "Other",
];

export const CHALLENGES = [
  "Lack of Water",
  "Poor Roads & Connectivity",
  "Unemployment & Lack of Job Opportunities",
  "Poor Healthcare Facilities",
  "Education Gaps & Lack of Schools",
  "Poor Sanitation & Waste Management",
  "Lack of Irrigation Facilities for Farmers",
  "Deforestation & Environmental Issues",
  "Migration of Youth to Cities",
  "Other",
];

export const WORK_NEEDED = [
  "Education",
  "Water & Sanitation",
  "Livelihood Support",
  "Infrastructure Development",
  "Women’s Health",
  "Rural Development/ Community Assets Development",
  "Other",
];

export const DATA_SOURCES = [
  "Gram Panchayat",
  "Village Head / Gaon Burah",
  "ASHA / Anganwadi Worker",
  "Community Focus Group",
  "Block Development Office",
];

export const POPULATION_OPTIONS = ["<500", "500-1000", "1000-5000", ">5000"];
export const HOUSEHOLD_OPTIONS = ["<50", "50-100", "100-500", ">500"];
export const YES_NO = ["Yes", "No"];
export const ROAD_OPTIONS = ["Paved", "Gravel/Dirt", "No Road"];
export const TRANSPORT_OPTIONS = ["Regular", "Occasional", "Not Available"];
export const SCHOOL_OPTIONS = ["Within Village", "<2 km", "2-5 km", ">5 km"];
export const QUARTER_OPTIONS = [
  "April–June",
  "July–September",
  "October–December",
  "January–March",
];

export const STEP_FIELDS = {
  1: [
    "villageName",
    "locationDetails",
    "villageHeadName",
    "villageHeadPhone",
    "visitDate",
    "population",
    "households",
  ],
  2: [
    "communityTypes",
    "migrantType",
    "communityCulture",
    "topOccupations",
    "migrationPatterns",
    "disasterVulnerability",
  ],
  3: [
    "waterSources",
    "waterYearRound",
    "roadConnectivity",
    "publicTransport",
    "nearestSchool",
    "ashaAvailable",
    "healthFacility",
    "healthIssues",
  ],
  4: [
    "ngoWorking",
    "shgPresence",
    "biggestChallenges",
    "workNeeded",
    "previousWork",
    "preferredQuarter",
    "emergencyName",
    "emergencyPhone",
    "dataSource",
    "surveyorName",
    "surveyDate",
    "partnerOrg",
  ],
};

export function normalizeVillageName(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

export function villageNameKey(value) {
  return normalizeVillageName(value).toLowerCase();
}

export function todayIsoDate() {
  return new Date().toISOString().split("T")[0];
}

export function createEmptyVillageAssessment() {
  const today = todayIsoDate();
  return {
    villageName: "",
    locationDetails: "",
    villageHeadName: "",
    villageHeadPhone: "",
    visitDate: today,
    population: "",
    households: "",
    communityTypes: [],
    migrantType: "Work-Based",
    communityCulture: "",
    topOccupations: [],
    migrationPatterns: "",
    disasterVulnerability: "",
    disasterDetails: "",
    waterSources: [],
    waterYearRound: "",
    roadConnectivity: "",
    publicTransport: "",
    nearestSchool: "",
    ashaAvailable: "",
    healthFacility: [],
    healthIssues: [],
    ngoWorking: "",
    shgPresence: "",
    biggestChallenges: [],
    workNeeded: [],
    previousWork: "",
    preferredQuarter: "",
    emergencyName: "",
    emergencyPhone: "",
    dataSource: "Gram Panchayat",
    surveyorName: "",
    surveyDate: today,
    partnerOrg: "Aman Foundation",
  };
}

export function assessmentToFormValues(assessment) {
  const base = createEmptyVillageAssessment();
  if (!assessment) return base;
  const source = assessment.responses && typeof assessment.responses === "object"
    ? assessment.responses
    : assessment;
  const merged = { ...base, ...source };
  merged.villageName = assessment.villageName ?? source.villageName ?? "";
  merged.locationDetails = assessment.locationDetails ?? source.locationDetails ?? "";
  merged.visitDate = isoDateOnly(assessment.visitDate ?? source.visitDate) || base.visitDate;
  merged.surveyDate = isoDateOnly(assessment.surveyDate ?? source.surveyDate) || base.surveyDate;
  merged.surveyorName = assessment.surveyorName ?? source.surveyorName ?? "";
  merged.partnerOrg = assessment.partnerOrg ?? source.partnerOrg ?? "Aman Foundation";
  for (const key of [
    "communityTypes",
    "topOccupations",
    "waterSources",
    "healthFacility",
    "healthIssues",
    "biggestChallenges",
    "workNeeded",
  ]) {
    merged[key] = Array.isArray(merged[key]) ? merged[key] : [];
  }
  return merged;
}

function isoDateOnly(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function firstErrorValue(errors) {
  return errors[Object.keys(errors)[0]] || "Invalid village assessment data.";
}

function cleanText(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

function cleanArray(value, allowed) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (allowed.includes(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

/**
 * Validates and normalises a village assessment payload.
 * Returns `{ data, errors }`; `errors` is empty when valid.
 */
export function validateVillageAssessment(input = {}) {
  const errors = {};
  const data = createEmptyVillageAssessment();

  const villageName = normalizeVillageName(input.villageName).slice(0, 100);
  if (!villageName) errors.villageName = "Village name is required.";
  else if (villageName.length < 2) errors.villageName = "Enter a valid village name.";
  data.villageName = villageName;

  data.locationDetails = cleanText(input.locationDetails, 200);
  if (!data.locationDetails) {
    errors.locationDetails = "District, block and panchayat are required.";
  }

  data.villageHeadName = cleanText(input.villageHeadName, 120);
  if (!data.villageHeadName) errors.villageHeadName = "Village head name is required.";

  const headPhoneDigits = toTenDigit(input.villageHeadPhone);
  const headPhoneError = validateMobile(headPhoneDigits, { required: true });
  if (headPhoneError) errors.villageHeadPhone = "Enter a valid 10-digit village head phone number.";
  data.villageHeadPhone = headPhoneDigits;

  const visitDate = isoDateOnly(input.visitDate);
  if (!isValidIsoDate(visitDate)) errors.visitDate = "Visit date is required.";
  data.visitDate = visitDate;

  if (!POPULATION_OPTIONS.includes(input.population)) {
    errors.population = "Select the approximate population.";
  } else data.population = input.population;

  if (!HOUSEHOLD_OPTIONS.includes(input.households)) {
    errors.households = "Select the number of households.";
  } else data.households = input.households;

  data.communityTypes = cleanArray(input.communityTypes, COMMUNITY_TYPES);
  if (data.communityTypes.length === 0) {
    errors.communityTypes = "Select at least one community type.";
  }

  if (data.communityTypes.includes("Migrant Community")) {
    if (!MIGRANT_TYPES.includes(input.migrantType)) {
      errors.migrantType = "Select the migrant community nature.";
    } else data.migrantType = input.migrantType;
  } else {
    data.migrantType = MIGRANT_TYPES.includes(input.migrantType) ? input.migrantType : "Work-Based";
  }

  data.communityCulture = cleanText(input.communityCulture, 1500);
  if (!data.communityCulture) {
    errors.communityCulture = "Describe the community culture and important aspects.";
  }

  data.topOccupations = cleanArray(input.topOccupations, OCCUPATIONS);
  if (data.topOccupations.length === 0) {
    errors.topOccupations = "Select at least one top occupation.";
  } else if (data.topOccupations.length > 3) {
    errors.topOccupations = "Select a maximum of 3 occupations.";
  }

  if (!YES_NO.includes(input.migrationPatterns)) {
    errors.migrationPatterns = "Answer whether there are migration patterns.";
  } else data.migrationPatterns = input.migrationPatterns;

  if (!YES_NO.includes(input.disasterVulnerability)) {
    errors.disasterVulnerability = "Answer whether the village is disaster vulnerable.";
  } else data.disasterVulnerability = input.disasterVulnerability;

  data.disasterDetails = cleanText(input.disasterDetails, 400);

  data.waterSources = cleanArray(input.waterSources, WATER_SOURCES);
  if (data.waterSources.length === 0) {
    errors.waterSources = "Select at least one drinking water source.";
  }

  if (!YES_NO.includes(input.waterYearRound)) {
    errors.waterYearRound = "Answer whether drinking water is available year-round.";
  } else data.waterYearRound = input.waterYearRound;

  if (!ROAD_OPTIONS.includes(input.roadConnectivity)) {
    errors.roadConnectivity = "Select the road connectivity type.";
  } else data.roadConnectivity = input.roadConnectivity;

  if (!TRANSPORT_OPTIONS.includes(input.publicTransport)) {
    errors.publicTransport = "Select public transport availability.";
  } else data.publicTransport = input.publicTransport;

  if (!SCHOOL_OPTIONS.includes(input.nearestSchool)) {
    errors.nearestSchool = "Select the distance to the nearest primary school.";
  } else data.nearestSchool = input.nearestSchool;

  if (!YES_NO.includes(input.ashaAvailable)) {
    errors.ashaAvailable = "Answer whether an ASHA/health worker is available.";
  } else data.ashaAvailable = input.ashaAvailable;

  data.healthFacility = cleanArray(input.healthFacility, HEALTH_FACILITIES);
  if (data.healthFacility.length === 0) {
    errors.healthFacility = "Select at least one nearest health facility.";
  }

  data.healthIssues = cleanArray(input.healthIssues, HEALTH_ISSUES);
  if (data.healthIssues.length === 0) {
    errors.healthIssues = "Select at least one common health issue.";
  }

  if (!YES_NO.includes(input.ngoWorking)) {
    errors.ngoWorking = "Answer whether an NGO is working in the village.";
  } else data.ngoWorking = input.ngoWorking;

  if (!YES_NO.includes(input.shgPresence)) {
    errors.shgPresence = "Answer whether Self-Help Groups are present.";
  } else data.shgPresence = input.shgPresence;

  data.biggestChallenges = cleanArray(input.biggestChallenges, CHALLENGES);
  if (data.biggestChallenges.length === 0) {
    errors.biggestChallenges = "Select at least one village challenge.";
  } else if (data.biggestChallenges.length > 3) {
    errors.biggestChallenges = "Select a maximum of 3 challenges.";
  }

  data.workNeeded = cleanArray(input.workNeeded, WORK_NEEDED);
  if (data.workNeeded.length === 0) {
    errors.workNeeded = "Select at least one kind of work needed.";
  }

  if (!YES_NO.includes(input.previousWork)) {
    errors.previousWork = "Answer whether previous work happened in this village.";
  } else data.previousWork = input.previousWork;

  if (!QUARTER_OPTIONS.includes(input.preferredQuarter)) {
    errors.preferredQuarter = "Select the preferred quarter for working.";
  } else data.preferredQuarter = input.preferredQuarter;

  data.emergencyName = cleanText(input.emergencyName, 120);
  if (!data.emergencyName) errors.emergencyName = "Emergency contact name is required.";

  const emergencyDigits = toTenDigit(input.emergencyPhone);
  const emergencyError = validateMobile(emergencyDigits, { required: true });
  if (emergencyError) errors.emergencyPhone = "Enter a valid 10-digit emergency contact number.";
  data.emergencyPhone = emergencyDigits;

  if (!DATA_SOURCES.includes(input.dataSource)) {
    errors.dataSource = "Select the source of data.";
  } else data.dataSource = input.dataSource;

  data.surveyorName = cleanText(input.surveyorName, 120);
  if (!data.surveyorName) errors.surveyorName = "Surveyor name is required.";

  const surveyDate = isoDateOnly(input.surveyDate);
  if (!isValidIsoDate(surveyDate)) errors.surveyDate = "Survey date is required.";
  data.surveyDate = surveyDate;

  data.partnerOrg = cleanText(input.partnerOrg, 160) || "Aman Foundation";

  return { data, errors };
}

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getVillageAssessmentErrors(input) {
  return validateVillageAssessment(input).errors;
}

export function getStepErrors(data, step) {
  const errors = validateVillageAssessment(data).errors;
  const allowed = new Set(STEP_FIELDS[step] || []);
  const result = {};
  for (const [key, message] of Object.entries(errors)) {
    if (allowed.has(key)) result[key] = message;
  }
  return result;
}

export function firstAssessmentError(errors) {
  return firstErrorValue(errors);
}
