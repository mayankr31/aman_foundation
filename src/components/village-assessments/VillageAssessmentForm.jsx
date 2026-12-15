"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useState } from "react";
import { useToast } from "@/context/ToastContext";
import {
  CHALLENGES,
  COMMUNITY_TYPES,
  DATA_SOURCES,
  HEALTH_FACILITIES,
  HEALTH_ISSUES,
  HOUSEHOLD_OPTIONS,
  MIGRANT_TYPES,
  OCCUPATIONS,
  POPULATION_OPTIONS,
  QUARTER_OPTIONS,
  ROAD_OPTIONS,
  SCHOOL_OPTIONS,
  TRANSPORT_OPTIONS,
  WATER_SOURCES,
  WORK_NEEDED,
  YES_NO,
  assessmentToFormValues,
  createEmptyVillageAssessment,
  firstAssessmentError,
  getStepErrors,
  normalizeVillageName,
} from "@/lib/villageAssessmentSchema";

const inputClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

const labelClass = "text-xs font-bold uppercase tracking-wider text-on-surface-variant";
const sectionTitleClass = "font-headline text-base font-bold text-on-surface sm:text-lg";

function FieldLabel({ children, required }) {
  return (
    <span className={labelClass}>
      {children}
      {required ? <span className="ml-0.5 text-error">*</span> : null}
    </span>
  );
}

function FieldError({ message }) {
  if (!message) return null;
  return (
    <span data-field-error="true" className="text-[11px] font-medium text-error">
      {message}
    </span>
  );
}

function TextField({
  label,
  value,
  onChange,
  required = false,
  error,
  type = "text",
  placeholder,
  maxLength,
  inputMode,
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel required={required}>{label}</FieldLabel>
      <input
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        className={`${inputClass} ${error ? "border-error" : ""}`}
      />
      <FieldError message={error} />
    </div>
  );
}

function DateField({ label, value, onChange, error }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel required>{label}</FieldLabel>
      <input
        type="date"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} sm:max-w-xs ${error ? "border-error" : ""}`}
      />
      <FieldError message={error} />
    </div>
  );
}

function TextAreaField({ label, value, onChange, required = false, error, placeholder, rows = 3 }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel required={required}>{label}</FieldLabel>
      <textarea
        rows={rows}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={`${inputClass} resize-y ${error ? "border-error" : ""}`}
      />
      <FieldError message={error} />
    </div>
  );
}

function RadioGroup({ label, options, value, onChange, error, columns = "sm:grid-cols-2" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <FieldLabel required>{label}</FieldLabel>
      <div
        className={`grid grid-cols-1 gap-2 rounded-xl border border-outline-variant/50 bg-surface-container/30 p-3 ${columns} ${
          error ? "border-error" : ""
        }`}
      >
        {options.map((option) => (
          <label
            key={option}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm text-on-surface hover:bg-surface-container"
          >
            <input
              type="radio"
              name={`assessment-${label}`}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="h-4 w-4 accent-primary"
            />
            <span>{option}</span>
          </label>
        ))}
      </div>
      <FieldError message={error} />
    </div>
  );
}

function CheckboxGrid({
  label,
  options,
  selected,
  onChange,
  error,
  max = null,
  columns = "sm:grid-cols-2 lg:grid-cols-3",
}) {
  const toast = useToast();
  const values = Array.isArray(selected) ? selected : [];

  const toggle = (option) => {
    if (values.includes(option)) {
      onChange(values.filter((item) => item !== option));
      return;
    }
    if (max && values.length >= max) {
      toast.error(`You can select a maximum of ${max} options.`);
      return;
    }
    onChange([...values, option]);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel required>{label}</FieldLabel>
        {max ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              values.length === max
                ? "bg-primary/10 text-primary"
                : "bg-surface-container text-on-surface-variant"
            }`}
          >
            {values.length} / {max}
          </span>
        ) : null}
      </div>
      <div
        className={`grid grid-cols-1 gap-2 rounded-xl border border-outline-variant/50 bg-surface-container/30 p-3 ${columns} ${
          error ? "border-error" : ""
        }`}
      >
        {options.map((option) => {
          const checked = values.includes(option);
          return (
            <label
              key={option}
              className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1 text-sm leading-snug text-on-surface hover:bg-surface-container"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(option)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>{option}</span>
            </label>
          );
        })}
      </div>
      <FieldError message={error} />
    </div>
  );
}

