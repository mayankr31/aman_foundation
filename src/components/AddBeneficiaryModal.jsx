"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import ResilienceSurveyForm from "@/components/ResilienceSurveyForm";
import { buildKyrProfilePrefill, KYR_PROFILE_QUESTION_IDS } from "@/lib/kyrFormSchema";
import DateInput from "@/components/ui/DateInput";
import Avatar from "@/components/ui/Avatar";
import SelfieCaptureModal from "@/components/attendance/SelfieCaptureModal";
import BeneficiaryDocumentsFields from "@/components/documents/BeneficiaryDocumentsFields";
import Modal from "@/components/ui/Modal";
import SearchableSelect from "@/components/ui/SearchableSelect";
import useBodyScrollLock from "@/lib/useBodyScrollLock";
import useVillageOptions from "@/lib/useVillageOptions";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";
import { PRIMARY_INCOME_CATEGORIES, DEFAULT_PRIMARY_INCOME } from "@/lib/incomeCategories";
import {
  applyBankAccountState,
  createEmptyDocumentsState,
  DOCUMENT_SUPPORT_TYPES,
  serializeDocuments,
  validateDocuments,
} from "@/lib/beneficiaryDocuments";
import {
  validateRequired,
  validateMobile,
  validateBankAccount,
  validateIfsc,
  validatePersonName,
  validateDateNotFuture,
  validateAmount,
  validateInteger,
  toMobileInput,
  toBankAccountInput,
  toIfscInput,
  toPersonNameInput,
} from "@/lib/validation";

export const emptyAddForm = {
  name: "",
  gender: "",
  dob: "",
  mobNumber: "",
  caste: "",
  religion: "",
  state: "",
  district: "",
  block: "",
  ward: "",
  village: "",
  pincode: "",
  landmark: "",
  primaryIncomeType: DEFAULT_PRIMARY_INCOME,
  primaryIncomeOther: "",
  monthlyIncome: "",
  householdSize: "4",
  emergencyContact: "",
  tier: "Tier 2",
  documents: createEmptyDocumentsState(),
  bankName: "",
  bankAccountNo: "",
  bankIfsc: "",
  programId: "",
};

function RequiredLabel({ children }) {
  return (
    <>
      {children}
      <span className="text-error"> *</span>
    </>
  );
}

