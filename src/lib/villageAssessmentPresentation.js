// Formatting helpers for Village Assessment summaries, recommendations and CSV.

export function formatDisplayDate(isoDate) {
  if (!isoDate) return "—";
  const parts = String(isoDate).slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthIdx = parseInt(parts[1], 10) - 1;
  return `${months[monthIdx] || parts[1]} ${parseInt(parts[2], 10)}, ${parts[0]}`;
}

const joinList = (value) => (Array.isArray(value) ? value.filter(Boolean).join(", ") : value || "");

export function buildRecommendations(data) {
  const recs = [];
  const challenges = Array.isArray(data.biggestChallenges) ? data.biggestChallenges : [];
  const workNeeded = Array.isArray(data.workNeeded) ? data.workNeeded : [];
  const healthIssues = Array.isArray(data.healthIssues) ? data.healthIssues : [];

  if (data.shgPresence === "No") {
    recs.push("Initiate Self-Help Group (SHG) mobilization for women’s financial inclusion and livelihood resilience.");
  }
  if (data.ngoWorking === "No") {
    recs.push("High priority for Aman Foundation entry: no active NGO intervention currently reported in this village.");
  }
  if (workNeeded.includes("Education") || data.nearestSchool === "2-5 km" || data.nearestSchool === ">5 km") {
    recs.push("Establish community learning/remedial centers and transport support due to primary school distance.");
  }
  if (workNeeded.includes("Livelihood Support") || challenges.includes("Lack of Irrigation Facilities for Farmers")) {
    recs.push("Introduce climate-resilient agriculture training, micro-irrigation support, and skill development for youth.");
  }
  if (healthIssues.includes("Malnutrition") || healthIssues.includes("Maternal Health") || healthIssues.includes("Anemia")) {
    recs.push("Coordinate nutrition awareness drives and maternal health camps alongside local ASHA workers.");
  }
  if (data.preferredQuarter) {
    recs.push(`Schedule baseline project rollout during the community-preferred window: ${data.preferredQuarter}.`);
  }
  if (recs.length === 0) {
    recs.push("Complete field verification with the Village Head and Gram Panchayat to finalize program charter.");
  }
  return recs;
}

export function buildSummaryGroups(data) {
  const communityTypes = Array.isArray(data.communityTypes) ? data.communityTypes : [];
  const communityRows = [
    ["Community Types", joinList(communityTypes)],
  ];
  if (communityTypes.includes("Migrant Community")) {
    communityRows.push(["Migrant Community", data.migrantType || "Work-Based"]);
  }
  communityRows.push(
    ["Community Culture and Aspects", data.communityCulture],
    ["Top three occupations", joinList(data.topOccupations)],
    ["Any Migration Patterns", data.migrationPatterns],
    ["Disaster Vulnerability?", data.disasterVulnerability]
  );

  const infrastructureRows = [];
  if (data.disasterVulnerability === "Yes") {
    infrastructureRows.push(["Details of Disaster Vulnerability", data.disasterDetails || "Specified"]);
  }
  infrastructureRows.push(
    ["Available Drinking Water Sources", joinList(data.waterSources)],
    ["Drinking water available year-round?", data.waterYearRound],
    ["Type of Road Connectivity", data.roadConnectivity],
    ["Public Transport Availability", data.publicTransport],
    ["Nearest Primary School", data.nearestSchool],
    ["Availability of ASHA/Health Worker", data.ashaAvailable],
    ["Nearest Health Facility", joinList(data.healthFacility)],
    ["Common Health Issues", joinList(data.healthIssues)],
    ["Any NGO working there?", data.ngoWorking],
    ["Presence of SHGs", data.shgPresence],
    ["Biggest Challenges Faced by the Village", joinList(data.biggestChallenges)],
    ["What Kind of Work is Needed?", joinList(data.workNeeded)],
    ["Previous Work in This Village?", data.previousWork],
    ["Preferred quarter for working", data.preferredQuarter],
    ["Emergency Contact Name", data.emergencyName],
    ["Emergency Contact Number", data.emergencyPhone]
  );

  return [
    {
      title: "Demographic information",
      rows: [
        ["Village Name", data.villageName],
        ["District / Block / Panchayat", data.locationDetails],
        ["Village Head Name", data.villageHeadName],
        ["Village Head Phone Number", data.villageHeadPhone],
        ["Visit Date", formatDisplayDate(data.visitDate)],
        ["Population", data.population],
        ["Households", data.households],
      ],
    },
    { title: "Community Details", rows: communityRows },
    { title: "Infrastructure & basic details", rows: infrastructureRows },
    {
      title: "Data source & surveyor details",
      rows: [
        ["Source of Data", data.dataSource],
        ["Name of Surveyor", data.surveyorName],
        ["Date of Survey", formatDisplayDate(data.surveyDate)],
        ["Partner Organisation Name", data.partnerOrg || "Aman Foundation"],
      ],
    },
  ];
}

export function buildAssessmentCsv(data) {
  const rows = [
    ["Field", "Value"],
    ["Partner Organisation", data.partnerOrg],
    ["Village Name", data.villageName],
    ["District / Block / Panchayat", data.locationDetails],
    ["Village Head Name", data.villageHeadName],
    ["Village Head Phone Number", data.villageHeadPhone],
    ["Visit Date", data.visitDate],
    ["Population", data.population],
    ["Households", data.households],
    ["Community Types", joinList(data.communityTypes)],
    ["Migrant Community", data.migrantType],
    ["Community Culture", data.communityCulture],
    ["Top Three Occupations", joinList(data.topOccupations)],
    ["Migration Patterns", data.migrationPatterns],
    ["Disaster Vulnerability", data.disasterVulnerability],
    ["Disaster Details", data.disasterDetails],
    ["Drinking Water Sources", joinList(data.waterSources)],
    ["Water Year-Round", data.waterYearRound],
    ["Road Connectivity", data.roadConnectivity],
    ["Public Transport", data.publicTransport],
    ["Nearest Primary School", data.nearestSchool],
    ["ASHA Worker Available", data.ashaAvailable],
    ["Nearest Health Facility", joinList(data.healthFacility)],
    ["Common Health Issues", joinList(data.healthIssues)],
    ["Any NGO Working", data.ngoWorking],
    ["Presence of SHGs", data.shgPresence],
    ["Biggest Challenges", joinList(data.biggestChallenges)],
    ["Kind of Work Needed", joinList(data.workNeeded)],
    ["Previous Work in Village", data.previousWork],
    ["Preferred Quarter", data.preferredQuarter],
    ["Emergency Contact Name", data.emergencyName],
    ["Emergency Contact Number", data.emergencyPhone],
    ["Source of Data", data.dataSource],
    ["Name of Surveyor", data.surveyorName],
    ["Date of Survey", data.surveyDate],
  ];

  return rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");
}

export function downloadAssessmentCsv(data) {
  const blob = new Blob([buildAssessmentCsv(data)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const slug = String(data.villageName || "village")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  anchor.href = url;
  anchor.download = `aman_foundation_assessment_${slug}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
