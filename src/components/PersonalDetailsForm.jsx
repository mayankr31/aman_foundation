"use client";

import { useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { QUALIFICATIONS, getDepartmentOptions } from "@/lib/organization";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";
import { composeProfileAddress } from "@/lib/profileCompleteness";
import { formatRoleLabel } from "@/lib/roles";
import DateInput from "@/components/ui/DateInput";
import Avatar from "@/components/ui/Avatar";
import SearchableSelect from "@/components/ui/SearchableSelect";
import {
  validateMobile,
  validateAadhaar,
  validatePan,
  validateVoterId,
  validateBankAccount,
  validateIfsc,
  validateEmail,
  validatePersonName,
  validateRequired,
  validateDateNotFuture,
  validateDateOrder,
  isBlank,
  firstError,
  toMobileInput,
  toAadhaarInput,
  toPanInput,
  toVoterIdInput,
  toBankAccountInput,
  toIfscInput,
  toPersonNameInput,
} from "@/lib/validation";

const inputClass =
  "w-full px-3.5 py-2.5 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm";
const selectClass = `${inputClass} pr-10`;
const labelClass =
  "text-xs font-semibold text-on-surface-variant uppercase tracking-wide";
const hintClass = "text-[11px] text-on-surface-variant";

function toDateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function toPincodeInput(value) {
  return String(value || "")
    .replace(/\D/g, "")
    .slice(0, 6);
}

/** Pull a trailing 6-digit pincode out of a legacy address string. */
function pincodeFromAddress(address) {
  const match = String(address || "").match(/(?:^|[^\d])(\d{6})\s*$/);
  return match ? match[1] : "";
}

/** Structured address plus the pincode appended when there is no API field. */
function composeAddressWithPincode(form) {
  const base = composeProfileAddress(form);
  const pincode = String(form.pincode || "").trim();
  if (!pincode) return base;
  return base ? `${base}, ${pincode}` : pincode;
}

function buildInitial(person = {}) {
  return {
    name: person.name || "",
    email: person.email || "",
    mobile: toMobileInput(person.mobile || person.phone || ""),
    address: person.address || "",
    state: person.state || "",
    district: person.district || "",
    block: person.block || "",
    village: person.village || "",
    landmark: person.landmark || "",
    pincode: toPincodeInput(person.pincode || pincodeFromAddress(person.address)),
    department: person.department || "",
    managerId: person.managerId || "",
    dateOfJoining: toDateInput(person.dateOfJoining),
    dateOfLeaving: toDateInput(person.dateOfLeaving),
    resignationReason: person.resignationReason || "",
    gender: person.gender || "",
    dob: toDateInput(person.dob),
    avatar: person.avatar || "",
    maritalStatus: person.maritalStatus || "",
    bloodGroup: person.bloodGroup || "",
    emergencyContactName: person.emergencyContactName || "",
    emergencyContactPhone: toMobileInput(person.emergencyContactPhone || ""),
    aadharNumber: toAadhaarInput(person.aadharNumber || ""),
    panCard: toPanInput(person.panCard || ""),
    voterId: toVoterIdInput(person.voterId || ""),
    highestQualification: person.highestQualification || "",
    highestQualificationDetail: person.highestQualificationDetail || "",
    bankName: person.bankName || "",
    bankAccountNo: toBankAccountInput(person.bankAccountNo || ""),
    bankIfsc: toIfscInput(person.bankIfsc || ""),
  };
}

export default function PersonalDetailsForm({
  person,
  onSubmit,
  onCancel,
  avatarUploadUrl = null,
  onAvatarUpdated,
  showEmployment = false,
  canEditDepartment = false,
  canEditReporting = false,
  canEditExit = false,
  managerOptions = [],
  readOnlyManagerName = "",
  formId = "personal-details-form",
  renderActions = true,
  onSubmittingChange,
}) {
  const { token } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(() => buildInitial(person));
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateSubmitting = (value) => {
    setSubmitting(value);
    onSubmittingChange?.(value);
  };

  const initials = (form.name || "F")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const stateOptions = withCurrentOption(
    INDIA_STATES.map((state) => state.name),
    form.state
  );
  const districtOptions = withCurrentOption(
    getDistrictsForState(form.state),
    form.district
  );
  const departmentChoices = (() => {
    const { suggested, others } = getDepartmentOptions(person?.role?.name, form.department);
    return [...suggested, ...others];
  })();
  const managerChoices = [...managerOptions];
  if (
    form.managerId &&
    !managerChoices.some((manager) => manager.id === form.managerId)
  ) {
    managerChoices.unshift({
      id: form.managerId,
      name: person?.manager?.name
        ? `${person.manager.name} (current)`
        : "Current manager",
      role: person?.manager?.role || null,
    });
  }
  const managerSelectOptions = [
    { value: "", label: "No manager / top level" },
    ...managerChoices.map((manager) => ({
      value: manager.id,
      label: `${manager.name}${
        manager.role?.name ? ` (${manager.role.name.replaceAll("_", " ")})` : ""
      }`,
    })),
  ];

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !avatarUploadUrl || !token) return;

    setUploading(true);
    try {
      const body = new FormData();
      body.append("avatar", file);
      const res = await fetch(avatarUploadUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to upload photo");
        return;
      }
      const url = json.data?.avatar || "";
      setField("avatar", url);
      onAvatarUpdated?.(url);
      toast.success("Photo updated");
    } catch (err) {
      console.error("Avatar upload failed:", err);
      toast.error("Failed to upload photo");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationMessage = firstError([
      validatePersonName(form.name, { required: true }),
      validateEmail(form.email, { required: true }),
      validateMobile(form.mobile, { required: true }),
      validateDateNotFuture(form.dob, { required: true, label: "Date of birth" }),
      validateRequired(form.state, "State"),
      validateRequired(form.district, "District"),
      validateRequired(form.block, "Block"),
      validateRequired(form.village, "City / Village"),
      /^\d{6}$/.test(form.pincode) ? null : "Pincode must be exactly 6 digits.",
      validateRequired(form.gender, "Gender"),
      validateRequired(form.maritalStatus, "Marital status"),
      validateRequired(form.bloodGroup, "Blood group"),
      validatePersonName(form.emergencyContactName, { required: true }),
      validateMobile(form.emergencyContactPhone, { required: true }),
      validateAadhaar(form.aadharNumber, { required: true }),
      validatePan(form.panCard, { required: true }),
      validateVoterId(form.voterId, { required: true }),
      validateRequired(form.highestQualification, "Highest qualification"),
      form.highestQualification === "Other"
        ? validateRequired(form.highestQualificationDetail, "Specify qualification")
        : null,
      validateRequired(form.bankName, "Bank name"),
      validateBankAccount(form.bankAccountNo, { required: true }),
      validateIfsc(form.bankIfsc, { required: true }),
      showEmployment && canEditDepartment
        ? validateRequired(form.department, "Department")
        : null,
      showEmployment
        ? validateDateNotFuture(form.dateOfJoining, {
            required: true,
            label: "Date of joining",
          })
        : null,
      showEmployment && canEditExit
        ? validateDateNotFuture(form.dateOfLeaving, { label: "Date of leaving" })
        : null,
      showEmployment && canEditExit && !isBlank(form.dateOfLeaving)
        ? validateRequired(form.resignationReason, "Reason for leaving")
        : null,
      showEmployment && canEditExit && isBlank(form.dateOfLeaving) && !isBlank(form.resignationReason)
        ? "Date of leaving is required when a reason is provided."
        : null,
      showEmployment && canEditExit
        ? validateDateOrder(form.dateOfJoining, form.dateOfLeaving, {
            startLabel: "Date of joining",
            endLabel: "Date of leaving",
          })
        : null,
    ]);

    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    updateSubmitting(true);
    try {
      await onSubmit({
        ...form,
        address: composeAddressWithPincode(form),
      });
    } catch (err) {
      // The parent surfaces the API error through a toast.
      console.error("Personal details save failed:", err);
    } finally {
      updateSubmitting(false);
    }
  };

  const input = (label, field, options = {}) => {
    const {
      type = "text",
      required = false,
      transform,
      hint,
      ...rest
    } = options;

    return (
      <div className="flex flex-col gap-1.5 min-w-0">
        <label className={labelClass}>
          {label}
          {required && <span className="text-error ml-0.5">*</span>}
        </label>
        {type === "date" ? (
          <DateInput
            name={field}
            value={form[field] ?? ""}
            onChange={(event) => setField(field, event.target.value)}
            className={inputClass}
            required={required}
            {...rest}
          />
        ) : (
          <input
            type={type}
            value={form[field] ?? ""}
            onChange={(event) => setField(field, transform ? transform(event.target.value) : event.target.value)}
            className={inputClass}
            {...rest}
          />
        )}
        {hint && <span className={hintClass}>{hint}</span>}
      </div>
    );
  };

  const select = (label, field, options, required = false, extra = {}) => (
    <div className="flex flex-col gap-1.5 min-w-0">
      <label className={labelClass}>
        {label}
        {required && <span className="text-error ml-0.5">*</span>}
      </label>
      <select
        value={form[field] ?? ""}
        onChange={(event) => setField(field, event.target.value)}
        className={selectClass}
        {...extra}
      >
        <option value="">—</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-6 sm:space-y-7 font-sans text-sm">
      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Profile Photo</h3>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 border border-outline-variant bg-surface-container-high flex items-center justify-center">
            <Avatar
              src={form.avatar}
              name={form.name}
              fallback={initials}
              fallbackClassName="text-lg font-bold text-on-surface-variant"
            />
          </div>
          {avatarUploadUrl && (
            <label className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors cursor-pointer">
              {uploading ? "Uploading..." : "Upload Photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={handleAvatarChange}
              />
            </label>
          )}
        </div>
      </section>

      {showEmployment && (
        <section>
          <h3 className="font-headline text-base font-bold text-on-surface mb-3">Employment</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className={labelClass}>Employee ID</span>
              <div className="px-3.5 py-2.5 border rounded-lg border-outline-variant bg-surface-container text-on-surface text-sm">
                {person?.employeeId || "—"}
              </div>
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className={labelClass}>Role</span>
              <div className="px-3.5 py-2.5 border rounded-lg border-outline-variant bg-surface-container text-on-surface text-sm">
                {formatRoleLabel(person?.role)}
              </div>
            </div>
            {canEditDepartment ? (
              <div className="flex flex-col gap-1.5 min-w-0">
                <label className={labelClass}>
                  Department<span className="text-error ml-0.5">*</span>
                </label>
                <SearchableSelect
                  value={form.department}
                  onChange={(value) => setField("department", value)}
                  options={departmentChoices.map((dept) => ({ value: dept, label: dept }))}
                  placeholder="Select department"
                  searchPlaceholder="Search departments..."
                  emptyText="No matching department"
                  ariaLabel="Department"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 min-w-0">
                <span className={labelClass}>Department</span>
                <div className="px-3.5 py-2.5 border rounded-lg border-outline-variant bg-surface-container text-on-surface text-sm">
                  {form.department || "—"}
                </div>
              </div>
            )}

            {canEditReporting ? (
              <div className="flex flex-col gap-1.5 min-w-0">
                <label className={labelClass}>Reports To</label>
                <SearchableSelect
                  value={form.managerId}
                  onChange={(value) => setField("managerId", value)}
                  options={managerSelectOptions}
                  placeholder="No manager / top level"
                  searchPlaceholder="Search people..."
                  emptyText="No matching manager"
                  ariaLabel="Reports to"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 min-w-0">
                <span className={labelClass}>Reports To</span>
                <div className="px-3.5 py-2.5 border rounded-lg border-outline-variant bg-surface-container text-on-surface text-sm">
                  {readOnlyManagerName || "No manager / top level"}
                </div>
              </div>
            )}

            {input("Date of Joining", "dateOfJoining", {
              type: "date",
              required: true,
              max: new Date().toISOString().slice(0, 10),
            })}

            {canEditExit && (
              <>
                {input("Date of Leaving", "dateOfLeaving", {
                  type: "date",
                  max: new Date().toISOString().slice(0, 10),
                })}
                <div className="flex flex-col gap-1.5 md:col-span-2 min-w-0">
                  <label className={labelClass}>Reason for Leaving</label>
                  <textarea
                    rows={3}
                    value={form.resignationReason}
                    onChange={(event) => setField("resignationReason", event.target.value)}
                    className={inputClass}
                  />
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Personal</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          {input("Full Name", "name", { required: true, maxLength: 60, transform: toPersonNameInput })}
          {input("Email", "email", { type: "email", required: true, autoComplete: "email" })}
          {input("Mobile / Phone", "mobile", {
            type: "tel",
            required: true,
            transform: toMobileInput,
            inputMode: "numeric",
            maxLength: 10,
            pattern: "[0-9]{10}",
            hint: "10 digits, numbers only (no +91).",
          })}
          {input("Date of Birth", "dob", {
            type: "date",
            required: true,
            max: new Date().toISOString().slice(0, 10),
          })}
          {select("Gender", "gender", ["Male", "Female", "Other"], true)}
          {select("Marital Status", "maritalStatus", ["Single", "Married", "Divorced", "Widowed"], true)}
          {select("Blood Group", "bloodGroup", ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], true)}
          <div className="flex flex-col gap-1.5 min-w-0">
            <label className={labelClass}>Highest Qualification<span className="text-error ml-0.5">*</span></label>
            <select
              value={form.highestQualification}
              onChange={(event) => {
                const value = event.target.value;
                setForm((prev) => ({
                  ...prev,
                  highestQualification: value,
                  highestQualificationDetail: value === "Other" ? prev.highestQualificationDetail : "",
                }));
              }}
              className={selectClass}
            >
              <option value="">—</option>
              {QUALIFICATIONS.map((qualification) => (
                <option key={qualification} value={qualification}>
                  {qualification}
                </option>
              ))}
            </select>
          </div>
          {form.highestQualification === "Other" &&
            input("Specify Qualification", "highestQualificationDetail", { required: true, maxLength: 100 })}
        </div>
      </section>

      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Address</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label className={labelClass}>State<span className="text-error ml-0.5">*</span></label>
            <SearchableSelect
              value={form.state}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, state: value, district: "" }))
              }
              options={stateOptions.map((state) => ({ value: state, label: state }))}
              placeholder="Select state"
              searchPlaceholder="Search states..."
              emptyText="No matching state"
              ariaLabel="State"
            />
          </div>
          <div className="flex flex-col gap-1.5 min-w-0">
            <label className={labelClass}>District<span className="text-error ml-0.5">*</span></label>
            <SearchableSelect
              value={form.district}
              onChange={(value) => setField("district", value)}
              options={districtOptions.map((district) => ({ value: district, label: district }))}
              placeholder={form.state ? "Select district" : "Select state first"}
              searchPlaceholder="Search districts..."
              emptyText="No matching district"
              disabled={!form.state}
              ariaLabel="District"
            />
          </div>
          {input("Block", "block", { required: true, maxLength: 80 })}
          {input("City / Village", "village", { required: true, maxLength: 80 })}
          {input("Pincode", "pincode", {
            required: true,
            transform: toPincodeInput,
            inputMode: "numeric",
            maxLength: 6,
            pattern: "[0-9]{6}",
            autoComplete: "postal-code",
            hint: "6 digits, numbers only.",
          })}
          {input("Nearby Landmark (optional)", "landmark", { maxLength: 120 })}
          <div className="md:col-span-2">
            <p className="rounded-lg bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant break-words">
              <span className="font-semibold text-on-surface">Address preview:</span>{" "}
              {composeAddressWithPincode(form) || "—"}
            </p>
          </div>
        </div>
      </section>

      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Emergency Contact</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          {input("Contact Name", "emergencyContactName", { required: true, maxLength: 60, transform: toPersonNameInput })}
          {input("Contact Phone", "emergencyContactPhone", {
            type: "tel",
            required: true,
            transform: toMobileInput,
            inputMode: "numeric",
            maxLength: 10,
            pattern: "[0-9]{10}",
            hint: "10 digits, numbers only (no +91).",
          })}
        </div>
      </section>

      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Government IDs</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          {input("Aadhaar Number", "aadharNumber", {
            required: true,
            transform: toAadhaarInput,
            inputMode: "numeric",
            maxLength: 12,
            pattern: "[0-9]{12}",
            hint: "12 digits, numbers only.",
          })}
          {input("PAN Card", "panCard", {
            required: true,
            transform: toPanInput,
            maxLength: 10,
            pattern: "[A-Z]{5}[0-9]{4}[A-Z]",
            hint: "Format: ABCDE1234F.",
          })}
          {input("Voter ID", "voterId", {
            required: true,
            transform: toVoterIdInput,
            maxLength: 10,
            pattern: "[A-Z]{3}[0-9]{7}",
            hint: "Format: ABC1234567.",
          })}
        </div>
      </section>

      <section>
        <h3 className="font-headline text-base font-bold text-on-surface mb-3">Bank Details</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          {input("Bank Name", "bankName", { required: true })}
          {input("Account Number", "bankAccountNo", {
            required: true,
            transform: toBankAccountInput,
            inputMode: "numeric",
            maxLength: 18,
            pattern: "[0-9]{9,18}",
            hint: "9 to 18 digits, numbers only.",
          })}
          {input("IFSC Code", "bankIfsc", {
            required: true,
            transform: toIfscInput,
            maxLength: 11,
            pattern: "[A-Z]{4}0[A-Z0-9]{6}",
            hint: "Format: SBIN0007421.",
          })}
        </div>
      </section>

      {renderActions && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-4 sm:px-5 py-2.5 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-4 sm:px-5 py-2.5 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Save Changes"}
          </button>
        </div>
      )}
    </form>
  );
}