export default function AddBeneficiaryModal({
  onClose,
  onCreated,
  studentId = null,
  allPrograms = false,
  title,
}) {
  const { token, can } = useAuth();
  const heading = title || (studentId ? "Add Parents Details" : "Add New Participant");
  const toast = useToast();
  const confirm = useConfirm();
  const canUploadPhoto = can("participants", "WRITE");
  const {
    villages,
    loading: villagesLoading,
    loadError: villagesLoadError,
  } = useVillageOptions(token, true);
  const villageSelectOptions = villages.map((name) => ({ value: name, label: name }));

  // Keep the page behind the modal from scrolling while it is open.
  useBodyScrollLock(true);

  const [step, setStep] = useState("details");
  const [form, setForm] = useState(() => ({
    ...emptyAddForm,
    documents: createEmptyDocumentsState(),
  }));
  const [errors, setErrors] = useState({});
  const [livelihoodPrograms, setLivelihoodPrograms] = useState([]);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [showCamera, setShowCamera] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef(null);
  const photoPreviewRef = useRef("");

  const setSelectedPhoto = (file) => {
    if (photoPreviewRef.current) {
      URL.revokeObjectURL(photoPreviewRef.current);
      photoPreviewRef.current = "";
    }
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    photoPreviewRef.current = previewUrl;
    setPhotoFile(file);
    setPhotoPreview(previewUrl);
  };

  useEffect(
    () => () => {
      if (photoPreviewRef.current) URL.revokeObjectURL(photoPreviewRef.current);
    },
    []
  );

  const handlePhotoSelect = (event) => {
    const file = event.target.files?.[0];
    if (file) setSelectedPhoto(file);
    event.target.value = "";
  };

  const handleCameraPhoto = (blob) => {
    if (!blob) return;
    const file = new File([blob], `participant-photo-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    setSelectedPhoto(file);
    setShowCamera(false);
  };

  useEffect(() => {
    let cancelled = false;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(`/api/livelihood/programs${allPrograms ? "?all=true" : ""}`, { headers })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) {
          setLivelihoodPrograms(json.data.programs || []);
        }
      })
      .catch((err) => console.error("Failed to load livelihood programs:", err));

    return () => {
      cancelled = true;
    };
  }, [token, allPrograms]);

  const stateOptions = withCurrentOption(INDIA_STATES.map((state) => state.name), form.state);
  const districtOptions = withCurrentOption(getDistrictsForState(form.state), form.district);
  const stateSelectOptions = stateOptions.map((state) => ({ value: state, label: state }));
  const districtSelectOptions = districtOptions.map((district) => ({
    value: district,
    label: district,
  }));
  const programSelectOptions = livelihoodPrograms.map((program) => ({
    value: program.id,
    label: program.name,
  }));
  const parsedMonthlyIncome = parseFloat(form.monthlyIncome);
  const annualIncome = Number.isFinite(parsedMonthlyIncome) ? parsedMonthlyIncome * 12 : "";

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Updates a single document registry entry. Choosing "No" in the shared
  // component clears any previously typed values so they are not submitted.
  const updateDocument = (type, patch) => {
    setForm((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        [type]: { ...prev.documents[type], ...patch },
      },
    }));
    setErrors((prev) => {
      if (!prev[type]) return prev;
      const next = { ...prev };
      delete next[type];
      return next;
    });
  };

  const hasBankDetails = Boolean(
    form.bankName.trim() || form.bankAccountNo.trim() || form.bankIfsc.trim()
  );
  const bankSupportType = form.documents.BANK_ACCOUNT?.supportType || null;

  const updateBankSupport = (checked) => {
    updateDocument("BANK_ACCOUNT", {
      supportType: checked
        ? hasBankDetails
          ? DOCUMENT_SUPPORT_TYPES.CORRECTION
          : DOCUMENT_SUPPORT_TYPES.CREATION
        : null,
      answered: true,
    });
  };

  const validateForm = () => {
    const validationErrors = {};

    const nameError = validatePersonName(form.name, { required: true });
    if (nameError) validationErrors.name = nameError;

    const dobError = validateDateNotFuture(form.dob, {
      required: true,
      label: "Date of birth",
    });
    if (dobError) validationErrors.dob = dobError;

    const requiredFields = [
      ["gender", "Gender"],
      ["caste", "Caste"],
      ["religion", "Religion"],
      ["state", "State"],
      ["district", "District"],
      ["block", "Block"],
      ["ward", "Ward / GP"],
      ["village", "Village"],
      ["landmark", "Nearby landmark"],
      ["primaryIncomeType", "Primary income category"],
      ["tier", "Socio-economic tier"],
      ["programId", "Livelihood program"],
    ];

    for (const [key, label] of requiredFields) {
      const message = validateRequired(form[key], label);
      if (message) validationErrors[key] = message;
    }

    if (form.primaryIncomeType === "Other") {
      const otherIncomeError = validateRequired(form.primaryIncomeOther, "Income category");
      if (otherIncomeError) validationErrors.primaryIncomeOther = otherIncomeError;
    }

    if (form.pincode && !/^\d{6}$/.test(form.pincode)) {
      validationErrors.pincode = "Pincode must be exactly 6 digits";
    }

    const validators = [
      ["mobNumber", validateMobile(form.mobNumber, { required: true })],
      ["emergencyContact", validateMobile(form.emergencyContact, { required: true })],
      ["bankAccountNo", validateBankAccount(form.bankAccountNo)],
      ["bankIfsc", validateIfsc(form.bankIfsc)],
      ["monthlyIncome", validateAmount(form.monthlyIncome, { required: true, min: 0 })],
      ["householdSize", validateInteger(form.householdSize, { required: true, min: 1, max: 20 })],
    ];

    for (const [key, message] of validators) {
      if (message) validationErrors[key] = message;
    }

    Object.assign(validationErrors, validateDocuments(form.documents));

    return validationErrors;
  };

  const showErrors = (nextErrors) => {
    setErrors(nextErrors);
    requestAnimationFrame(() => {
      document
        .querySelector("[data-add-error]")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const handleNext = (event) => {
    event.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      showErrors(validationErrors);
      return;
    }
    setErrors({});
    setStep("kyr");
  };

  const createBeneficiary = async (surveyPayload) => {
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      showErrors(validationErrors);
      setStep("details");
      return;
    }
    setErrors({});

    try {
      const randomNum = Math.floor(100 + Math.random() * 900);
      const randomLetter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
      const enrolmentId = `BEN-${randomNum}-${randomLetter}`;

      const composedAddress =
        [form.village, form.landmark, form.ward, form.block, form.district, form.state, form.pincode]
          .map((value) => (value || "").trim())
          .filter(Boolean)
          .join(", ") || null;

      const resolvedIncomeType =
        form.primaryIncomeType === "Other"
          ? form.primaryIncomeOther.trim() || "Other"
          : form.primaryIncomeType;
      const monthlyIncomeValue = form.monthlyIncome !== "" ? parseFloat(form.monthlyIncome) : null;
      const documentRows = serializeDocuments(applyBankAccountState(form.documents, hasBankDetails));
      const documentMap = new Map(documentRows.map((document) => [document.type, document]));
      const legacyDocumentValue = (type) => {
        const document = documentMap.get(type);
        return document?.hasDocument ? document.identifier || null : null;
      };

      const res = await fetch("/api/beneficiaries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          enrolmentId,
          name: form.name.trim(),
          gender: form.gender || null,
          dob: form.dob || null,
          mobNumber: form.mobNumber || null,
          emergencyContact: form.emergencyContact || null,
          caste: form.caste || null,
          religion: form.religion || null,
          address: composedAddress,
          landmark: form.landmark || null,
          state: form.state || null,
          district: form.district || null,
          block: form.block || null,
          ward: form.ward || null,
          village: form.village || null,
          householdSize: form.householdSize ? parseInt(form.householdSize) : 4,
          primaryIncomeType: resolvedIncomeType || null,
          annualIncome: monthlyIncomeValue !== null ? monthlyIncomeValue * 12 : null,
          monthlyIncome: monthlyIncomeValue,
          tier: form.tier,
          aadhar: legacyDocumentValue("AADHAAR"),
          panCard: legacyDocumentValue("PAN"),
          voterId: legacyDocumentValue("VOTER_ID"),
          rationCard: legacyDocumentValue("RATION_CARD"),
          documents: documentRows,
          bankName: form.bankName || null,
          bankAccountNo: form.bankAccountNo || null,
          bankIfsc: form.bankIfsc || null,
          programId: form.programId,
          ...(studentId ? { studentId } : {}),
          ...(studentId && surveyPayload ? { resilienceSurvey: surveyPayload } : {}),
        }),
      });
      const json = await res.json();

      if (!json.success) {
        toast.error(json.error || "Failed to register participant");
        return;
      }

      let uploadedPhotoUrl = null;
      let photoUploadFailed = false;
      if (photoFile && canUploadPhoto) {
        setUploadingPhoto(true);
        try {
          const body = new FormData();
          body.append("photo", photoFile, photoFile.name || "participant-photo.jpg");
          const photoRes = await fetch(`/api/beneficiaries/${json.data.id}/photo`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body,
          });
          const photoJson = await photoRes.json();
          if (photoRes.ok && photoJson.success) {
            uploadedPhotoUrl = photoJson.data?.photoUrl || null;
          } else {
            photoUploadFailed = true;
          }
        } catch (err) {
          console.error("Participant photo upload failed:", err);
          photoUploadFailed = true;
        } finally {
          setUploadingPhoto(false);
        }
      }

      if (surveyPayload && !studentId) {
        // Keep the existing beneficiary-directory flow: create, then save the KYR form.
        const surveyRes = await fetch(`/api/beneficiaries/${json.data.id}/resilience-surveys`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(surveyPayload),
        });
        const surveyJson = await surveyRes.json();

        if (surveyJson.success) {
          toast.success(`Registered new participant: ${form.name.trim()}`);
        } else {
          toast.error("Participant created, but KYR form could not be saved.");
        }
      } else if (surveyPayload) {
        toast.success(`Registered new participant: ${form.name.trim()}`);
      } else {
        toast.success(
          studentId
            ? `${form.name.trim()} saved and linked to the student. The KYR form can be filled later.`
            : `${form.name.trim()} saved. You can fill the KYR form later from their profile.`
        );
      }

      if (photoUploadFailed) {
        toast.error(
          "Participant saved, but the profile photo could not be uploaded. You can add it later from their profile."
        );
      }

      const created = uploadedPhotoUrl
        ? { ...json.data, photoUrl: uploadedPhotoUrl }
        : json.data;
      onCreated?.(created);
      onClose?.();
    } catch (err) {
      console.error("Failed to add beneficiary:", err);
      toast.error("Failed to add participant. Please try again.");
    }
  };

  const handleCreateWithoutKyr = () => {
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length) {
      showErrors(validationErrors);
      return;
    }
    setErrors({});
    createBeneficiary(null);
  };

  const kyrProfileFields = buildKyrProfilePrefill(form);
  const kyrPrefill = kyrProfileFields.prefill;
  const kyrHidden = KYR_PROFILE_QUESTION_IDS;

  const inputClass =
    "w-full px-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-primary border-outline-variant bg-transparent text-on-surface text-base sm:text-sm";
  const fieldClass = (key) => `${inputClass}${errors[key] ? " ring-1 ring-error" : ""}`;
  const selectClass = (key) => `${fieldClass(key)} pr-9`;
  const fieldError = (key) =>
    errors[key] ? (
      <p data-add-error className="text-[11px] font-semibold text-error">{errors[key]}</p>
    ) : null;
  const labelClass = "text-xs font-semibold text-on-surface-variant uppercase tracking-wider";

  const stepSubtitle =
    step === "details"
      ? studentId
        ? "Step 1 of 2 — Basic details, documents and program assignment for the parent/guardian."
        : "Step 1 of 2 — Basic details, documents and program assignment."
      : "Step 2 of 2 — Fill the KYR form for this household.";

  return (
    <>
      <Modal
        title={heading}
        subtitle={stepSubtitle}
        onClose={onClose}
        size="lg"
        footer={
          step === "details" ? (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
              <ModalActionButton
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2 rounded-full border border-outline-variant hover:bg-surface-container transition-colors font-medium cursor-pointer bg-transparent"
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                type="button"
                onClick={handleCreateWithoutKyr}
                className="w-full sm:w-auto px-4 py-2 rounded-full border border-primary/30 text-primary hover:bg-primary/10 transition-colors font-semibold cursor-pointer flex items-center justify-center gap-2 bg-transparent"
              >
                Save &amp; Fill KYR Later
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="add-beneficiary-form"
                className="w-full sm:w-auto px-4 py-2 rounded-full bg-primary text-white hover:bg-primary/95 shadow-glow transition-all font-semibold cursor-pointer flex items-center justify-center gap-2"
              >
                Next: KYR Form
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </ModalActionButton>
            </div>
          ) : null
        }
      >
        <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider mb-4">
          <span className={step === "details" ? "text-primary" : "text-on-surface-variant"}>
            1. Basic Details
          </span>
          <span className="flex-1 h-px bg-surface-container-highest" />
          <span className={step === "kyr" ? "text-primary" : "text-on-surface-variant"}>
            2. KYR Form
          </span>
        </div>

        {step === "details" && (
          <form id="add-beneficiary-form" onSubmit={handleNext} noValidate className="space-y-4 text-sm">
            <p className="text-[11px] font-semibold text-on-surface-variant">
              Basic details are required. Identity proofs and bank details are optional — select
              <span className="font-bold"> Yes</span> only for the documents the participant has.
            </p>

            {canUploadPhoto && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-outline-variant/30 bg-surface-container/30 p-3">
                <div className="w-16 h-16 shrink-0 rounded-full overflow-hidden border-2 border-surface shadow-sm bg-primary/10 text-primary flex items-center justify-center">
                  <Avatar
                    src={photoPreview}
                    name={form.name || "Participant"}
                    className="w-full h-full object-cover"
                    fallbackClassName="text-lg font-bold"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Profile Photo{" "}
                    <span className="font-medium normal-case tracking-normal text-on-surface-variant">
                      (optional)
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-[16px] text-primary">upload</span>
                      Upload Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCamera(true)}
                      disabled={uploadingPhoto}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                      Take Photo
                    </button>
                    {photoFile && (
                      <button
                        type="button"
                        onClick={async () => {
                          const confirmed = await confirm({
                            title: "Remove Photo",
                            message: "Remove the selected participant photo?",
                            confirmText: "Remove",
                            variant: "danger",
                          });
                          if (confirmed) setSelectedPhoto(null);
                        }}
                        disabled={uploadingPhoto}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {photoFile && (
                    <p className="mt-1.5 truncate text-[10px] text-on-surface-variant">
                      {photoFile.name || "Camera photo selected"}
                    </p>
                  )}
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoSelect}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Full Name</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Joynal Abedin"
                  maxLength={60}
                  className={fieldClass("name")}
                  value={form.name}
                  onChange={(e) => updateField("name", toPersonNameInput(e.target.value))}
                />
                {fieldError("name")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Date of Birth</RequiredLabel></label>
                <DateInput
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  className={fieldClass("dob")}
                  value={form.dob}
                  onChange={(e) => updateField("dob", e.target.value)}
                />
                {fieldError("dob")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Gender</RequiredLabel></label>
                <select
                  required
                  className={selectClass("gender")}
                  value={form.gender}
                  onChange={(e) => updateField("gender", e.target.value)}
                >
                  <option value="">— Select —</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Don't want to respond">Don&apos;t want to respond</option>
                  <option value="Others">Others</option>
                </select>
                {fieldError("gender")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Mobile Number</RequiredLabel></label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter exactly 10 digits, without +91 or spaces."
                  placeholder="e.g. 9988771122"
                  className={fieldClass("mobNumber")}
                  value={form.mobNumber}
                  onChange={(e) => updateField("mobNumber", toMobileInput(e.target.value))}
                />
                {fieldError("mobNumber")}
                <span className="text-[10px] text-on-surface-variant">
                  10 digits, numbers only (no +91).
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Emergency Contact Number</RequiredLabel></label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter exactly 10 digits, without +91 or spaces."
                  placeholder="e.g. 9988771100"
                  className={fieldClass("emergencyContact")}
                  value={form.emergencyContact}
                  onChange={(e) => updateField("emergencyContact", toMobileInput(e.target.value))}
                />
                {fieldError("emergencyContact")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Caste</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. General, SC, ST"
                  maxLength={40}
                  className={fieldClass("caste")}
                  value={form.caste}
                  onChange={(e) => updateField("caste", e.target.value)}
                />
                {fieldError("caste")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Religion</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Islam, Hinduism"
                  maxLength={40}
                  className={fieldClass("religion")}
                  value={form.religion}
                  onChange={(e) => updateField("religion", e.target.value)}
                />
                {fieldError("religion")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>State</RequiredLabel></label>
                <SearchableSelect
                  value={form.state}
                  onChange={(state) => {
                    setForm((prev) => ({ ...prev, state, district: "" }));
                    setErrors((prev) => {
                      if (!prev.state && !prev.district) return prev;
                      const next = { ...prev };
                      delete next.state;
                      delete next.district;
                      return next;
                    });
                  }}
                  options={stateSelectOptions}
                  placeholder="— Select State —"
                  searchPlaceholder="Search states..."
                  className="w-full"
                  buttonClassName={`rounded-full py-2 ${errors.state ? "border-error" : ""}`}
                />
                {fieldError("state")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>District</RequiredLabel></label>
                <SearchableSelect
                  value={form.district}
                  onChange={(district) => updateField("district", district)}
                  options={districtSelectOptions}
                  placeholder={form.state ? "— Select District —" : "Select state first"}
                  searchPlaceholder="Search districts..."
                  emptyText="No districts found"
                  disabled={!form.state}
                  className="w-full"
                  buttonClassName={`rounded-full py-2 ${errors.district ? "border-error" : ""}`}
                />
                {fieldError("district")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Block</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kalgachia"
                  maxLength={60}
                  className={fieldClass("block")}
                  value={form.block}
                  onChange={(e) => updateField("block", e.target.value)}
                />
                {fieldError("block")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Ward / GP</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ward 2"
                  maxLength={40}
                  className={fieldClass("ward")}
                  value={form.ward}
                  onChange={(e) => updateField("ward", e.target.value)}
                />
                {fieldError("ward")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>Pincode</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  title="Pincode must be exactly 6 digits."
                  placeholder="e.g. 781319"
                  className={fieldClass("pincode")}
                  value={form.pincode}
                  onChange={(e) =>
                    updateField("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
                {fieldError("pincode")}
                <span className="text-[11px] text-on-surface-variant">6 digits (optional)</span>
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label className={labelClass}><RequiredLabel>Village</RequiredLabel></label>
                <SearchableSelect
                  value={form.village}
                  onChange={(village) => updateField("village", village)}
                  options={villageSelectOptions}
                  placeholder={
                    villagesLoading
                      ? "Loading villages..."
                      : villages.length === 0
                        ? "No assessed villages available"
                        : "— Select Village —"
                  }
                  searchPlaceholder="Search villages..."
                  emptyText="No assessed village found"
                  disabled={villagesLoading || villages.length === 0}
                  className="w-full"
                  buttonClassName={`rounded-full py-2 ${errors.village ? "border-error" : ""}`}
                />
                {fieldError("village")}
                <span className="text-[11px] text-on-surface-variant">
                  {villagesLoadError ? (
                    <span className="text-error">{villagesLoadError}</span>
                  ) : villages.length === 0 && !villagesLoading ? (
                    <>
                      Villages come from saved Village Assessments.{" "}
                      <a
                        href="/participants/village-assessments"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-primary hover:underline"
                      >
                        Add a village assessment
                      </a>{" "}
                      first.
                    </>
                  ) : (
                    "Choose from villages saved in Village Assessments."
                  )}
                </span>
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label className={labelClass}><RequiredLabel>Nearby Landmark</RequiredLabel></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Near Kalgachia College"
                  maxLength={120}
                  className={fieldClass("landmark")}
                  value={form.landmark}
                  onChange={(e) => updateField("landmark", e.target.value)}
                />
                {fieldError("landmark")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Primary Income Category</RequiredLabel></label>
                <select
                  required
                  className={selectClass("primaryIncomeType")}
                  value={form.primaryIncomeType}
                  onChange={(e) => updateField("primaryIncomeType", e.target.value)}
                >
                  {PRIMARY_INCOME_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
                {fieldError("primaryIncomeType")}
              </div>

              {form.primaryIncomeType === "Other" && (
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}><RequiredLabel>Specify Income Category</RequiredLabel></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Fishing, Pension"
                    maxLength={60}
                    className={fieldClass("primaryIncomeOther")}
                    value={form.primaryIncomeOther}
                    onChange={(e) => updateField("primaryIncomeOther", e.target.value)}
                  />
                  {fieldError("primaryIncomeOther")}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Socio-Economic Tier</RequiredLabel></label>
                <select
                  required
                  className={selectClass("tier")}
                  value={form.tier}
                  onChange={(e) => updateField("tier", e.target.value)}
                >
                  <option value="Tier 1">Tier 1 (Critical)</option>
                  <option value="Tier 2">Tier 2 (Progressing)</option>
                  <option value="Tier 3">Tier 3 (Stable)</option>
                </select>
                {fieldError("tier")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Monthly Income (₹)</RequiredLabel></label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="e.g. 3750"
                  className={fieldClass("monthlyIncome")}
                  value={form.monthlyIncome}
                  onChange={(e) => updateField("monthlyIncome", e.target.value)}
                />
                {fieldError("monthlyIncome")}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>Annual Income (₹) — Auto-calculated</label>
                <input
                  type="number"
                  readOnly
                  tabIndex={-1}
                  className={`${inputClass} bg-surface-container/50 cursor-not-allowed`}
                  value={annualIncome}
                  placeholder="Calculated from monthly income"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}><RequiredLabel>Household Size</RequiredLabel></label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  required
                  className={fieldClass("householdSize")}
                  value={form.householdSize}
                  onChange={(e) => updateField("householdSize", e.target.value)}
                />
                {fieldError("householdSize")}
              </div>
            </div>

            <div className="pt-2">
              <h4 className="text-xs font-bold text-primary uppercase tracking-wide mb-2">Identity Cards &amp; Documents</h4>
              <p className="text-[10px] text-on-surface-variant mb-3">
                Select Yes only for documents the participant has. When a document is available,
                enter its number and tick the support box if it needs correction. When it is not
                available, tick the support box if help is needed to obtain it.
              </p>
              <BeneficiaryDocumentsFields
                documents={form.documents}
                onUpdate={updateDocument}
                errors={errors}
              />
            </div>

            <div className="pt-2">
              <h4 className="text-xs font-bold text-primary uppercase tracking-wide mb-2">Bank Details</h4>
              <p className="text-[10px] text-on-surface-variant mb-3">Optional. Add these later from the participant profile if not available now.</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Bank Name</label>
                  <input
                    type="text"
                    placeholder="e.g. State Bank of India"
                    className={fieldClass("bankName")}
                    value={form.bankName}
                    onChange={(e) => updateField("bankName", e.target.value)}
                  />
                  {fieldError("bankName")}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Account Number</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={18}
                    pattern="[0-9]{9,18}"
                    title="Bank account number must be 9 to 18 digits."
                    placeholder="e.g. 30928409184"
                    className={fieldClass("bankAccountNo")}
                    value={form.bankAccountNo}
                    onChange={(e) => updateField("bankAccountNo", toBankAccountInput(e.target.value))}
                  />
                  {fieldError("bankAccountNo")}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>IFSC Code</label>
                  <input
                    type="text"
                    maxLength={11}
                    pattern="[A-Z]{4}0[A-Z0-9]{6}"
                    title="IFSC must be in the format SBIN0007421."
                    placeholder="e.g. SBIN0007421"
                    className={fieldClass("bankIfsc")}
                    value={form.bankIfsc}
                    onChange={(e) => updateField("bankIfsc", toIfscInput(e.target.value))}
                  />
                  {fieldError("bankIfsc")}
                </div>
              </div>
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg bg-surface-container-low/40 px-3 py-2 text-[11px] font-medium text-on-surface">
                <input
                  type="checkbox"
                  checked={Boolean(bankSupportType)}
                  onChange={(event) => updateBankSupport(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <span>
                  {hasBankDetails
                    ? "Needs help/support correcting the bank account details"
                    : "Needs help/support opening a bank account"}
                </span>
              </label>
            </div>

            <div className="pt-2">
              <label className={labelClass}><RequiredLabel>Livelihood Program</RequiredLabel></label>
              <SearchableSelect
                value={form.programId}
                onChange={(programId) => updateField("programId", programId)}
                options={programSelectOptions}
                placeholder="— Select a program —"
                searchPlaceholder="Search programs..."
                emptyText="No programs found"
                className="w-full mt-1.5"
                buttonClassName={`rounded-full py-2 ${errors.programId ? "border-error" : ""}`}
              />
              {errors.programId && (
                <p data-add-error className="text-[11px] font-semibold text-error mt-1">{errors.programId}</p>
              )}
              <p className="text-xs text-on-surface-variant italic mt-2">
                The participant will be assigned to this program.
              </p>
            </div>

          </form>
        )}

        {step === "kyr" && (
          <ResilienceSurveyForm
            mode="embedded"
            prefill={kyrPrefill}
            hideQuestionIds={kyrHidden}
            onBack={() => setStep("details")}
            onSubmit={(surveyPayload) => createBeneficiary(surveyPayload)}
          />
        )}
      </Modal>

      <SelfieCaptureModal
        open={showCamera}
        title="Participant photo"
        description="Take a photo of the participant, or close this to upload one from the device."
        facingMode="environment"
        mirror={false}
        captureLabel="Capture Photo"
        useLabel="Use Photo"
        showSkip={false}
        onClose={() => setShowCamera(false)}
        onUse={handleCameraPhoto}
      />
    </>
  );
}