const STEP_TITLES = {
  1: "Demographics & Leadership",
  2: "Community Details",
  3: "Infrastructure & Basic Details",
  4: "Development Needs, Contacts & Surveyor",
};

export default function VillageAssessmentForm({
  initialValues,
  mode = "create",
  onCancel,
  onPreview,
}) {
  const toast = useToast();
  const [values, setValues] = useState(() =>
    initialValues ? assessmentToFormValues(initialValues) : createEmptyVillageAssessment()
  );
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});

  const setField = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const scrollToFirstError = () => {
    requestAnimationFrame(() => {
      document
        .querySelector("[data-field-error='true']")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const showErrors = (nextErrors) => {
    setErrors(nextErrors);
    toast.error(firstAssessmentError(nextErrors));
    scrollToFirstError();
  };

  const validateCurrentStep = () => {
    const stepErrors = getStepErrors(values, step);
    if (Object.keys(stepErrors).length > 0) {
      showErrors(stepErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    if (step < 4) {
      setStep((current) => current + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      onPreview({ ...values, villageName: normalizeVillageName(values.villageName) });
    }
  };

  const handlePrev = () => {
    if (step > 1) {
      setErrors({});
      setStep((current) => current - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      onCancel();
    }
  };

  const communityTypes = values.communityTypes || [];
  const showMigrantType = communityTypes.includes("Migrant Community");

  const appendDisasterChip = (chip) => {
    const current = String(values.disasterDetails || "").trim();
    if (!current) {
      setField("disasterDetails", chip);
    } else if (!current.toLowerCase().includes(chip.toLowerCase())) {
      setField("disasterDetails", `${current}, ${chip}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
              {mode === "edit" ? "Edit Village Assessment" : "New Village Assessment"}
            </p>
            <h2 className="mt-1 truncate font-headline text-lg font-bold text-on-surface sm:text-xl">
              {values.villageName.trim() || "Village name"}
            </h2>
            <p className="truncate text-xs text-on-surface-variant">
              {values.locationDetails.trim() || "District, Block, Panchayat"}
            </p>
          </div>
          <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold text-primary">
            Step {step} of 4
          </span>
        </div>

        <div className="mt-4 flex items-center gap-2">
          {[1, 2, 3, 4].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                if (item < step) {
                  setErrors({});
                  setStep(item);
                }
              }}
              disabled={item > step}
              title={STEP_TITLES[item]}
              aria-label={`Step ${item}: ${STEP_TITLES[item]}`}
              className={`h-2 flex-1 rounded-full transition-colors ${
                item <= step ? "bg-primary" : "bg-surface-container-high"
              } ${item < step ? "cursor-pointer" : "cursor-default"}`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs font-semibold text-on-surface-variant">{STEP_TITLES[step]}</p>
      </div>

      <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm sm:p-6">
        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-4 rounded-xl border border-primary/15 bg-primary/[0.04] p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className={sectionTitleClass}>Village &amp; Leadership Details</h3>
                <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  * Required
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Village Name"
                  value={values.villageName}
                  onChange={(value) => setField("villageName", value)}
                  placeholder="e.g. Kalgachia"
                  maxLength={100}
                  required
                  error={errors.villageName}
                />
                <TextField
                  label="District, Block, Panchayat"
                  value={values.locationDetails}
                  onChange={(value) => setField("locationDetails", value)}
                  placeholder="e.g. Barpeta, Rupshi, Kalgachia"
                  maxLength={200}
                  required
                  error={errors.locationDetails}
                />
                <TextField
                  label="Village Head Name"
                  value={values.villageHeadName}
                  onChange={(value) => setField("villageHeadName", value)}
                  placeholder="Enter Sarpanch / Gaon Burah name"
                  maxLength={120}
                  required
                  error={errors.villageHeadName}
                />
                <TextField
                  label="Village Head Phone Number"
                  value={values.villageHeadPhone}
                  onChange={(value) => setField("villageHeadPhone", value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit mobile number"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  error={errors.villageHeadPhone}
                />
              </div>
            </div>

            <DateField
              label="Visit Date"
              value={values.visitDate}
              onChange={(value) => setField("visitDate", value)}
              error={errors.visitDate}
            />

            <div className="space-y-4 border-t border-outline-variant/20 pt-5">
              <h3 className={sectionTitleClass}>Demographic information</h3>
              <RadioGroup
                label="Population (approximate)"
                options={POPULATION_OPTIONS}
                value={values.population}
                onChange={(value) => setField("population", value)}
                error={errors.population}
              />
              <RadioGroup
                label="Households"
                options={HOUSEHOLD_OPTIONS}
                value={values.households}
                onChange={(value) => setField("households", value)}
                error={errors.households}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h3 className={sectionTitleClass}>Community Details</h3>
            <CheckboxGrid
              label="Community Types"
              options={COMMUNITY_TYPES}
              selected={values.communityTypes}
              onChange={(next) => setField("communityTypes", next)}
              error={errors.communityTypes}
            />

            {showMigrantType && (
              <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-3 sm:p-4">
                <RadioGroup
                  label="Migrant Community Nature"
                  options={MIGRANT_TYPES}
                  value={values.migrantType}
                  onChange={(value) => setField("migrantType", value)}
                  error={errors.migrantType}
                  columns="sm:grid-cols-3"
                />
              </div>
            )}

            <TextAreaField
              label="Brief Description of the Community Culture and Other Important Aspects Observed By You"
              value={values.communityCulture}
              onChange={(value) => setField("communityCulture", value)}
              placeholder="Enter community culture, festivals, social cohesion, etc."
              required
              error={errors.communityCulture}
            />

            <CheckboxGrid
              label="Select the top three occupations in this village"
              options={OCCUPATIONS}
              selected={values.topOccupations}
              onChange={(next) => setField("topOccupations", next)}
              max={3}
              error={errors.topOccupations}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <RadioGroup
                label="Any Migration Patterns?"
                options={YES_NO}
                value={values.migrationPatterns}
                onChange={(value) => setField("migrationPatterns", value)}
                error={errors.migrationPatterns}
              />
              <RadioGroup
                label="Disaster Vulnerability?"
                options={YES_NO}
                value={values.disasterVulnerability}
                onChange={(value) => setField("disasterVulnerability", value)}
                error={errors.disasterVulnerability}
              />
            </div>

            {values.disasterVulnerability === "Yes" && (
              <div className="space-y-3 rounded-xl border border-amber-300/50 bg-amber-50/60 p-3 sm:p-4 dark:bg-amber-950/20">
                <TextField
                  label="Details of Disaster Vulnerability"
                  value={values.disasterDetails}
                  onChange={(value) => setField("disasterDetails", value)}
                  placeholder="e.g. Flood, Food scarcity, Erosion, Drought"
                  maxLength={400}
                />
                <div className="flex flex-wrap gap-1.5">
                  {["Flood", "Food", "Drought", "River Erosion"].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => appendDisasterChip(chip)}
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h3 className={sectionTitleClass}>Infrastructure &amp; basic details</h3>
            <CheckboxGrid
              label="Available Drinking Water Sources"
              options={WATER_SOURCES}
              selected={values.waterSources}
              onChange={(next) => setField("waterSources", next)}
              error={errors.waterSources}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <RadioGroup
                label="Is drinking water available year-round?"
                options={YES_NO}
                value={values.waterYearRound}
                onChange={(value) => setField("waterYearRound", value)}
                error={errors.waterYearRound}
              />
              <RadioGroup
                label="Type of Road Connectivity"
                options={ROAD_OPTIONS}
                value={values.roadConnectivity}
                onChange={(value) => setField("roadConnectivity", value)}
                error={errors.roadConnectivity}
              />
              <RadioGroup
                label="Public Transport Availability"
                options={TRANSPORT_OPTIONS}
                value={values.publicTransport}
                onChange={(value) => setField("publicTransport", value)}
                error={errors.publicTransport}
              />
              <RadioGroup
                label="Nearest Primary School"
                options={SCHOOL_OPTIONS}
                value={values.nearestSchool}
                onChange={(value) => setField("nearestSchool", value)}
                error={errors.nearestSchool}
              />
              <RadioGroup
                label="Availability of ASHA/Health Worker"
                options={YES_NO}
                value={values.ashaAvailable}
                onChange={(value) => setField("ashaAvailable", value)}
                error={errors.ashaAvailable}
              />
            </div>
            <CheckboxGrid
              label="Nearest Health Facility"
              options={HEALTH_FACILITIES}
              selected={values.healthFacility}
              onChange={(next) => setField("healthFacility", next)}
              error={errors.healthFacility}
              columns="sm:grid-cols-2"
            />
            <CheckboxGrid
              label="Common Health Issues"
              options={HEALTH_ISSUES}
              selected={values.healthIssues}
              onChange={(next) => setField("healthIssues", next)}
              error={errors.healthIssues}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h3 className={sectionTitleClass}>Development Needs &amp; Contacts</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <RadioGroup
                label="Any NGO is working there?"
                options={YES_NO}
                value={values.ngoWorking}
                onChange={(value) => setField("ngoWorking", value)}
                error={errors.ngoWorking}
              />
              <RadioGroup
                label="Presence of SHGs (Self-Help Groups)"
                options={YES_NO}
                value={values.shgPresence}
                onChange={(value) => setField("shgPresence", value)}
                error={errors.shgPresence}
              />
            </div>

            <CheckboxGrid
              label="Biggest Challenges Faced by the Village (Rank Top 3)"
              options={CHALLENGES}
              selected={values.biggestChallenges}
              onChange={(next) => setField("biggestChallenges", next)}
              max={3}
              error={errors.biggestChallenges}
            />

            <CheckboxGrid
              label="What Kind of Work is Needed?"
              options={WORK_NEEDED}
              selected={values.workNeeded}
              onChange={(next) => setField("workNeeded", next)}
              error={errors.workNeeded}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <RadioGroup
                label="Previous Work in This Village?"
                options={YES_NO}
                value={values.previousWork}
                onChange={(value) => setField("previousWork", value)}
                error={errors.previousWork}
              />
              <RadioGroup
                label="Preferred quarter for working"
                options={QUARTER_OPTIONS}
                value={values.preferredQuarter}
                onChange={(value) => setField("preferredQuarter", value)}
                error={errors.preferredQuarter}
                columns="sm:grid-cols-2"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-outline-variant/20 pt-5 sm:grid-cols-2">
              <TextField
                label="Emergency Contact Name"
                value={values.emergencyName}
                onChange={(value) => setField("emergencyName", value)}
                placeholder="e.g. Saiful"
                maxLength={120}
                required
                error={errors.emergencyName}
              />
              <TextField
                label="Emergency Contact Number"
                value={values.emergencyPhone}
                onChange={(value) => setField("emergencyPhone", value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile number"
                inputMode="numeric"
                maxLength={10}
                required
                error={errors.emergencyPhone}
              />
            </div>

            <div className="space-y-4 border-t border-outline-variant/20 pt-5">
              <h3 className={sectionTitleClass}>Data source &amp; surveyor details</h3>
              <div className="flex min-w-0 flex-col gap-1.5">
                <FieldLabel required>Source of Data</FieldLabel>
                <select
                  value={values.dataSource}
                  onChange={(event) => setField("dataSource", event.target.value)}
                  className={`${inputClass} ${errors.dataSource ? "border-error" : ""}`}
                >
                  {DATA_SOURCES.map((source) => (
                    <option key={source} value={source}>{source}</option>
                  ))}
                </select>
                <FieldError message={errors.dataSource} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Name of Surveyor"
                  value={values.surveyorName}
                  onChange={(value) => setField("surveyorName", value)}
                  placeholder="e.g. Saif Uddin"
                  maxLength={120}
                  required
                  error={errors.surveyorName}
                />
                <DateField
                  label="Date of Survey"
                  value={values.surveyDate}
                  onChange={(value) => setField("surveyDate", value)}
                  error={errors.surveyDate}
                />
                <TextField
                  label="Partner Organisation Name"
                  value={values.partnerOrg}
                  onChange={(value) => setField("partnerOrg", value)}
                  maxLength={160}
                  required
                  error={errors.partnerOrg}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest/95 p-3 shadow-lg backdrop-blur">
        <ModalActionButton
          type="button"
          onClick={handlePrev}
          className="rounded-full border border-outline-variant px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-on-surface hover:bg-surface-container cursor-pointer"
        >
          {step === 1 ? "Cancel" : "Previous"}
        </ModalActionButton>
        <ModalActionButton
          type="button"
          onClick={handleNext}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-on-primary shadow-sm hover:bg-primary-container cursor-pointer"
        >
          {step === 4 ? "Review Summary" : "Next"}
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
        </ModalActionButton>
      </div>
    </div>
  );
}
