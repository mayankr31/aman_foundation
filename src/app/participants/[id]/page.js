"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/useAuth";
import ConfirmActionModal from "@/components/ConfirmActionModal";
import PhotoLightbox from "@/components/PhotoLightbox";
import PhotoSourceModal from "@/components/PhotoSourceModal";
import SelfieCaptureModal from "@/components/attendance/SelfieCaptureModal";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { computeCapacityScore, computeCapacityTotalScore, getCapacityMaxScore } from "@/lib/capacityDictionaries";
import { BENEFICIARY_TABS, labelFromSlug, slugFromLabel } from "@/lib/beneficiaryTabs";
import useAutoScrollActiveTab from "@/lib/useAutoScrollActiveTab";
import ResilienceSurveyForm from "@/components/ResilienceSurveyForm";
import { buildKyrProfilePrefill } from "@/lib/kyrFormSchema";
import DateInput from "@/components/ui/DateInput";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import SearchableSelect from "@/components/ui/SearchableSelect";
import BeneficiaryDocumentsFields from "@/components/documents/BeneficiaryDocumentsFields";
import { formatDate } from "@/lib/date";
import { formatPriorityBreakdown, summarizeSolutionPlans } from "@/lib/solutionPlanStatus";
import { INDIA_STATES, getDistrictsForState, withCurrentOption, normalizeStateName } from "@/lib/indiaLocations";
import { PRIMARY_INCOME_CATEGORIES, isKnownIncomeCategory, MONTH_OPTIONS, getIncomePeriod, formatIncomePeriod } from "@/lib/incomeCategories";
import { useLivelihoodTypes } from "@/lib/useLivelihoodTypes";
import useVillageOptions from "@/lib/useVillageOptions";
import { computeBeneficiaryImpact, formatNumber, groupLivelihoodDetails } from "@/lib/beneficiaryImpact";
import {
  BENEFICIARY_DOCUMENTS,
  BENEFICIARY_DOCUMENT_SECTIONS,
  DOCUMENT_SUPPORT_TYPES,
  INSURANCE_CATEGORIES,
  applyBankAccountState,
  buildDocumentsState,
  createEmptyDocumentEntry,
  createEmptyDocumentsState,
  getDocumentAlerts,
  getDocumentPolicies,
  serializeDocuments,
  validateDocuments,
} from "@/lib/beneficiaryDocuments";
import {
  validateMobile,
  validateBankAccount,
  validateIfsc,
  validatePersonName,
  validateDateNotFuture,
  validateAmount,
  validateInteger,
  validateRequired,
  firstError,
  toMobileInput,
  toBankAccountInput,
  toIfscInput,
  toPersonNameInput,
} from "@/lib/validation";

const SHOW_TAKE_KYR_BUTTON = true;

export default function BeneficiaryProfileDetail() {
  return (
    <Suspense
      fallback={
        <div className="p-8 flex justify-center items-center h-96">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      }
    >
      <BeneficiaryProfileDetailContent />
    </Suspense>
  );
}

function ImpactProgramCard({ program }) {
  const isFarm = program.category === "FARM";
  const isMixed =
    program.category === "MIXED" || (!["FARM", "NON_FARM"].includes(program.category));
  const categoryLabel = isFarm ? "Farm" : isMixed ? "Integrated" : "Non-Farm";
  const categoryClass = isFarm
    ? "bg-primary-fixed text-on-primary-fixed"
    : isMixed
      ? "bg-indigo-100 text-indigo-700"
      : "bg-secondary-container/20 text-secondary";

  const components =
    Array.isArray(program.components) && program.components.length > 0
      ? program.components
      : [
          {
            id: program.id,
            typeLabel: program.typeLabel,
            kpis: program.kpis || [],
            computed: program.computed || [],
            notes: program.notes,
          },
        ];
  const hasMetrics = components.some(
    (component) => component.kpis?.length > 0 || component.computed?.length > 0
  );

  return (
    <div className="bg-surface-container-lowest rounded-xl p-5 shadow-ambient border border-outline-variant/10 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-on-surface text-base">{program.name}</h4>
            <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${categoryClass}`}>
              {categoryLabel}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant mt-1">
            {components.length} {components.length === 1 ? "activity" : "activities"} · Enrolled{" "}
            {formatDate(program.enrolledAt)}
          </p>
        </div>
        <p className="text-xs text-on-surface-variant shrink-0">
          {program.eventCount} event{program.eventCount === 1 ? "" : "s"}
          {program.lastEventDate ? ` · Last ${formatDate(program.lastEventDate)}` : ""}
        </p>
      </div>

      <div className="mt-4 space-y-4">
        {components.map((component) => (
          <div
            key={component.id}
            className="rounded-lg border border-outline-variant/10 bg-surface-container-low/30 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded">
                {component.typeLabel || "Program activity"}
              </span>
              {component.enrolledAt && (
                <span className="text-[10px] text-on-surface-variant">
                  Enrolled {formatDate(component.enrolledAt)}
                </span>
              )}
            </div>

            {component.kpis?.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                {component.kpis.map((kpi) => (
                  <div key={kpi.key} className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/10">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-on-surface-variant">{kpi.label}</p>
                    <p className="text-sm font-bold text-on-surface mt-1 break-words">{kpi.formatted}</p>
                  </div>
                ))}
              </div>
            )}

            {component.computed?.length > 0 && (
              <div className="space-y-3 mt-3">
                {component.computed.map((metric) => (
                  <div key={metric.key}>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>{metric.label}</span>
                      <span className="text-primary">{metric.formatted}</span>
                    </div>
                    <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${metric.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {component.notes && (
              <p className="text-xs text-on-surface-variant mt-3 border-t border-surface-container-high pt-2">
                {component.notes}
              </p>
            )}
          </div>
        ))}
      </div>

      {!hasMetrics && (
        <p className="text-xs text-on-surface-variant italic mt-4">
          Program assigned, but no impact values recorded yet. Edit the assignment to add its metrics.
        </p>
      )}
    </div>
  );
}

function BeneficiaryProfileDetailContent() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { token, user, isInitializing, can, canDeleteRecords } = useAuth();
  const permissionsReady = Boolean(user?.permissions);
  const canWrite = permissionsReady && can("participants", "WRITE");
  const canBrowseDirectory = permissionsReady && can("participants", "READ");
  const visibleTabs = canBrowseDirectory
    ? BENEFICIARY_TABS
    : BENEFICIARY_TABS.filter(({ slug }) => slug !== "id-proofs-bank-details");
  const { getTypeConfig } = useLivelihoodTypes(token, { enabled: canBrowseDirectory });
  const toast = useToast();
  const confirm = useConfirm();
  const activeTab = labelFromSlug(searchParams.get("tab")) || "Program History";
  const [beneficiary, setBeneficiary] = useState(null);
  const canEditParticipant = canWrite && beneficiary?.editable !== false;
  const [loading, setLoading] = useState(true);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const { containerRef: tabsContainerRef, setActiveRef: setActiveTabRef } = useAutoScrollActiveTab(
    activeTab,
    !loading && Boolean(beneficiary)
  );

  // Edit modal states
  const [showEditModal, setShowEditModal] = useState(false);
  const [showConfirmMigrate, setShowConfirmMigrate] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [editTab, setEditTab] = useState("Personal");

  // Form states matching database schema
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [mobNumber, setMobNumber] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [gender, setGender] = useState("");
  const [caste, setCaste] = useState("");
  const [religion, setReligion] = useState("");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [stateName, setStateName] = useState("");
  const [district, setDistrict] = useState("");
  const [block, setBlock] = useState("");
  const [ward, setWard] = useState("");
  const [village, setVillage] = useState("");
  const [pincode, setPincode] = useState("");
  const {
    villages: villageOptions,
    loading: villagesLoading,
    loadError: villagesLoadError,
  } = useVillageOptions(token, showEditModal);
  const [householdSize, setHouseholdSize] = useState(4);
  const [primaryIncomeType, setPrimaryIncomeType] = useState("");
  const [primaryIncomeOther, setPrimaryIncomeOther] = useState("");
  const [monthlyIncome, setMonthlyIncome] = useState("");
  const [tier, setTier] = useState("Tier 2");
  
  // Document registry
  const [documents, setDocuments] = useState(() => createEmptyDocumentsState());
  const [missingDocsOpen, setMissingDocsOpen] = useState(false);
  const [supportDocsOpen, setSupportDocsOpen] = useState(false);

  // Bank details
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");

  // Nested arrays
  const [familyMembers, setFamilyMembers] = useState([]);
  const [livestock, setLivestock] = useState([]);

  // Livelihood programs & assignments
  const [livelihoodPrograms, setLivelihoodPrograms] = useState([]);
  const [selectedProgramIds, setSelectedProgramIds] = useState([]);
  const [programSearch, setProgramSearch] = useState("");
  const [originalAssignments, setOriginalAssignments] = useState({});
  // Resilience Surveys
  const [surveys, setSurveys] = useState([]);
  const [adaptiveSurveys, setAdaptiveSurveys] = useState([]);
  const [absorptiveSurveys, setAbsorptiveSurveys] = useState([]);
  const [transformativeSurveys, setTransformativeSurveys] = useState([]);
  const [vulnerabilitySurveys, setVulnerabilitySurveys] = useState([]);
  const [solutionPlans, setSolutionPlans] = useState([]);
  const [editingSurvey, setEditingSurvey] = useState(null);

  // Profile photo
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showPhotoSource, setShowPhotoSource] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const photoInputRef = useRef(null);

  // Resilience score calculation selections (null = use latest submission)
  const [calcSelection, setCalcSelection] = useState({ adaptive: null, absorptive: null, transformative: null });
  const [isCalculatingResilience, setIsCalculatingResilience] = useState(false);

  // Migration History
  const [migrationRecords, setMigrationRecords] = useState([]);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [migrationForm, setMigrationForm] = useState({ migrationType: "SEASONAL", destination: "", migrationDate: "", expectedReturnDate: "", actualReturnDate: "", notes: "" });
  const [editMigrationId, setEditMigrationId] = useState(null);

  // Income Tracking
  const [incomeRecords, setIncomeRecords] = useState([]);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [incomeForm, setIncomeForm] = useState({ amount: "", month: "", year: "", source: "", notes: "" });
  const [incomeOtherSource, setIncomeOtherSource] = useState("");
  const [editIncomeId, setEditIncomeId] = useState(null);
  const [incomeYearFilter, setIncomeYearFilter] = useState(new Date().getFullYear());
  const incomeFilterInitialized = useRef(false);

  // Link Students
  const [showLinkStudentModal, setShowLinkStudentModal] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [allStudents, setAllStudents] = useState([]);
  const [studentSearchLoading, setStudentSearchLoading] = useState(false);

  // Removed singular scheme states as assignments are now handled in Program Details

  const loadBeneficiaryDetail = async () => {
    setLoading(true);
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      console.log("[Detail Page] Fetching for id:", id, "with token length:", token ? token.length : 0);
      const res = await fetch(`/api/beneficiaries/${id}`, { headers });
      
      const json = await res.json();
      console.log("[Detail Page] Beneficiary API response:", res.status, json);

      if (json.success) {
        const b = json.data;
        setBeneficiary(b);

        // Populate forms
        setName(b.name || "");
        setDob(b.dob ? b.dob.split("T")[0] : "");
        setMobNumber(toMobileInput(b.mobNumber || ""));
        setEmergencyContact(toMobileInput(b.emergencyContact || ""));
        setGender(b.gender || "");
        setCaste(b.caste || "");
        setReligion(b.religion || "");
        setAddress(b.address || "");
        setLandmark(b.landmark || "");
        setStateName(normalizeStateName(b.state || ""));
        setDistrict(b.district || "");
        setBlock(b.block || "");
        setWard(b.ward || "");
        setVillage(b.village || "");
        const addressText = (b.address || "").trim();
        const pinMatch = /(?:^|,\s*)(\d{6})\s*$/.exec(addressText);
        setPincode(pinMatch ? pinMatch[1] : "");
        setHouseholdSize(b.householdSize || 4);
        const loadedIncomeType = b.primaryIncomeType || "";
        if (loadedIncomeType && !isKnownIncomeCategory(loadedIncomeType)) {
          setPrimaryIncomeType("Other");
          setPrimaryIncomeOther(loadedIncomeType);
        } else {
          setPrimaryIncomeType(loadedIncomeType);
          setPrimaryIncomeOther("");
        }
        setMonthlyIncome(b.monthlyIncome ?? "");
        setTier(b.tier || "Tier 2");

        setDocuments(buildDocumentsState(b.documents, b));

        setBankName(b.bankName || "");
        setBankAccountNo(toBankAccountInput(b.bankAccountNo || ""));
        setBankIfsc(toIfscInput(b.bankIfsc || ""));

        const assignments = {};
        (b.livelihoodDetails || []).forEach((d) => {
          if (!d.programId) return;
          if (!assignments[d.programId]) assignments[d.programId] = [];
          assignments[d.programId].push(d.id);
        });
        setOriginalAssignments(assignments);
        setSelectedProgramIds(Object.keys(assignments));

        setFamilyMembers((b.familyMembers || []).map(f => ({
          name: f.name || "",
          relation: f.relation || "",
          dob: f.dob ? f.dob.split("T")[0] : "",
          contactInfo: toMobileInput(f.contactInfo || "")
        })));

        setLivestock((b.livestock || []).map(l => ({
          tagNumber: l.tagNumber || "",
          animalType: l.animalType || "Goat",
          breed: l.breed || "",
          ageMonths: l.ageMonths !== null ? l.ageMonths : "",
          healthStatus: l.healthStatus || "Healthy"
        })));

        setMigrationRecords(b.migrationRecords || []);

        // These requests are independent — run them together so the profile is
        // not limited by the slowest endpoint sequentially.
        const fetchJson = async (url) => {
          try {
            const res = await fetch(url, { headers });
            if (!res.ok) return null;
            const json = await res.json();
            return json.success ? json.data : null;
          } catch {
            return null;
          }
        };

        const [
          incomeData,
          resilienceData,
          adaptiveData,
          absorptiveData,
          transformativeData,
          vulnerabilityData,
          solutionData,
          programsData,
        ] = await Promise.all([
          fetchJson(`/api/beneficiaries/${id}/income`),
          fetchJson(`/api/beneficiaries/${id}/resilience-surveys`),
          fetchJson(`/api/beneficiaries/${id}/adaptive-surveys`),
          fetchJson(`/api/beneficiaries/${id}/absorptive-surveys`),
          fetchJson(`/api/beneficiaries/${id}/transformative-surveys`),
          fetchJson(`/api/beneficiaries/${id}/vulnerability-surveys`),
          fetchJson(`/api/beneficiaries/${id}/solution-plans`),
          canBrowseDirectory ? fetchJson("/api/livelihood/programs") : Promise.resolve(null),
        ]);

        if (incomeData) {
          setIncomeRecords(incomeData);

          if (!incomeFilterInitialized.current) {
            const years = [
              ...new Set(
                (incomeData || [])
                  .map((record) => getIncomePeriod(record).year)
                  .filter(Boolean)
              ),
            ];
            const currentYear = new Date().getFullYear();
            setIncomeYearFilter(
              years.includes(currentYear)
                ? currentYear
                : years.length
                  ? Math.max(...years)
                  : currentYear
            );
            incomeFilterInitialized.current = true;
          }
        }

        if (resilienceData) setSurveys(resilienceData);
        if (adaptiveData) setAdaptiveSurveys(adaptiveData);
        if (absorptiveData) setAbsorptiveSurveys(absorptiveData);
        if (transformativeData) setTransformativeSurveys(transformativeData);
        if (vulnerabilityData) setVulnerabilitySurveys(vulnerabilityData);
        if (solutionData) setSolutionPlans(solutionData);

        // Livelihood programs are only needed for editing program assignments.
        if (programsData) {
          setLivelihoodPrograms(programsData.programs || []);
        }
      }
    } catch (err) {
      console.error("Failed to load beneficiary detail:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isInitializing && permissionsReady && id && id !== "undefined" && id !== "null") {
      // Defer so the effect itself stays free of synchronous state updates.
      const timer = setTimeout(loadBeneficiaryDetail, 0);
      return () => clearTimeout(timer);
    }
  }, [id, token, isInitializing, permissionsReady]);

  useEffect(() => {
    incomeFilterInitialized.current = false;
  }, [id]);

  const handleCalculateResilience = async () => {
    if (resilienceScoreComputed === null) {
      toast.error("All three capacity surveys (Adaptive, Absorptive, Transformative) are required to calculate the resilience score.");
      return;
    }
    setIsCalculatingResilience(true);
    try {
      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ resilienceScore: resilienceScoreComputed }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Resilience score calculated and saved as ${resilienceScoreComputed}.`);
        loadBeneficiaryDetail();
      } else {
        toast.error(json.error || "Failed to save resilience score");
      }
    } catch (err) {
      console.error("Calculate resilience error:", err);
      toast.error("Failed to calculate resilience score.");
    } finally {
      setIsCalculatingResilience(false);
    }
  };

  const handleUpdateSurvey = async ({ responses, scores }) => {
    if (!editingSurvey) return;
    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch(`/api/beneficiaries/${id}/resilience-surveys/${editingSurvey.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ responses, scores }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success("KYR form updated successfully.");
        setEditingSurvey(null);
        const refreshRes = await fetch(`/api/beneficiaries/${id}/resilience-surveys`, { headers });
        if (refreshRes.ok) {
          const data = await refreshRes.json();
          if (data.success) setSurveys(data.data);
        }
      } else {
        toast.error(json.error || "Failed to update KYR form.");
      }
    } catch (err) {
      console.error("Update survey error:", err);
      toast.error("Failed to update KYR form.");
    }
  };

  const uploadPhoto = async (file) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("photo", file, file.name || "profile-photo.jpg");
      const res = await fetch(`/api/beneficiaries/${beneficiary?.id || id}/photo`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Profile photo updated.");
        loadBeneficiaryDetail();
      } else {
        toast.error(json.error || "Failed to upload photo.");
      }
    } catch (err) {
      console.error("Photo upload error:", err);
      toast.error("Failed to upload photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadPhoto(file);
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const handleCameraPhoto = async (blob) => {
    if (!blob) return;
    await uploadPhoto(blob);
    setShowCamera(false);
  };

  const updateDocument = (type, patch) => {
    setDocuments((prev) => ({
      ...prev,
      [type]: { ...prev[type], ...patch },
    }));
  };

  const hasBankDetails = Boolean(
    bankName.trim() || bankAccountNo.trim() || bankIfsc.trim()
  );
  const bankSupportType = documents.BANK_ACCOUNT?.supportType || null;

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

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    const activeMembers = familyMembers.filter((m) => m.name.trim() !== "");
    const documentErrorMessage = firstError(Object.values(validateDocuments(documents)));
    const validationMessage = firstError([
      validatePersonName(name, { required: true }),
      dob ? validateDateNotFuture(dob, { label: "Date of birth" }) : null,
      validateMobile(mobNumber),
      validateMobile(emergencyContact),
      validateBankAccount(bankAccountNo),
      validateIfsc(bankIfsc),
      validateAmount(monthlyIncome, { min: 0 }),
      validateInteger(householdSize, { min: 1, max: 20 }),
      validateRequired(village, "Village"),
      pincode && !/^\d{6}$/.test(pincode)
        ? "Pincode must be exactly 6 digits"
        : null,
      ...activeMembers.map((m) => validatePersonName(m.name, { required: true })),
      ...activeMembers.map((m) => validateMobile(m.contactInfo)),
    ]);
    if (documentErrorMessage || validationMessage) {
      if (documentErrorMessage) setEditTab("IDBank");
      toast.error(documentErrorMessage || validationMessage);
      return;
    }
    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const resolvedIncomeType =
        primaryIncomeType === "Other"
          ? primaryIncomeOther.trim() || "Other"
          : primaryIncomeType;
      const monthlyIncomeValue = monthlyIncome !== "" ? parseFloat(monthlyIncome) : null;
      const documentRows = serializeDocuments(applyBankAccountState(documents, hasBankDetails));
      const documentMap = new Map(documentRows.map((document) => [document.type, document]));
      const legacyDocumentValue = (type) => {
        const document = documentMap.get(type);
        return document?.hasDocument ? document.identifier || null : null;
      };

      const payload = {
        name,
        dob: dob || null,
        mobNumber,
        emergencyContact,
        gender,
        caste,
        religion,
        address:
          [village, landmark, ward, block, district, stateName, pincode]
            .map((s) => (s || "").trim())
            .filter(Boolean)
            .join(", ") || address,
        landmark,
        state: stateName,
        district,
        block,
        ward,
        village,
        householdSize: parseInt(householdSize),
        primaryIncomeType: resolvedIncomeType || null,
        annualIncome: monthlyIncomeValue !== null ? monthlyIncomeValue * 12 : null,
        monthlyIncome: monthlyIncomeValue,
        tier,
        aadhar: legacyDocumentValue("AADHAAR"),
        panCard: legacyDocumentValue("PAN"),
        voterId: legacyDocumentValue("VOTER_ID"),
        rationCard: legacyDocumentValue("RATION_CARD"),
        documents: documentRows,
        bankName,
        bankAccountNo,
        bankIfsc,
        familyMembers: familyMembers.filter(m => m.name.trim() !== ""),
        livestock: livestock.filter(l => (l.animalType || "").trim() !== ""),
        // Detailed assignments are applied separately below
      };

      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (json.success) {
        // Apply livelihood program assignment changes
        const toAdd = selectedProgramIds.filter((programId) => !originalAssignments[programId]);
        const toRemove = Object.entries(originalAssignments).filter(
          ([programId]) => !selectedProgramIds.includes(programId)
        );

        for (const programId of toAdd) {
          await fetch(`/api/livelihood/programs/${programId}/assignments`, {
            method: "POST",
            headers,
            body: JSON.stringify({ beneficiaryId: beneficiary.id, attributes: {} })
          });
        }
        for (const [programId, assignIds] of toRemove) {
          for (const assignId of assignIds) {
            await fetch(`/api/livelihood/programs/${programId}/assignments/${assignId}`, {
              method: "DELETE",
              headers
            });
          }
        }

        setShowEditModal(false);
        loadBeneficiaryDetail();
        toast.success("Profile updated");
      } else {
        toast.error(json.error || "Failed to update profile");
      }
    } catch (err) {
      console.error("Update profile error:", err);
      toast.error("Failed to update profile");
    }
  };

  const handleToggleMigrated = async () => {
    try {
      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ isMigrated: !beneficiary.isMigrated })
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Migration status updated");
      } else {
        toast.error(json.error || "Failed to update migration status");
      }
    } catch (err) {
      console.error("Update migration error:", err);
      toast.error("Failed to update migration status");
    } finally {
      setShowConfirmMigrate(false);
    }
  };

  const handleDeleteBeneficiary = async () => {
    try {
      const res = await fetch(`/api/beneficiaries/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Participant deleted successfully.");
        window.location.href = "/participants";
      } else {
        toast.error(json.error || "Failed to delete participant");
      }
    } catch (err) {
      console.error("Delete beneficiary error:", err);
      toast.error("Failed to delete participant");
    } finally {
      setShowConfirmDelete(false);
    }
  };

  const handleOpenMigrationForm = (record = null) => {
    if (record) {
      setEditMigrationId(record.id);
      setMigrationForm({
        migrationType: record.migrationType || "SEASONAL",
        destination: record.destination || "",
        migrationDate: record.migrationDate ? record.migrationDate.split("T")[0] : "",
        expectedReturnDate: record.expectedReturnDate ? record.expectedReturnDate.split("T")[0] : "",
        actualReturnDate: record.actualReturnDate ? record.actualReturnDate.split("T")[0] : "",
        notes: record.notes || ""
      });
    } else {
      setEditMigrationId(null);
      setMigrationForm({ migrationType: "SEASONAL", destination: "", migrationDate: "", expectedReturnDate: "", actualReturnDate: "", notes: "" });
    }
    setShowMigrationModal(true);
  };

  const handleCloseMigrationForm = () => {
    setShowMigrationModal(false);
    setEditMigrationId(null);
  };

  const handleMigrationSave = async (e) => {
    e.preventDefault();
    try {
      const headers = token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
      const url = `/api/beneficiaries/${id}/migrations`;
      const method = editMigrationId ? "PUT" : "POST";
      const payload = editMigrationId
        ? { ...migrationForm, migrationId: editMigrationId }
        : migrationForm;

      const res = await fetch(url, { method, headers, body: JSON.stringify(payload) });
      const json = await res.json();
      if (json.success) {
        handleCloseMigrationForm();
        loadBeneficiaryDetail();
        toast.success(editMigrationId ? "Migration record updated" : "Migration record added");
      } else {
        toast.error(json.error || "Failed to save migration record");
      }
    } catch (err) {
      console.error("Migration save error:", err);
      toast.error("Failed to save migration record");
    }
  };

  const handleDeleteMigration = async (recordId) => {
    const confirmed = await confirm({
      title: "Delete Migration Record",
      message: "Are you sure you want to delete this migration record?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/beneficiaries/${id}/migrations`, {
        method: "DELETE",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ migrationId: recordId }),
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Migration record deleted");
      } else {
        toast.error(json.error || "Failed to delete migration record");
      }
    } catch (err) {
      console.error("Delete migration error:", err);
      toast.error("Failed to delete migration record");
    }
  };

  const handleOpenIncomeForm = (record = null) => {
    if (record) {
      setEditIncomeId(record.id);
      const period = getIncomePeriod(record);
      const isCustomSource =
        Boolean(record.source) &&
        record.source !== "Other" &&
        !PRIMARY_INCOME_CATEGORIES.includes(record.source);
      setIncomeForm({
        amount: record.amount ?? "",
        month: period.month || "",
        year: period.year || "",
        source: isCustomSource ? "Other" : (record.source || ""),
        notes: record.notes || ""
      });
      setIncomeOtherSource(isCustomSource ? (record.source || "") : "");
    } else {
      const now = new Date();
      const defaultYear = incomeYearFilter || now.getFullYear();
      const defaultMonth = defaultYear === now.getFullYear() ? now.getMonth() + 1 : 1;
      setEditIncomeId(null);
      setIncomeForm({ amount: "", month: defaultMonth, year: defaultYear, source: "", notes: "" });
      setIncomeOtherSource("");
    }
    setShowIncomeModal(true);
  };

  const handleCloseIncomeForm = () => {
    setShowIncomeModal(false);
    setEditIncomeId(null);
    setIncomeOtherSource("");
  };

  const handleIncomeSave = async (e) => {
    e.preventDefault();

    const amountValue = Number.parseFloat(incomeForm.amount);
    if (!Number.isFinite(amountValue) || amountValue < 0) {
      toast.error("Enter a valid income amount.");
      return;
    }
    if (!incomeForm.month || !incomeForm.year) {
      toast.error("Select the month and year for this income entry.");
      return;
    }

    const month = Number(incomeForm.month);
    const year = Number(incomeForm.year);
    const resolvedSource = incomeForm.source === "Other" ? (incomeOtherSource.trim() || "Other") : incomeForm.source;

    const existingForPeriod = incomeRecords.find((record) => {
      const period = getIncomePeriod(record);
      return period.month === month && period.year === year;
    });

    if (editIncomeId && existingForPeriod && existingForPeriod.id !== editIncomeId) {
      toast.error("An income entry already exists for that month. Edit that entry instead.");
      return;
    }

    const targetId = editIncomeId || existingForPeriod?.id || null;

    try {
      const headers = token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
      const res = await fetch(`/api/beneficiaries/${id}/income`, {
        method: targetId ? "PATCH" : "POST",
        headers,
        body: JSON.stringify({
          ...(targetId ? { recordId: targetId } : {}),
          amount: amountValue,
          month,
          year,
          source: resolvedSource,
          notes: incomeForm.notes
        })
      });
      const json = await res.json();
      if (json.success) {
        setIncomeYearFilter(year);
        handleCloseIncomeForm();
        loadBeneficiaryDetail();
        toast.success(targetId ? "Income record updated successfully." : "Income record saved successfully.");
      } else {
        toast.error(json.error || "Failed to save income record");
      }
    } catch (err) {
      console.error("Income save error:", err);
      toast.error("Failed to save income record.");
    }
  };

  const handleDeleteIncome = async (recordId) => {
    const confirmed = await confirm({
      title: "Delete Income Record",
      message: "Are you sure you want to delete this income record?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/beneficiaries/${id}/income`, {
        method: "DELETE",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ recordId })
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Income record deleted.");
      } else {
        toast.error(json.error || "Failed to delete income record");
      }
    } catch (err) {
      console.error("Delete income error:", err);
      toast.error("Failed to delete income record");
    }
  };

  const handleDeleteSurveyRecord = async (surveyType, surveyId) => {
    const confirmed = await confirm({
      title: "Delete Survey",
      message: `Are you sure you want to delete this ${surveyType} survey?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(
        `/api/beneficiaries/${id}/${surveyType}-surveys/${surveyId}`,
        { method: "DELETE", headers }
      );
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Survey deleted.");
      } else {
        toast.error(json.error || "Failed to delete survey");
      }
    } catch (err) {
      console.error("Delete survey error:", err);
      toast.error("Failed to delete survey");
    }
  };

  const handleDeleteSolutionPlan = async (planId) => {
    const confirmed = await confirm({
      title: "Delete Solution Plan",
      message: "Are you sure you want to delete this solution plan?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/beneficiaries/${id}/solution-plans/${planId}`, {
        method: "DELETE",
        headers,
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Solution plan deleted.");
      } else {
        toast.error(json.error || "Failed to delete solution plan");
      }
    } catch (err) {
      console.error("Delete solution plan error:", err);
      toast.error("Failed to delete solution plan");
    }
  };

  const handleStudentSearch = async (query) => {
    setStudentSearch(query);
    setStudentSearchLoading(true);
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const url = `/api/students${query ? `?search=${encodeURIComponent(query)}` : ""}`;
      const res = await fetch(url, { headers });
      const json = await res.json();
      if (json.success) {
        setAllStudents(json.data || []);
      }
    } catch (err) {
      console.error("Student search error:", err);
    } finally {
      setStudentSearchLoading(false);
    }
  };

  const handleLinkStudent = async (studentId) => {
    try {
      const headers = token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
      const res = await fetch(`/api/students/${studentId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ beneficiaryId: id })
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Student linked");
      } else {
        toast.error(json.error || "Failed to link student");
      }
    } catch (err) {
      console.error("Link student error:", err);
      toast.error("Failed to link student");
    }
  };

  const handleUnlinkStudent = async (studentId) => {
    const confirmed = await confirm({
      title: "Unlink Student",
      message: "Are you sure you want to unlink this student?",
      confirmText: "Unlink",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
      const res = await fetch(`/api/students/${studentId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ beneficiaryId: null })
      });
      const json = await res.json();
      if (json.success) {
        loadBeneficiaryDetail();
        toast.success("Student unlinked");
      } else {
        toast.error(json.error || "Failed to unlink student");
      }
    } catch (err) {
      console.error("Unlink student error:", err);
      toast.error("Failed to unlink student");
    }
  };

  const addFamilyMemberRow = () => {
    setFamilyMembers([...familyMembers, { name: "", relation: "Spouse", dob: "", contactInfo: "" }]);
  };

  const removeFamilyMemberRow = async (idx) => {
    const confirmed = await confirm({
      title: "Remove Family Member",
      message: "Remove this family member from the household registry?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    setFamilyMembers(familyMembers.filter((_, i) => i !== idx));
  };

  const updateFamilyMemberRow = (idx, field, val) => {
    const updated = [...familyMembers];
    updated[idx][field] = val;
    setFamilyMembers(updated);
  };

  const addLivestockRow = () => {
    setLivestock([...livestock, { tagNumber: "", animalType: "Goat", breed: "", ageMonths: "", healthStatus: "Healthy" }]);
  };

  const removeLivestockRow = async (idx) => {
    const confirmed = await confirm({
      title: "Remove Livestock Asset",
      message: "Remove this animal from the participant's livestock inventory?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    setLivestock(livestock.filter((_, i) => i !== idx));
  };

  const updateLivestockRow = (idx, field, val) => {
    const updated = [...livestock];
    updated[idx][field] = val;
    setLivestock(updated);
  };

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!beneficiary) {
    return <div className="p-8 text-center text-on-surface-variant font-medium">Participant not found</div>;
  }

  const resolveSelection = (list, selectedId) => {
    return (selectedId && list.find(s => s.id === selectedId)) || list[0] || null;
  };

  const adaptiveSelection = resolveSelection(adaptiveSurveys, calcSelection.adaptive);
  const absorptiveSelection = resolveSelection(absorptiveSurveys, calcSelection.absorptive);
  const transformativeSelection = resolveSelection(transformativeSurveys, calcSelection.transformative);

  const adaptivePct = adaptiveSelection ? computeCapacityScore('adaptive', adaptiveSelection.responses) : null;
  const absorptivePct = absorptiveSelection ? computeCapacityScore('absorptive', absorptiveSelection.responses) : null;
  const transformativePct = transformativeSelection ? computeCapacityScore('transformative', transformativeSelection.responses) : null;

  const resilienceScoreComputed = (adaptivePct !== null && absorptivePct !== null && transformativePct !== null)
    ? Math.round((adaptivePct + absorptivePct + transformativePct) / 3)
    : null;

  const missingCapacityTypes = [];
  if (!adaptiveSelection) missingCapacityTypes.push("Adaptive Capacity");
  if (!absorptiveSelection) missingCapacityTypes.push("Absorptive Capacity");
  if (!transformativeSelection) missingCapacityTypes.push("Transformative Capacity");

  const score = resilienceScoreComputed;
  const strokeDashoffset = score !== null ? 251.2 - (score / 100) * 251.2 : 251.2;

  // Basic-detail fields that must be locked (read-only) in the KYR form.
  const kyrProfileFields = buildKyrProfilePrefill(beneficiary);

  const impact = computeBeneficiaryImpact(beneficiary, getTypeConfig);
  const livelihoodGroups = groupLivelihoodDetails(
    beneficiary?.livelihoodDetails || [],
    getTypeConfig
  );
  const livelihoodCategoryLabels = Array.from(
    new Set(livelihoodGroups.map((group) => group.category))
  )
    .map((category) =>
      category === "FARM" ? "Farm" : category === "NON_FARM" ? "Non-Farm" : "Integrated"
    )
    .join(" & ");
  const recordedCapacityCount = 3 - missingCapacityTypes.length;
  const farmImpactSummary = [
    impact.farmSummary.totalLand !== null
      ? `${formatNumber(impact.farmSummary.totalLand)} Ha total land`
      : null,
    impact.farmSummary.yieldEfficiency !== null
      ? `${impact.farmSummary.yieldEfficiency}% yield efficiency`
      : null,
    impact.farmSummary.revenueAchievement !== null
      ? `${impact.farmSummary.revenueAchievement}% revenue achievement`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const nonFarmImpactSummary = [
    impact.nonFarmSummary.totalInvestment !== null
      ? `₹${formatNumber(impact.nonFarmSummary.totalInvestment)} invested`
      : null,
    impact.nonFarmSummary.totalReturns !== null
      ? `₹${formatNumber(impact.nonFarmSummary.totalReturns)} returns`
      : null,
    impact.nonFarmSummary.portfolioRoi !== null
      ? `${impact.nonFarmSummary.portfolioRoi}% ROI`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const calculateAge = (dateString) => {
    if (!dateString) return "N/A";
    const birthday = new Date(dateString);
    const ageDifMs = Date.now() - birthday.getTime();
    const ageDate = new Date(ageDifMs);
    return Math.abs(ageDate.getUTCFullYear() - 1970) + " Years";
  };

  const editStateOptions = withCurrentOption(INDIA_STATES.map((state) => state.name), stateName);
  const editDistrictOptions = withCurrentOption(getDistrictsForState(stateName), district);
  const editVillageOptions = villageOptions.map((name) => ({ value: name, label: name }));
  if (village && !villageOptions.includes(village)) {
    editVillageOptions.unshift({
      value: village,
      label: `${village} (current value — not in Village Assessments)`,
    });
  }
  const parsedMonthlyIncome = parseFloat(monthlyIncome);
  const editAnnualIncome = Number.isFinite(parsedMonthlyIncome) ? parsedMonthlyIncome * 12 : "";

  const programCount =
    beneficiary.livelihoodDetails?.length || beneficiary.schemeEnrollments?.length || 0;
  const profileAddress =
    beneficiary.address ||
    [beneficiary.village, beneficiary.block, beneficiary.district, normalizeStateName(beneficiary.state)]
      .filter(Boolean)
      .join(", ") ||
    "Not provided";
  const locationLabel =
    beneficiary.village ||
    beneficiary.block ||
    beneficiary.district ||
    beneficiary.state ||
    beneficiary.address ||
    "";
  const locationSuffix = locationLabel ? ` from ${locationLabel}` : "";
  const profileDescription =
    programCount > 0
      ? `Rural development and livelihood participant${locationSuffix}. Enrolled in ${programCount} micro-development program${programCount === 1 ? "" : "s"}.`
      : `Rural development and livelihood participant${locationSuffix}, registered in the livelihood master registry.`;
  const profileAnnualIncome =
    beneficiary.monthlyIncome != null
      ? beneficiary.monthlyIncome * 12
      : beneficiary.annualIncome;

  const documentAlerts = getDocumentAlerts(beneficiary);
  const missingIdProofs = documentAlerts.missing;
  const supportDocuments = documentAlerts.support;
  const documentRegistry = buildDocumentsState(beneficiary.documents, beneficiary);

  const currentYear = new Date().getFullYear();
  const incomeYears = [
    ...new Set(
      incomeRecords
        .map((record) => getIncomePeriod(record).year)
        .filter(Boolean)
    ),
  ].sort((a, b) => b - a);
  const incomeYearOptions = [...new Set([currentYear, incomeYearFilter, ...incomeYears])].sort((a, b) => b - a);
  const incomeFormYearOptions = [
    ...new Set([
      ...incomeYears,
      ...Array.from({ length: 11 }, (_, index) => currentYear - index),
      Number(incomeForm.year) || currentYear,
    ]),
  ].sort((a, b) => b - a);

  const incomeYearRecords = incomeRecords
    .map((record) => ({ record, period: getIncomePeriod(record) }))
    .filter(({ period }) => period.year === incomeYearFilter)
    .sort((a, b) => b.period.month - a.period.month);

  const annualTrackedIncome = incomeYearRecords.reduce(
    (sum, { record }) => sum + (Number(record.amount) || 0),
    0
  );
  const recordedMonths = new Set(incomeYearRecords.map(({ period }) => period.month)).size;
  const monthlyAverageIncome = recordedMonths > 0 ? annualTrackedIncome / recordedMonths : 0;

  const solutionPlanSummary = summarizeSolutionPlans(solutionPlans);
  const solutionPlanBannerTone = solutionPlanSummary.totalOverdue > 0
    ? "border-rose-200 bg-rose-50 text-rose-900"
    : "border-amber-200 bg-amber-50 text-amber-900";

  const editingIncomeRecord = incomeRecords.find((record) => record.id === editIncomeId) || null;
  const duplicateIncomeRecord =
    incomeForm.month && incomeForm.year
      ? incomeRecords.find((record) => {
          const period = getIncomePeriod(record);
          return (
            period.month === Number(incomeForm.month) &&
            period.year === Number(incomeForm.year) &&
            record.id !== editIncomeId
          );
        }) || null
      : null;

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
      {/* Back link */}
      <Link
        href={canBrowseDirectory ? "/participants" : "/education/students"}
        className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
          arrow_back
        </span>
        <span className="text-[10px] font-bold uppercase tracking-widest font-sans">
          {canBrowseDirectory ? "Back to Participants Directory" : "Back to Students"}
        </span>
      </Link>

      {/* Header */}
      <header className="mb-5 md:mb-6 flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-label-md text-on-surface-variant mb-2 font-sans font-bold uppercase tracking-widest text-[10px]">
            {canBrowseDirectory ? "Livelihood Management" : "Family Profile"}
          </p>
          <h1 className="page-title text-on-surface">
            Participant Profile File
          </h1>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 font-sans sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
          {canEditParticipant && (
            <button
              onClick={() => setShowConfirmMigrate(true)}
              className="justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">
                {beneficiary.isMigrated ? "undo" : "moving"}
              </span>
              {beneficiary.isMigrated ? "Unmark Migrated" : "Mark Migrated"}
            </button>
          )}
          {canEditParticipant && (
            <button
              onClick={() => setShowEditModal(true)}
              className="justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">edit</span>
              Edit Profile
            </button>
          )}
          <button className="justify-center gradient-primary bg-primary text-on-primary px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium shadow-glow hover:opacity-90 transition-opacity flex items-center gap-1.5 sm:gap-2 cursor-pointer border-none">
            <span className="material-symbols-outlined text-[18px] shrink-0">download</span>
            Export Data
          </button>
          {canEditParticipant && canDeleteRecords && (
            <button
              onClick={() => setShowConfirmDelete(true)}
              className="justify-center bg-error-container text-on-error-container px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium hover:bg-error-container/80 transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-error/20"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">delete</span>
              Delete
            </button>
          )}
        </div>
      </header>

      {!canBrowseDirectory && (
        <div className="mb-6 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs sm:text-sm text-sky-800 flex items-start gap-2 font-sans">
          <span className="material-symbols-outlined text-[18px] shrink-0">info</span>
          <span>
            You are viewing this household through a student you support. Editing is disabled and
            identity/bank details are hidden.
          </span>
        </div>
      )}

      {solutionPlanSummary.hasIssues && (
        <div className={`mb-6 rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 font-sans ${solutionPlanBannerTone}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[20px] shrink-0">warning</span>
            <div className="min-w-0">
              <p className="font-bold text-sm">Solution Plan needs attention</p>
              <p className="text-xs sm:text-sm mt-0.5 leading-relaxed">
                {solutionPlanSummary.totalPending} pending activit{solutionPlanSummary.totalPending === 1 ? "y" : "ies"}
                {solutionPlanSummary.totalOverdue > 0 && (
                  <>, including <strong>{solutionPlanSummary.totalOverdue} with timeline exceeded</strong></>
                )}
                {" — "}
                {formatPriorityBreakdown(solutionPlanSummary.priorityBreakdown)}
              </p>
            </div>
          </div>
          <Link
            href={`/participants/${id}?tab=solution-board-planning`}
            scroll={false}
            className="shrink-0 self-start text-xs font-bold px-3 py-2 rounded-full bg-white/70 border border-current/20 hover:bg-white transition-colors whitespace-nowrap"
          >
            View Solution Board
          </Link>
        </div>
      )}

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Top Profile Section */}
        <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl p-3.5 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary-container/5 rounded-full blur-3xl -mr-20 -mt-20 transition-transform group-hover:scale-110 duration-700"></div>
          <div className="relative z-10">
          <div className="flex items-start gap-4 sm:gap-6">
            <div className="relative shrink-0">
              <div className="w-20 h-20 sm:w-28 sm:h-28 md:w-36 md:h-36 rounded-full overflow-hidden border-4 border-surface shadow-md bg-primary/10 text-primary flex items-center justify-center font-bold text-3xl sm:text-4xl">
                <Avatar
                  src={beneficiary.photoUrl}
                  name={beneficiary.name}
                  className="w-full h-full object-cover cursor-pointer"
                  fallbackClassName="text-3xl sm:text-4xl font-bold"
                  onClick={() => setLightboxPhoto(beneficiary.photoUrl)}
                />
              </div>
              {canEditParticipant && (
                <button
                  type="button"
                  onClick={() => setShowPhotoSource(true)}
                  disabled={uploadingPhoto}
                  title={beneficiary.photoUrl ? "Replace photo" : "Add photo"}
                  className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-md border border-surface cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {uploadingPhoto ? "hourglass_top" : "photo_camera"}
                  </span>
                </button>
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-1">
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-on-surface tracking-tight capitalize font-headline break-words">{beneficiary.name}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-primary-fixed text-on-primary-fixed text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full whitespace-nowrap w-fit">
                    Active Participant
                  </span>
                  {beneficiary.isMigrated && (
                    <span className="bg-surface-variant text-on-surface-variant text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full whitespace-nowrap w-fit">
                      Migrated
                    </span>
                  )}
                </div>
              </div>
              <p className="text-on-surface-variant text-sm max-w-3xl font-sans">
                {profileDescription}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-outline-variant/10 pt-5">
              <div className="grid grid-cols-2 gap-y-4 gap-x-3 font-sans text-sm sm:gap-y-5 sm:gap-x-4 sm:grid-cols-3 xl:grid-cols-4">
                <div className="col-span-2 min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Location</p>
                  <p className="text-on-surface font-bold break-words">{profileAddress}</p>
                </div>
                {beneficiary.landmark && (
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Nearby Landmark</p>
                    <p className="text-on-surface font-bold break-words">{beneficiary.landmark}</p>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Mobile Number</p>
                  <p className="text-on-surface font-bold break-words">{beneficiary.mobNumber || "N/A"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">DOB / Age</p>
                  <p className="text-on-surface font-bold break-words">
                    {formatDate(beneficiary.dob, "N/A")} ({calculateAge(beneficiary.dob)})
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Caste / Religion</p>
                  <p className="text-on-surface font-bold break-words">{beneficiary.caste || "General"} / {beneficiary.religion || "N/A"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Enrollment ID</p>
                  <p className="text-on-surface font-mono font-bold text-xs break-all">{beneficiary.enrolmentId}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Household Size</p>
                  <p className="text-on-surface font-bold">{beneficiary.householdSize} Members</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Socio-Economic Tier</p>
                  <p className="font-bold text-on-surface">{beneficiary.tier}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Emergency Contact</p>
                  <p className="font-bold text-on-surface break-words">{beneficiary.emergencyContact || "N/A"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Primary Income Category</p>
                  <p className="text-on-surface font-bold break-words">{beneficiary.primaryIncomeType || "N/A"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Annual Income</p>
                  <p className="text-on-surface font-bold break-words">{profileAnnualIncome ? `₹${profileAnnualIncome.toLocaleString()}` : "N/A"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant mb-1 uppercase font-bold tracking-wider">Monthly Income</p>
                  <p className="text-on-surface font-bold break-words">{beneficiary.monthlyIncome ? `₹${beneficiary.monthlyIncome.toLocaleString()}` : "N/A"}</p>
                </div>
              </div>

              {canBrowseDirectory && (missingIdProofs.length > 0 || supportDocuments.length > 0) && (
                <div className="mt-5 space-y-3 font-sans">
                  {missingIdProofs.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-error/20 bg-error-container/10">
                      <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:px-4">
                        <button
                          type="button"
                          onClick={() => setMissingDocsOpen((open) => !open)}
                          aria-expanded={missingDocsOpen}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-error text-[18px] shrink-0">report</span>
                          <span className="text-xs font-bold text-error">Missing documents</span>
                          <span className="rounded-full bg-error-container/70 px-2 py-0.5 text-[10px] font-bold text-on-error-container">
                            {missingIdProofs.length}
                          </span>
                          <span className={`material-symbols-outlined ml-auto text-[20px] text-error transition-transform ${missingDocsOpen ? "rotate-180" : ""}`}>
                            expand_more
                          </span>
                        </button>
                        {canEditParticipant && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditTab("IDBank");
                              setShowEditModal(true);
                            }}
                            className="shrink-0 self-end text-[11px] font-bold text-primary hover:underline sm:self-auto cursor-pointer bg-transparent border-none p-0"
                          >
                            Add details
                          </button>
                        )}
                      </div>
                      {missingDocsOpen && (
                        <div className="border-t border-error/15 px-3 py-3 sm:px-4">
                          <div className="space-y-2">
                            {BENEFICIARY_DOCUMENT_SECTIONS.map((section) => {
                              const sectionMissing = missingIdProofs.filter(
                                (document) => document.section === section.key
                              );
                              if (sectionMissing.length === 0) return null;

                              return (
                                <div key={section.key}>
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-error/70">
                                    {section.label}
                                  </p>
                                  <div className="mt-1 flex flex-wrap gap-1.5">
                                    {sectionMissing.map((document) => (
                                      <span
                                        key={document.type}
                                        className="max-w-full break-words rounded-full bg-error-container/60 px-2 py-0.5 text-[11px] font-semibold text-on-error-container"
                                      >
                                        {document.label}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {supportDocuments.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-900/10">
                      <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:px-4">
                        <button
                          type="button"
                          onClick={() => setSupportDocsOpen((open) => !open)}
                          aria-expanded={supportDocsOpen}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-amber-600 text-[18px] shrink-0">support_agent</span>
                          <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                            Documents needing support
                          </span>
                          <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                            {supportDocuments.length}
                          </span>
                          <span className={`material-symbols-outlined ml-auto text-[20px] text-amber-700 transition-transform ${supportDocsOpen ? "rotate-180" : ""}`}>
                            expand_more
                          </span>
                        </button>
                        {canEditParticipant && (
                          <button
                            type="button"
                            onClick={() => {
                              router.replace(`/participants/${id}?tab=${slugFromLabel("ID Proofs & Bank Details")}`, { scroll: false });
                              requestAnimationFrame(() => {
                                document.getElementById("participant-tab-content")?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                              });
                            }}
                            className="shrink-0 self-end text-[11px] font-bold text-primary hover:underline sm:self-auto cursor-pointer bg-transparent border-none p-0"
                          >
                            Review documents
                          </button>
                        )}
                      </div>
                      {supportDocsOpen && (
                        <div className="border-t border-amber-200/70 px-3 py-3 sm:px-4 dark:border-amber-900/30">
                          <div className="flex flex-wrap gap-1.5">
                            {supportDocuments.map((document) => (
                              <span
                                key={document.type}
                                className="max-w-full break-words rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
                              >
                                {document.label} —{" "}
                                {document.supportType === DOCUMENT_SUPPORT_TYPES.CORRECTION
                                  ? "Needs correction"
                                  : "Needs support obtaining"}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </div>

        {/* Resilience Score Dial */}
        <div className="lg:col-span-4 self-start bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient flex flex-col items-center justify-center relative overflow-hidden border border-outline-variant/10">
          <div className="absolute inset-0 bg-gradient-to-br from-surface-container-lowest to-surface-container-low opacity-50"></div>
          <h3 className="text-xs uppercase tracking-widest text-on-surface-variant text-center w-full relative z-10 mb-6 font-sans font-bold">
            Resilience Index Score
          </h3>
          <div className="relative w-48 h-48 flex items-center justify-center z-10">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                fill="transparent"
                r="40"
                stroke="var(--color-surface-container-highest)"
                strokeDasharray="251.2"
                strokeDashoffset="0"
                strokeWidth="8"
              ></circle>
              <circle
                className="drop-shadow-[0_2px_4px_rgba(0,104,87,0.3)]"
                cx="50"
                cy="50"
                fill="transparent"
                r="40"
                stroke="var(--color-primary)"
                strokeDasharray="251.2"
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                strokeWidth="8"
              ></circle>
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
              <span className="stat-value text-on-surface">
                {score !== null ? score : "N/A"}
              </span>
              {score !== null && (
                <span className="text-xs text-on-surface-variant font-medium uppercase tracking-widest mt-1">
                  / 100
                </span>
              )}
            </div>
          </div>
          {score === null && (
            <div className="mt-6 flex items-center gap-2 text-on-surface-variant bg-surface-container-high px-3 py-1.5 rounded-full relative z-10 font-sans">
              <span className="material-symbols-outlined text-[16px]">pending</span>
              <span className="text-xs font-bold uppercase tracking-wider">Not calculated yet</span>
            </div>
          )}

          <div className="relative z-10 w-full mt-6 pt-5 border-t border-surface-container-high text-left font-sans">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div>
                <p className="text-sm font-semibold text-on-surface">Composite Score</p>
                <p className="text-[10px] text-on-surface-variant">Average of 3 capacity scores</p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-2xl font-bold text-primary tracking-tight">{resilienceScoreComputed ?? "N/A"}</span>
                <span className="text-xs text-on-surface-variant font-medium"> / 100</span>
              </div>
            </div>
            <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden mb-4">
              {resilienceScoreComputed !== null && (
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, resilienceScoreComputed))}%` }}
                />
              )}
            </div>

            <div className="space-y-2 text-sm">
              {[
                { label: "Adaptive", key: 'adaptive', pct: adaptivePct, sel: adaptiveSelection, list: adaptiveSurveys },
                { label: "Absorptive", key: 'absorptive', pct: absorptivePct, sel: absorptiveSelection, list: absorptiveSurveys },
                { label: "Transformative", key: 'transformative', pct: transformativePct, sel: transformativeSelection, list: transformativeSurveys },
              ].map((item) => (
                <div key={item.key} className="p-2.5 bg-surface rounded-lg border border-outline-variant/10">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-semibold text-on-surface">{item.label}</span>
                    <span className={`text-xs font-bold ${item.pct !== null ? 'text-primary' : 'text-on-surface-variant'}`}>
                      {item.pct !== null ? `${item.pct}%` : "N/A"}
                    </span>
                  </div>
                  <select
                    value={item.sel?.id || ""}
                    onChange={(e) => setCalcSelection(prev => ({ ...prev, [item.key]: e.target.value || null }))}
                    disabled={item.list.length === 0}
                    className="w-full bg-surface-container border border-outline-variant/30 rounded px-2 py-1.5 pr-8 text-xs outline-none focus:ring-1 focus:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {item.list.length === 0 && <option value="">No submissions</option>}
                    {item.list.map(s => (
                      <option key={s.id} value={s.id}>
                        {formatDate(s.surveyDate)} — {computeCapacityScore(item.key, s.responses)}%
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {missingCapacityTypes.length > 0 && (
              <div className="mt-3 p-2.5 bg-error-container/10 border border-error/20 rounded-lg text-[11px] text-on-surface-variant">
                <p className="font-bold text-error mb-0.5">Missing submissions</p>
                <p>{missingCapacityTypes.join(", ")}</p>
              </div>
            )}

            {canEditParticipant && (
              <button
                onClick={handleCalculateResilience}
                disabled={resilienceScoreComputed === null || isCalculatingResilience}
                className="mt-3 w-full gradient-primary bg-primary text-on-primary px-3 py-2 rounded-full text-xs font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer shadow-glow disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-[16px]">calculate</span>
                {isCalculatingResilience ? "Calculating..." : "Calculate & Save Score"}
              </button>
            )}
          </div>
        </div>

        {/* Mobile tab selector */}
        <div className="lg:col-span-12 lg:hidden mt-4 mb-2 font-sans">
          <label htmlFor="beneficiary-tab" className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
            Profile section
          </label>
          <select
            id="beneficiary-tab"
            value={activeTab}
            onChange={(e) => router.replace(`/participants/${id}?tab=${slugFromLabel(e.target.value)}`, { scroll: false })}
            className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2.5 pr-9 text-sm font-semibold text-on-surface outline-none focus:border-primary"
          >
            {visibleTabs.map(({ label: tab }) => (
              <option key={tab} value={tab}>{tab}</option>
            ))}
          </select>
        </div>

        {/* Tabs Navigation */}
        <div ref={tabsContainerRef} className="hidden lg:flex lg:col-span-12 mt-4 mb-2 border-b border-surface-container-highest overflow-x-auto no-scrollbar font-sans">
          {visibleTabs.map(({ label: tab }) => {
            const isActive = activeTab === tab;
            const tabLabel = tab === "Family Directory" && beneficiary.familyMembers?.length
              ? `Family Directory (${beneficiary.familyMembers.length})`
              : tab === "Migration History"
                ? `Migration History (${migrationRecords.length})`
                : tab === "Income Tracking"
                  ? `Income Tracking (${incomeRecords.length})`
                  : tab;
            return (
              <button
                key={tab}
                ref={isActive ? setActiveTabRef : null}
                onClick={() => router.replace(`/participants/${id}?tab=${slugFromLabel(tab)}`, { scroll: false })}
                className={`px-3 sm:px-5 py-2.5 sm:py-3 whitespace-nowrap text-sm font-semibold border-b-2 transition-colors ${
                  isActive ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface hover:border-surface-container-highest"
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        {/* Dynamic Tab Contents */}
        <div id="participant-tab-content" className="lg:col-span-12 min-w-0 scroll-mt-24">
          {activeTab === "Program History" && (
            <div className="space-y-4">
              <div className="bg-primary-container/10 border border-primary/20 rounded-xl px-3 py-2.5 text-xs font-sans text-on-surface-variant flex gap-2.5 items-start leading-relaxed">
                <span className="material-symbols-outlined text-primary shrink-0 text-[18px]">info</span>
                <div>
                  <p className="font-bold text-primary">How Program History is Added</p>
                  <p>Program enrollment history is generated dynamically from the participant&apos;s database linkage. You can assign or remove programs by clicking <strong>Edit Profile</strong> above and opening the <strong>Programs</strong> tab.</p>
                </div>
              </div>

              {/* Active Scheme Enrollments */}
              <div className="bg-surface-container-lowest rounded-xl p-4 lg:p-5 shadow-ambient border border-outline-variant/10 font-sans">
                <h3 className="text-base font-bold text-on-surface mb-3 flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[20px]">history</span>
                  Active Livelihood Programs
                </h3>

                {(!beneficiary.livelihoodDetails || beneficiary.livelihoodDetails.length === 0) &&
                 (!beneficiary.goatRearingDetails || beneficiary.goatRearingDetails.length === 0) &&
                 (!beneficiary.sugarcaneDetails || beneficiary.sugarcaneDetails.length === 0) ? (
                  <p className="text-sm text-on-surface-variant italic">No program enrollments found. Enroll this participant through a program detail page.</p>
                ) : (
                  <div className="space-y-4">
                    {/* New Unified Livelihood Details — grouped per program */}
                    {livelihoodGroups.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider border-b border-surface-container-high pb-1.5">
                          {livelihoodCategoryLabels} Programs
                        </p>
                        {livelihoodGroups.map((group) => (
                          <div key={group.programId} className="bg-surface p-4 rounded-lg border border-surface-container-high">
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2.5">
                              <div className="min-w-0">
                                <h4 className="font-bold text-on-surface text-base break-words" title={group.program?.name || ""}>
                                  {group.program?.name || "Unknown Program"}
                                </h4>
                                <p className="text-[11px] text-on-surface-variant mt-0.5">
                                  {group.category === "FARM"
                                    ? "Farm"
                                    : group.category === "NON_FARM"
                                      ? "Non-Farm"
                                      : "Integrated"}{" "}
                                  · {group.components.length}{" "}
                                  {group.components.length === 1 ? "activity" : "activities"}
                                </p>
                              </div>
                              <span className="text-[11px] font-bold text-primary bg-primary-container/10 px-2 py-0.5 rounded shrink-0 w-fit">
                                Enrolled {formatDate(group.enrolledAt)}
                              </span>
                            </div>

                            <div className="space-y-3">
                              {group.components.map((detail) => (
                                <div
                                  key={detail.id}
                                  className="rounded-lg border border-outline-variant/10 bg-surface-container-lowest p-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider">
                                      {detail.typeLabel}
                                    </span>
                                    <span className="text-[10px] text-on-surface-variant">
                                      Enrolled {formatDate(detail.enrolledAt)}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs p-3 bg-surface-container-low rounded-lg border border-outline-variant/10">
                                    {detail.attributes && typeof detail.attributes === "object" && Object.entries(detail.attributes).map(([key, val]) => {
                                      if (val === null || val === undefined || val === "") return null;
                                      const label = key.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());
                                      let display = String(val);
                                      if (["investment", "returnsAmount", "estimatedRevenue", "actualRevenue"].includes(key)) {
                                        display = `₹${Number(val).toLocaleString("en-IN")}`;
                                      } else if (key === "roiPercentage") {
                                        display = `${Number(val).toFixed(1)}%`;
                                      } else if (typeof val === "number") {
                                        display = Number(val).toLocaleString("en-IN");
                                      }
                                      return (
                                        <div key={key}>
                                          <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">{label}</p>
                                          <p className="text-on-surface font-bold text-sm mt-0.5">{display}</p>
                                        </div>
                                      );
                                    })}
                                    {detail.notes && (
                                      <div className="col-span-full border-t border-surface-container-high pt-2 mt-1">
                                        <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Notes</p>
                                        <p className="text-on-surface-variant text-sm mt-0.5">{detail.notes}</p>
                                      </div>
                                    )}
                                  </div>

                                  {detail.events && detail.events.length > 0 && (
                                    <div className="mt-3 border-t border-surface-container-high pt-3">
                                      <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[10px] mb-2">Events</p>
                                      <div className="space-y-2">
                                        {detail.events.map((evt) => (
                                          <div key={evt.id} className="flex flex-wrap items-start gap-2 p-2 bg-surface-container-low rounded border border-outline-variant/10 text-xs">
                                            <span className="px-2 py-0.5 rounded font-semibold bg-slate-100 text-slate-700 shrink-0">{evt.eventType}</span>
                                            <span className="text-on-surface-variant">{formatDate(evt.eventDate)}</span>
                                            {evt.quantity != null && <span className="text-on-surface-variant">Qty: {evt.quantity}</span>}
                                            {evt.notes && <span className="text-on-surface-variant truncate max-w-xs">{evt.notes}</span>}
                                            {evt.photoUrl && (
                                              <button onClick={() => setLightboxPhoto(evt.photoUrl)} className="shrink-0 w-8 h-8 rounded overflow-hidden border border-outline-variant/20 cursor-pointer bg-transparent p-0 ml-auto">
                                                <img src={evt.photoUrl} alt="Event" className="w-full h-full object-cover" />
                                              </button>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Legacy Goat Rearing Details */}
                    {beneficiary.goatRearingDetails && beneficiary.goatRearingDetails.length > 0 && (
                      <div className="space-y-4">
                        <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider border-b border-surface-container-high pb-2">Legacy — Goat Rearing</p>
                        {beneficiary.goatRearingDetails.map((detail, idx) => (
                          <div key={detail.id || idx} className="bg-surface p-5 rounded-lg border border-surface-container-high">
                            <h4 className="font-bold text-on-surface text-sm mb-3">{detail.goatRearingProgram?.name || "Unassigned"}</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs p-3 bg-surface-container-lowest rounded-lg">
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Goats</p><p className="text-on-surface font-bold text-sm mt-0.5">{detail.goatsAssigned}</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Investment</p><p className="text-on-surface font-bold text-sm mt-0.5">₹{detail.investment?.toLocaleString() || "N/A"}</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Returns</p><p className="text-on-surface font-bold text-sm mt-0.5">₹{detail.returnsAmount?.toLocaleString() || "N/A"}</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">ROI</p><p className="text-primary font-bold text-sm mt-0.5">{detail.roiPercentage != null ? `${detail.roiPercentage}%` : "N/A"}</p></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Legacy Sugarcane Details */}
                    {beneficiary.sugarcaneDetails && beneficiary.sugarcaneDetails.length > 0 && (
                      <div className="space-y-4">
                        <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider border-b border-surface-container-high pb-2">Legacy — Sugarcane</p>
                        {beneficiary.sugarcaneDetails.map((detail, idx) => (
                          <div key={detail.id || idx} className="bg-surface p-5 rounded-lg border border-surface-container-high">
                            <h4 className="font-bold text-on-surface text-sm mb-3">{detail.sugarcaneProgram?.name || "Unassigned"}</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs p-3 bg-surface-container-lowest rounded-lg">
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Land</p><p className="text-on-surface font-bold text-sm mt-0.5">{detail.hectaresAllotted} Ha</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Soil / Water</p><p className="text-on-surface font-bold text-sm mt-0.5">{detail.soilType || "N/A"} / {detail.waterSource || "N/A"}</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Stage</p><p className="text-secondary font-bold text-sm mt-0.5 uppercase">{detail.cropStage}</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Yield (Est/Actual)</p><p className="text-on-surface font-bold text-sm mt-0.5">{detail.estimatedYieldTons}/{detail.actualYieldTons || "—"} T</p></div>
                              <div><p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Revenue (Est/Actual)</p><p className="text-on-surface font-bold text-sm mt-0.5">₹{detail.estimatedRevenue?.toLocaleString() || "N/A"} / {detail.actualRevenue ? `₹${detail.actualRevenue.toLocaleString()}` : "N/A"}</p></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Livestock Assets Card */}
              <div className="bg-surface-container-lowest rounded-xl p-4 lg:p-5 shadow-ambient border border-outline-variant/10 font-sans">
                <h3 className="text-base font-bold text-on-surface mb-3 flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[20px]">pets</span>
                  Livestock Assets inventory
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {beneficiary.livestock && beneficiary.livestock.length > 0 ? (
                    beneficiary.livestock.map((l) => (
                      <div key={l.id} className="p-4 border border-surface-container-high rounded-xl bg-surface-container-low/30 relative">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="px-2 py-0.5 rounded text-[9px] bg-primary-fixed text-on-primary-fixed uppercase tracking-wider font-bold">
                              {l.animalType}
                            </span>
                            <h4 className="font-bold text-on-surface text-base mt-2">{l.tagNumber}</h4>
                            <p className="text-xs text-on-surface-variant mt-0.5">{l.breed || "Local Breed"} • {l.ageMonths ? `${l.ageMonths} Months` : "N/A"}</p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                            l.healthStatus === "Healthy" ? "bg-primary/10 text-primary" : "bg-error-container text-on-error-container"
                          }`}>
                            {l.healthStatus}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="col-span-1 md:col-span-2 text-sm text-on-surface-variant italic">No livestock assets allocated to this participant.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "KYR Form" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">assignment</span>
                    KYR Form
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-1">
                    Assess the family's capacity to absorb, adapt and transform.
                  </p>
                </div>
                {/* Set SHOW_TAKE_KYR_BUTTON to true to re-enable the survey entry point. */}
                {SHOW_TAKE_KYR_BUTTON && canEditParticipant && (
                  <Link
                    href={`/participants/${id}/kyr-survey`}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Take KYR Form
                  </Link>
                )}
              </div>

              <div className="space-y-4">
                {surveys && surveys.length > 0 ? (
                  surveys.map((survey) => (
                    <div key={survey.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col gap-4 font-sans">
                      <div>
                        <p className="font-bold text-on-surface">Survey Date: {formatDate(survey.surveyDate)}</p>
                        <p className="text-xs text-on-surface-variant mt-1">
                          Overall Score: <span className="font-bold text-primary">{survey.overallScore}%</span>
                        </p>
                      </div>
                      
                      <div className="pt-4 border-t border-surface-container-highest flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={`/participants/${id}/responses/kyr/${survey.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          View Full Response
                        </Link>
                        {canEditParticipant && (
                          <button
                            type="button"
                            onClick={() => setEditingSurvey(survey)}
                            className="text-secondary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            Edit
                          </button>
                        )}
                        {canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSurveyRecord("resilience", survey.id)}
                            className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No surveys have been taken for this participant yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Adaptive Capacity" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">trending_up</span>
                    Adaptive Capacity Tool
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-1">
                    Assess the household's ability to adapt to new situations.
                  </p>
                </div>
                {canEditParticipant && (
                  <Link
                    href={`/participants/${id}/adaptive-capacity`}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Take New Survey
                  </Link>
                )}
              </div>

              <div className="space-y-4">
                {adaptiveSurveys && adaptiveSurveys.length > 0 ? (
                  adaptiveSurveys.map((survey) => (
                    <div key={survey.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col font-sans">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-on-surface">Survey Date: {formatDate(survey.surveyDate)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-on-surface-variant">
                            Score: <span className="font-bold text-primary">{computeCapacityTotalScore('adaptive', survey.responses)?.toFixed(2)}</span> / {getCapacityMaxScore('adaptive')}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-surface-container-highest flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={`/participants/${id}/responses/adaptive/${survey.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          View Full Response
                        </Link>
                        {canDeleteRecords && (
                          <button type="button" onClick={() => handleDeleteSurveyRecord("adaptive", survey.id)} className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer">
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No adaptive capacity surveys have been taken for this participant yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Absorptive Capacity" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">shield</span>
                    Absorptive Capacity Tool
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-1">
                    Assess the household's ability to absorb shocks and disasters.
                  </p>
                </div>
                {canEditParticipant && (
                  <Link
                    href={`/participants/${id}/absorptive-capacity`}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Take New Survey
                  </Link>
                )}
              </div>

              <div className="space-y-4">
                {absorptiveSurveys && absorptiveSurveys.length > 0 ? (
                  absorptiveSurveys.map((survey) => (
                    <div key={survey.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col font-sans">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-on-surface">Survey Date: {formatDate(survey.surveyDate)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-on-surface-variant">
                            Score: <span className="font-bold text-primary">{computeCapacityTotalScore('absorptive', survey.responses)?.toFixed(2)}</span> / {getCapacityMaxScore('absorptive')}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-surface-container-highest flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={`/participants/${id}/responses/absorptive/${survey.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          View Full Response
                        </Link>
                        {canDeleteRecords && (
                          <button type="button" onClick={() => handleDeleteSurveyRecord("absorptive", survey.id)} className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer">
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No absorptive capacity surveys have been taken for this participant yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Transformative Capacity" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">architecture</span>
                    Transformative Capacity Tool
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-1">
                    Assess systemic changes and access to markets, services, and opportunities.
                  </p>
                </div>
                {canEditParticipant && (
                  <Link
                    href={`/participants/${id}/transformative-capacity`}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Take New Survey
                  </Link>
                )}
              </div>

              <div className="space-y-4">
                {transformativeSurveys && transformativeSurveys.length > 0 ? (
                  transformativeSurveys.map((survey) => (
                    <div key={survey.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col font-sans">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-on-surface">Survey Date: {formatDate(survey.surveyDate)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-on-surface-variant">
                            Score: <span className="font-bold text-primary">{computeCapacityTotalScore('transformative', survey.responses)?.toFixed(2)}</span> / {getCapacityMaxScore('transformative')}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-surface-container-highest flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={`/participants/${id}/responses/transformative/${survey.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          View Full Response
                        </Link>
                        {canDeleteRecords && (
                          <button type="button" onClick={() => handleDeleteSurveyRecord("transformative", survey.id)} className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer">
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No transformative capacity surveys have been taken for this participant yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Vulnerability" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">warning</span>
                    Vulnerability Assessment Tool
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-1">
                    Assess the shocks, hardships, and effects faced by the household.
                  </p>
                </div>
                {canEditParticipant && (
                  <Link
                    href={`/participants/${id}/vulnerability`}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Take New Survey
                  </Link>
                )}
              </div>

              <div className="space-y-4">
                {vulnerabilitySurveys && vulnerabilitySurveys.length > 0 ? (
                  vulnerabilitySurveys.map((survey) => (
                    <div key={survey.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col font-sans">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-on-surface">Survey Date: {formatDate(survey.surveyDate)}</p>
                          <p className="text-xs text-on-surface-variant mt-1">Shocks, Hardships, and Severities Recorded</p>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-surface-container-highest flex flex-wrap items-center gap-x-3 gap-y-2">
                        <Link href={`/participants/${id}/responses/vulnerability/${survey.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          View Full Response
                        </Link>
                        {canDeleteRecords && (
                          <button type="button" onClick={() => handleDeleteSurveyRecord("vulnerability", survey.id)} className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer">
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No vulnerability surveys have been taken for this participant yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Solution Board & Planning" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6 font-sans">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-4 border-b border-surface-container-highest pb-6">
                <div>
                  <h3 className="text-xl font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">assignment_turned_in</span>
                    Solution Board & Planning
                  </h3>
                  <p className="text-sm text-on-surface-variant font-sans mt-2 max-w-2xl">
                    View the reference documents to understand resilience gaps, then create a customized action plan prioritizing key areas for the household.
                  </p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-col sm:gap-3 sm:min-w-[200px]">
                  <Link
                    href={`/participants/${id}/solution-board-reference`}
                    className="w-full bg-surface-container-highest text-on-surface border border-outline-variant/30 px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-semibold hover:bg-surface-container-highest/80 transition-colors flex items-center justify-center gap-1.5 sm:gap-2 text-center leading-tight"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0">menu_book</span>
                    View Reference Board
                  </Link>
                  {canEditParticipant && (
                    <Link
                      href={`/participants/${id}/solution-plan`}
                      className="w-full gradient-primary bg-primary text-on-primary px-2.5 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 sm:gap-2 shadow-glow text-center leading-tight"
                    >
                      <span className="material-symbols-outlined text-[18px] shrink-0">add</span>
                      Create Solution Plan
                    </Link>
                  )}
                </div>
              </div>

              {solutionPlanSummary.hasIssues && (
                <div className={`rounded-xl border p-4 font-sans ${solutionPlanBannerTone}`}>
                  <p className="font-bold text-sm flex items-center gap-2 mb-2">
                    <span className="material-symbols-outlined text-[18px]">warning</span>
                    Activities requiring follow-up
                  </p>
                  <ul className="space-y-1.5 text-xs sm:text-sm">
                    {solutionPlanSummary.priorityBreakdown.map((item, index) => (
                      <li key={`${item.planId}-${index}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold">{item.priorityName}</span>
                        <span>
                          — {item.pending} pending
                          {item.overdue > 0 && (
                            <strong className="text-rose-700"> ({item.overdue} overdue)</strong>
                          )}
                        </span>
                        {item.planCreatedAt && (
                          <span className="text-[10px] opacity-70">Plan {formatDate(item.planCreatedAt)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h4 className="font-bold text-on-surface mb-4">Saved Solution Plans</h4>
                <div className="space-y-4">
                  {solutionPlans && solutionPlans.length > 0 ? (
                    solutionPlans.map((plan) => (
                      <div key={plan.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col font-sans">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <p className="font-bold text-on-surface flex items-center gap-2">
                              <span className="material-symbols-outlined text-[16px] text-primary">calendar_today</span>
                              Plan Date: {formatDate(plan.createdAt)}
                            </p>
                            <p className="text-sm text-on-surface-variant mt-1">
                              Priorities targeted: <span className="font-semibold text-on-surface">{plan.planData?.numAreasPrioritized || 0}</span>
                            </p>
                          </div>
                          <div>
                            <span className="px-3 py-1 bg-primary/10 text-primary border border-primary/20 rounded-full text-xs font-bold uppercase tracking-wider">
                              Plan Active
                            </span>
                          </div>
                        </div>
                        <div className="mt-4 pt-4 border-t border-surface-container-highest flex items-center gap-x-3 gap-y-2 flex-wrap">
                          <Link href={`/participants/${id}/responses/solution-plan/${plan.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                            <span className="material-symbols-outlined text-[14px]">visibility</span>
                            View Full Plan
                          </Link>
                          {canEditParticipant && (
                            <Link href={`/participants/${id}/solution-plan?planId=${plan.id}`} className="text-primary hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit">
                              <span className="material-symbols-outlined text-[14px]">edit</span>
                              Edit Plan
                            </Link>
                          )}
                          {canDeleteRecords && (
                            <button type="button" onClick={() => handleDeleteSolutionPlan(plan.id)} className="text-error hover:underline text-xs font-bold outline-none flex items-center gap-1 w-fit border-none bg-transparent cursor-pointer">
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              Delete Plan
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                      {canEditParticipant
                        ? 'No solution plans have been created for this participant yet. Click "Create Solution Plan" to get started.'
                        : "No solution plans have been created for this participant yet."}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "Income Tracking" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6 font-sans">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">payments</span>
                    Income Tracking
                  </h3>
                  <p className="text-sm text-on-surface-variant mt-1">
                    One income entry per month. The submission date is saved automatically.
                  </p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-3">
                  <label className="col-span-2 sm:col-span-1 flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
                    <span className="shrink-0">Year</span>
                    <select
                      value={incomeYearFilter}
                      onChange={(event) => setIncomeYearFilter(Number(event.target.value))}
                      className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-transparent px-2 py-1 text-sm font-semibold normal-case tracking-normal text-on-surface outline-none cursor-pointer sm:flex-none sm:px-3 sm:py-2 sm:pr-8 sm:rounded-full sm:bg-surface-container-lowest"
                    >
                      {incomeYearOptions.map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </label>
                  {canEditParticipant && (
                    <button
                      onClick={() => handleOpenIncomeForm()}
                      className="col-span-2 sm:col-span-1 justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      Add Income
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                <div className="col-span-2 md:col-span-1 min-w-0 rounded-xl border border-primary/15 bg-primary-container/10 p-4 sm:p-5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                    Annual Tracked Income
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-on-surface mt-2 break-words">
                    ₹{annualTrackedIncome.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] sm:text-xs text-on-surface-variant mt-1">
                    Total income recorded for {incomeYearFilter}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-surface-container-highest bg-surface-container-low/20 p-3.5 sm:p-5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Months Recorded
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-on-surface mt-2 break-words">
                    {recordedMonths}
                    <span className="text-xs sm:text-sm font-medium text-on-surface-variant"> / 12</span>
                  </p>
                  <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden mt-3">
                    <div
                      className="bg-primary h-full rounded-full transition-all"
                      style={{ width: `${Math.min(100, (recordedMonths / 12) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-surface-container-highest bg-surface-container-low/20 p-3.5 sm:p-5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Monthly Average
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-on-surface mt-2 break-words">
                    ₹{Math.round(monthlyAverageIncome).toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] sm:text-xs text-on-surface-variant mt-1">
                    Across months with an entry
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h4 className="text-sm font-bold text-on-surface uppercase tracking-wider">
                    Monthly Entries — {incomeYearFilter}
                  </h4>
                  <span className="text-xs text-on-surface-variant">
                    {incomeYearRecords.length} entr{incomeYearRecords.length === 1 ? "y" : "ies"}
                  </span>
                </div>

                <div className="space-y-4">
                  {incomeYearRecords.length > 0 ? (
                    incomeYearRecords.map(({ record, period }) => (
                      <div key={record.id} className="p-3.5 sm:p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 font-sans">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <p className="font-bold text-on-surface text-lg">₹{Number(record.amount).toLocaleString("en-IN")}</p>
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-primary-container/30 text-primary">
                              {formatIncomePeriod(period.month, period.year)}
                            </span>
                            {record.source && (
                              <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-tertiary-container text-on-tertiary-container">
                                {record.source}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                            <div>
                              <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Income Period</p>
                              <p className="text-on-surface font-medium">{formatIncomePeriod(period.month, period.year)}</p>
                            </div>
                            <div>
                              <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Submitted On</p>
                              <p className="text-on-surface font-medium">{formatDate(record.createdAt)}</p>
                            </div>
                          </div>
                          {record.notes && (
                            <p className="text-xs text-on-surface-variant mt-2 italic">&quot;{record.notes}&quot;</p>
                          )}
                        </div>
                        {canEditParticipant && (
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            <button
                              onClick={() => handleOpenIncomeForm(record)}
                              className="p-1.5 hover:bg-surface-container-high rounded-full transition-colors cursor-pointer border-none bg-transparent text-on-surface-variant"
                            >
                              <span className="material-symbols-outlined text-[18px]">edit</span>
                            </button>
                            {canDeleteRecords && (
                              <button
                                onClick={() => handleDeleteIncome(record.id)}
                                className="p-1.5 hover:bg-error-container/20 rounded-full transition-colors cursor-pointer border-none bg-transparent text-on-surface-variant hover:text-error"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                      No income recorded for {incomeYearFilter}. Select another year or add an entry.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "Migration History" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6 font-sans">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                    <span className="material-symbols-outlined text-primary font-bold">moving</span>
                    Migration History
                  </h3>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Track seasonal and permanent migration patterns for this household.
                  </p>
                </div>
                {canEditParticipant && (
                  <button
                    onClick={() => handleOpenMigrationForm()}
                    className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer shadow-glow whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    Add Migration
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {migrationRecords && migrationRecords.length > 0 ? (
                  migrationRecords.map((record) => (
                    <div key={record.id} className="p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-sans">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                            record.migrationType === "PERMANENT" ? "bg-error-container text-on-error-container" : "bg-tertiary-container text-on-tertiary-container"
                          }`}>
                            {record.migrationType === "PERMANENT" ? "Permanent" : "Seasonal"}
                          </span>
                        </div>
                        <p className="font-bold text-on-surface text-sm">{record.destination}</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 text-xs">
                          <div>
                            <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Migration Date</p>
                            <p className="text-on-surface font-medium">{formatDate(record.migrationDate, "N/A")}</p>
                          </div>
                          {record.expectedReturnDate && (
                            <div>
                              <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Expected Return</p>
                              <p className="text-on-surface font-medium">{formatDate(record.expectedReturnDate)}</p>
                            </div>
                          )}
                          {record.actualReturnDate && (
                            <div>
                              <p className="text-on-surface-variant font-semibold uppercase tracking-wider text-[9px]">Actual Return</p>
                              <p className="text-on-surface font-medium">{formatDate(record.actualReturnDate)}</p>
                            </div>
                          )}
                        </div>
                        {record.notes && (
                          <p className="text-xs text-on-surface-variant mt-2 italic">"{record.notes}"</p>
                        )}
                      </div>
                      {canEditParticipant && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleOpenMigrationForm(record)}
                            className="p-1.5 hover:bg-surface-container-high rounded-full transition-colors cursor-pointer border-none bg-transparent text-on-surface-variant"
                          >
                            <span className="material-symbols-outlined text-[18px]">edit</span>
                          </button>
                          {canDeleteRecords && (
                            <button
                              onClick={() => handleDeleteMigration(record.id)}
                              className="p-1.5 hover:bg-error-container/20 rounded-full transition-colors cursor-pointer border-none bg-transparent text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                    No migration records found for this participant.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "Family Directory" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                  <span className="material-symbols-outlined text-primary">group</span>
                  Family Members &amp; Household Registry
                </h3>
                {canEditParticipant && (
                  <button
                    onClick={() => { setShowEditModal(true); setEditTab("Family"); }}
                    className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    Add Family Member
                  </button>
                )}
              </div>
              
              <div className="space-y-4">
                {beneficiary.familyMembers && beneficiary.familyMembers.length > 0 ? (
                  beneficiary.familyMembers.map((m) => (
                    <div key={m.id} className="p-4 border border-surface-container-highest rounded-lg flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 font-sans bg-surface-container-low/20">
                      <div>
                        <h4 className="font-bold text-sm text-on-surface capitalize">{m.name}</h4>
                        <p className="text-xs text-on-surface-variant mt-1">
                          Relationship: <span className="font-semibold text-on-surface-variant">{m.relation}</span>
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-x-6 text-xs sm:text-right font-medium">
                        <div>
                          <p className="text-on-surface-variant font-bold uppercase tracking-wider text-[9px]">Age / DOB</p>
                          <p className="text-on-surface font-semibold mt-0.5">
                            {m.dob ? `${calculateAge(m.dob)} (${formatDate(m.dob)})` : "N/A"}
                          </p>
                        </div>
                        <div>
                          <p className="text-on-surface-variant font-bold uppercase tracking-wider text-[9px]">Contact Mobile</p>
                          <p className="text-on-surface font-semibold mt-0.5 font-mono">{m.contactInfo || "N/A"}</p>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant italic">No family member records logged.</p>
                )}
              </div>

              {/* Linked Students */}
              <div className="border-t border-surface-container-high pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                  <h4 className="font-bold text-on-surface text-sm uppercase tracking-wider flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[18px]">school</span>
                    Linked Students
                  </h4>
                  {canEditParticipant && (
                    <button
                      onClick={() => { setStudentSearch(""); setShowLinkStudentModal(true); handleStudentSearch(""); }}
                      className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[14px]">add_link</span>
                      Link Student
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {beneficiary.students && beneficiary.students.length > 0 ? (
                    beneficiary.students.map((student) => (
                      <div key={student.id} className="p-3 border border-surface-container-highest rounded-lg flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 font-sans bg-surface-container-low/20">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/education/students/${student.id}`}
                              className="font-bold text-sm text-primary hover:underline capitalize"
                            >
                              {student.name}
                            </Link>
                            {student.isMigrated && (
                              <span className="px-1.5 py-0.5 bg-surface-variant text-on-surface-variant rounded text-[8px] font-bold uppercase tracking-wider">
                                Migrated
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-xs text-on-surface-variant">
                            <span className="font-mono text-[9px]">ID: {student.studentId || student.id}</span>
                            <span>Grade: {student.grade || "N/A"}</span>
                          </div>
                        </div>
                        {canEditParticipant && (
                          <button
                            onClick={() => handleUnlinkStudent(student.id)}
                            className="px-2.5 py-1 bg-error-container/20 text-on-error-container hover:bg-error-container/40 transition-colors rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer border-none flex items-center gap-1 shrink-0"
                          >
                            <span className="material-symbols-outlined text-[14px]">link_off</span>
                            Unlink
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-on-surface-variant italic p-3 border border-dashed border-surface-container-highest rounded-lg bg-surface-container-low/10 text-center">
                      {canEditParticipant
                        ? 'No students linked to this household yet. Click "Link Student" to connect a student record.'
                        : "No students linked to this household yet."}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {canBrowseDirectory && activeTab === "ID Proofs & Bank Details" && (
            <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                  <span className="material-symbols-outlined text-primary">description</span>
                  Identity Cards &amp; Document Registry
                </h3>
                <p className="text-xs text-on-surface-variant mt-1 font-sans">Identity cards, registrations, certificates and the support requested for each document.</p>
              </div>

              <div className="space-y-6">
                {BENEFICIARY_DOCUMENT_SECTIONS.map((section) => {
                  const sectionDocuments = BENEFICIARY_DOCUMENTS.filter(
                    (document) =>
                      document.section === section.key && document.type !== "BANK_ACCOUNT"
                  );
                  if (sectionDocuments.length === 0) return null;

                  return (
                    <div key={section.key} className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-primary">
                        {section.label}
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                        {sectionDocuments.map((document) => {
                          if (document.isCustomList) {
                            const items = documentRegistry.OTHER?.items || [];
                            if (items.length === 0) return null;

                            return (
                              <Fragment key={document.type}>
                                {items.map((item) => {
                                  const isAvailable = Boolean(item.hasDocument);
                                  return (
                                    <div
                                      key={item.id}
                                      className="p-3 sm:p-4 border border-surface-container-highest rounded-lg font-sans bg-surface-container-low/10"
                                    >
                                      <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider break-words">
                                        {item.label || "Other document"}
                                      </p>
                                      <p className="font-bold text-sm text-on-surface mt-1 font-mono tracking-wide break-words">
                                        {isAvailable
                                          ? item.identifier || "No number recorded"
                                          : "Not provided"}
                                      </p>
                                      <div className="mt-3 flex flex-wrap gap-1.5">
                                        <span
                                          className={`inline-block px-2 py-0.5 text-[8px] font-bold rounded uppercase ${
                                            isAvailable
                                              ? "bg-primary-fixed text-on-primary-fixed"
                                              : "bg-error-container text-on-error-container"
                                          }`}
                                        >
                                          {isAvailable ? "Available" : "Missing"}
                                        </span>
                                        {item.supportType && (
                                          <span className="inline-block px-2 py-0.5 text-[8px] font-bold rounded uppercase bg-amber-100 text-amber-800">
                                            {item.supportType === DOCUMENT_SUPPORT_TYPES.CORRECTION
                                              ? "Needs help correcting"
                                              : "Needs support obtaining"}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </Fragment>
                            );
                          }

                          const entry =
                            documentRegistry[document.type] || createEmptyDocumentEntry();
                          const isRecorded = entry.answered;
                          const isAvailable = Boolean(entry.hasDocument);
                          const statusLabel = !isRecorded
                            ? "Not recorded"
                            : isAvailable
                              ? "Available"
                              : "Missing";
                          const statusClass = !isRecorded
                            ? "bg-surface-container-high text-on-surface-variant"
                            : isAvailable
                              ? "bg-primary-fixed text-on-primary-fixed"
                              : "bg-error-container text-on-error-container";
                          const policies = getDocumentPolicies(entry);

                          return (
                            <div
                              key={document.type}
                              className="p-3 sm:p-4 border border-surface-container-highest rounded-lg font-sans bg-surface-container-low/10"
                            >
                              <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider break-words">
                                {document.label}
                              </p>

                              {document.supportsPolicies ? (
                                policies.length > 0 ? (
                                  <div className="mt-1 space-y-0.5">
                                    {policies.map((policy, index) => (
                                      <p
                                        key={index}
                                        className="text-[11px] font-mono tracking-wide text-on-surface break-words"
                                      >
                                        <span className="font-sans font-bold uppercase text-[9px] text-on-surface-variant">
                                          {INSURANCE_CATEGORIES.find(
                                            (category) => category.value === policy.category
                                          )?.label || policy.category}
                                          :
                                        </span>{" "}
                                        {policy.policyNumber}
                                      </p>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="font-bold text-sm text-on-surface-variant mt-1">
                                    No policy numbers recorded
                                  </p>
                                )
                              ) : document.hasIdentifier === false ? (
                                <p className="font-bold text-sm text-on-surface-variant mt-1">
                                  {isAvailable ? "Details recorded" : "Document not available"}
                                </p>
                              ) : document.hasSecondaryIdentifier ? (
                                <div className="mt-1 space-y-0.5">
                                  <p className="text-[11px] text-on-surface break-words">
                                    <span className="font-bold uppercase text-[9px] text-on-surface-variant">
                                      {document.identifierLabel}:
                                    </span>{" "}
                                    <span className="font-mono">{entry.identifier || "Not provided"}</span>
                                  </p>
                                  <p className="text-[11px] text-on-surface break-words">
                                    <span className="font-bold uppercase text-[9px] text-on-surface-variant">
                                      {document.identifier2Label}:
                                    </span>{" "}
                                    <span className="font-mono">{entry.identifier2 || "Not provided"}</span>
                                  </p>
                                </div>
                              ) : (
                                <p className="font-bold text-sm text-on-surface mt-1 font-mono tracking-wide uppercase break-words">
                                  {entry.identifier || "Not provided"}
                                </p>
                              )}

                              <div className="mt-3 flex flex-wrap gap-1.5">
                                <span
                                  className={`inline-block px-2 py-0.5 text-[8px] font-bold rounded uppercase ${statusClass}`}
                                >
                                  {statusLabel}
                                </span>
                                {entry.supportType && (
                                  <span className="inline-block px-2 py-0.5 text-[8px] font-bold rounded uppercase bg-amber-100 text-amber-800">
                                    {entry.supportType === DOCUMENT_SUPPORT_TYPES.CORRECTION
                                      ? "Needs help correcting"
                                      : "Needs support obtaining"}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-surface-container-high pt-6">
                <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline mb-4">
                  <span className="material-symbols-outlined text-primary">account_balance</span>
                  Bank Account Information
                </h3>
                {documentRegistry.BANK_ACCOUNT?.supportType && (
                  <p className="mb-3 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                    {documentRegistry.BANK_ACCOUNT.supportType === DOCUMENT_SUPPORT_TYPES.CORRECTION
                      ? "Needs help correcting bank account details"
                      : "Needs help opening a bank account"}
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 font-sans text-xs">
                  <div className="min-w-0 p-3 sm:p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10">
                    <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Bank Name</p>
                    <p className="font-bold text-sm text-on-surface mt-1 break-words">{beneficiary.bankName || "Not Seeded"}</p>
                  </div>
                  <div className="min-w-0 p-3 sm:p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10">
                    <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">IFSC Code</p>
                    <p className="font-bold text-sm text-on-surface mt-1 font-mono uppercase break-all">{beneficiary.bankIfsc || "Not Seeded"}</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1 min-w-0 p-3 sm:p-4 border border-surface-container-highest rounded-lg bg-surface-container-low/10">
                    <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Account Number</p>
                    <p className="font-bold text-sm text-on-surface mt-1 font-mono break-all">{beneficiary.bankAccountNo || "Not Seeded"}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "Impact Summary" && (
            <div className="space-y-6">
              <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 font-sans">
                <h3 className="text-lg font-bold text-on-surface flex items-center gap-2 font-headline">
                  <span className="material-symbols-outlined text-primary font-bold">insights</span>
                  Household Socio-Economic Impact Summary
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed mt-2">
                  Calculated from this participant&apos;s active Farm and Non-Farm program assignments, recorded program values, and capacity surveys.
                </p>

                <div className="mt-4 bg-secondary-container/10 border border-secondary/20 rounded-xl p-4 text-xs text-on-surface-variant flex gap-3 items-start leading-relaxed">
                  <span className="material-symbols-outlined text-secondary shrink-0">info</span>
                  <div>
                    <p className="font-bold text-secondary mb-1">How these metrics are calculated</p>
                    <p>Farm metrics use land, yield, and revenue values. Non-Farm metrics use investment, returns, and ROI values. Resilience comes from the latest Adaptive, Absorptive, and Transformative surveys.</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mt-4 text-[10px] font-bold uppercase tracking-wider">
                  <span className="px-2.5 py-1 rounded-full bg-primary-container/10 text-primary">
                    {impact.programs.length} {impact.usingLegacy ? "legacy record" : "active program"}
                    {impact.programs.length === 1 ? "" : "s"}
                  </span>
                  {impact.farmPrograms.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-primary-fixed/40 text-on-primary-fixed">
                      {impact.farmPrograms.length} Farm
                    </span>
                  )}
                  {impact.nonFarmPrograms.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-secondary-container/20 text-secondary">
                      {impact.nonFarmPrograms.length} Non-Farm
                    </span>
                  )}
                  {impact.integratedPrograms.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700">
                      {impact.integratedPrograms.length} Integrated
                    </span>
                  )}
                  {impact.totalEvents > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface-variant">
                      {impact.totalEvents} event{impact.totalEvents === 1 ? "" : "s"}
                    </span>
                  )}
                  {impact.lastEventDate && (
                    <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface-variant">
                      Last activity {formatDate(impact.lastEventDate)}
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 lg:p-8 shadow-ambient border border-outline-variant/10 font-sans">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary">monitor_heart</span>
                      Resilience Index
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-1">Composite of the latest capacity surveys.</p>
                  </div>
                  <div className="text-right">
                    {score !== null ? (
                      <>
                        <span className="text-3xl font-bold text-primary tracking-tight">{score}</span>
                        <span className="text-xs text-on-surface-variant font-medium"> / 100</span>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-on-surface-variant">Not calculated</span>
                    )}
                  </div>
                </div>

                <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden mt-4">
                  {score !== null && (
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                    />
                  )}
                </div>

                <p className="text-xs text-on-surface-variant mt-3 leading-relaxed">
                  {score !== null
                    ? "Based on the latest Adaptive, Absorptive, and Transformative surveys."
                    : `Complete all three capacity surveys to calculate this score. ${recordedCapacityCount} of 3 recorded${missingCapacityTypes.length > 0 ? ` — missing ${missingCapacityTypes.join(", ")}` : ""}.`}
                </p>
              </div>

              {impact.usingLegacy && (
                <div className="bg-surface-container-high/40 border border-outline-variant/20 rounded-xl p-4 text-xs text-on-surface-variant font-sans leading-relaxed">
                  Showing legacy Goat Rearing/Sugarcane records. New assignments are tracked under Farm and Non-Farm programs.
                </div>
              )}

              {impact.farmPrograms.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-on-surface flex items-center gap-2 font-headline">
                        <span className="material-symbols-outlined text-primary">agriculture</span>
                        Farm Programs
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {impact.farmPrograms.length} program{impact.farmPrograms.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    {farmImpactSummary && (
                      <p className="text-xs font-semibold text-on-surface-variant">{farmImpactSummary}</p>
                    )}
                  </div>
                  <div className="space-y-4">
                    {impact.farmPrograms.map((program) => (
                      <ImpactProgramCard key={program.id} program={program} />
                    ))}
                  </div>
                </section>
              )}

              {impact.nonFarmPrograms.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-on-surface flex items-center gap-2 font-headline">
                        <span className="material-symbols-outlined text-secondary">pets</span>
                        Non-Farm Programs
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {impact.nonFarmPrograms.length} program{impact.nonFarmPrograms.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    {nonFarmImpactSummary && (
                      <p className="text-xs font-semibold text-on-surface-variant">{nonFarmImpactSummary}</p>
                    )}
                  </div>
                  <div className="space-y-4">
                    {impact.nonFarmPrograms.map((program) => (
                      <ImpactProgramCard key={program.id} program={program} />
                    ))}
                  </div>
                </section>
              )}

              {impact.integratedPrograms.length > 0 && (
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-on-surface flex items-center gap-2 font-headline">
                        <span className="material-symbols-outlined text-indigo-600">account_tree</span>
                        Integrated Programs
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {impact.integratedPrograms.length} program{impact.integratedPrograms.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    {impact.integratedPrograms.map((program) => (
                      <ImpactProgramCard key={program.id} program={program} />
                    ))}
                  </div>
                </section>
              )}

              {impact.programs.length === 0 && (
                <div className="bg-surface-container-lowest rounded-xl p-8 shadow-ambient border border-dashed border-outline-variant/30 text-center font-sans">
                  <span className="material-symbols-outlined text-3xl text-on-surface-variant">insights</span>
                  <p className="font-bold text-on-surface mt-2">No livelihood programs assigned yet</p>
                  <p className="text-xs text-on-surface-variant mt-1 max-w-md mx-auto">
                    Enroll this participant from a Farm, Non-Farm, or Integrated program page to start tracking real impact metrics.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {/* master edit profile modal */}
      {showEditModal && (
        <Modal
          title="Edit Master Participant Profile"
          subtitle="Update demographic info, bank accounts, identities, and nested items."
          onClose={() => setShowEditModal(false)}
          size="lg"
          footer={
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3 text-[11px] sm:text-xs font-sans">
              <ModalActionButton
                type="button"
                onClick={() => setShowEditModal(false)}
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer font-bold uppercase tracking-wider bg-transparent"
              >
                Close
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="edit-participant-form"
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full bg-primary text-white hover:bg-primary/95 transition-colors cursor-pointer border-none font-bold uppercase tracking-wider shadow-glow"
              >
                Save Profile Updates
              </ModalActionButton>
            </div>
          }
        >
          {/* Edit Sub-tabs */}
          <div className="flex border-b border-surface-container-high mb-4 overflow-x-auto no-scrollbar tabs-mobile-wrap font-sans text-xs">
            {[
              { key: "Personal", label: "Personal & Income" },
              { key: "IDBank", label: "IDs & Bank Details" },
              { key: "Family", label: "Family Registry" },
              { key: "Livestock", label: "Livestock Inventory" },
              { key: "Programs", label: "Programs" }
            ].map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setEditTab(tab.key)}
                className={`px-4 py-2 border-none bg-transparent cursor-pointer font-bold uppercase tracking-wider whitespace-nowrap ${
                  editTab === tab.key ? "text-primary border-b-2 border-primary" : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Modal Form */}
          <form id="edit-participant-form" onSubmit={handleUpdateProfile} className="space-y-4">
              
              {editTab === "Personal" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Full Name</label>
                    <input type="text" required maxLength={60} value={name} onChange={e => setName(toPersonNameInput(e.target.value))} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">DOB</label>
                    <DateInput max={new Date().toISOString().slice(0, 10)} value={dob} onChange={e => setDob(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Gender</label>
                    <select value={gender} onChange={e => setGender(e.target.value)} className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface">
                      <option value="">— Select —</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Don't want to respond">Don&apos;t want to respond</option>
                      <option value="Others">Others</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Mobile Number</label>
                    <input type="tel" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." value={mobNumber} onChange={e => setMobNumber(toMobileInput(e.target.value))} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Emergency Contact Number</label>
                    <input type="tel" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." value={emergencyContact} onChange={e => setEmergencyContact(toMobileInput(e.target.value))} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Caste</label>
                    <input type="text" placeholder="e.g. General, OBC, SC, ST" value={caste} onChange={e => setCaste(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Religion</label>
                    <input type="text" placeholder="e.g. Hinduism, Islam" value={religion} onChange={e => setReligion(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Primary Income Category</label>
                    <select value={primaryIncomeType} onChange={e => setPrimaryIncomeType(e.target.value)} className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface">
                      <option value="">— Select —</option>
                      {PRIMARY_INCOME_CATEGORIES.map((category) => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                    </select>
                  </div>
                  {primaryIncomeType === "Other" && (
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Specify Income Category</label>
                      <input type="text" placeholder="e.g. Fishing, Pension" value={primaryIncomeOther} onChange={e => setPrimaryIncomeOther(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Monthly Income (₹)</label>
                    <input type="number" min="0" step="0.01" value={monthlyIncome} onChange={e => setMonthlyIncome(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Annual Income (₹) — Auto-calculated</label>
                    <input type="number" readOnly tabIndex={-1} value={editAnnualIncome} placeholder="Calculated from monthly income" className="px-3 py-2 border rounded bg-surface-container/50 border-outline-variant text-on-surface cursor-not-allowed" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Household Size</label>
                    <input type="number" min="1" max="20" step="1" value={householdSize} onChange={e => setHouseholdSize(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Socio-Economic Tier</label>
                    <select value={tier} onChange={e => setTier(e.target.value)} className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface">
                      <option value="Tier 1">Tier 1 (Lowest Income)</option>
                      <option value="Tier 2">Tier 2 (Marginal Income)</option>
                      <option value="Tier 3">Tier 3 (Developing)</option>
                    </select>
                  </div>
                  <div className="col-span-1 md:col-span-3">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Address / Location</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-1">
                      <SearchableSelect
                        value={stateName}
                        onChange={(value) => {
                          setStateName(value);
                          setDistrict("");
                        }}
                        options={editStateOptions}
                        placeholder="— Select State —"
                        searchPlaceholder="Search states..."
                        className="w-full"
                        buttonClassName="text-xs px-3 py-2"
                      />
                      <SearchableSelect
                        value={district}
                        onChange={(value) => setDistrict(value)}
                        options={editDistrictOptions}
                        placeholder={stateName ? "— Select District —" : "Select state first"}
                        searchPlaceholder="Search districts..."
                        disabled={!stateName}
                        className="w-full"
                        buttonClassName="text-xs px-3 py-2"
                      />
                      <input type="text" placeholder="Block" value={block} onChange={e => setBlock(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                      <input type="text" placeholder="Ward / GP" value={ward} onChange={e => setWard(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                      <div className="flex flex-col gap-1">
                        <SearchableSelect
                          value={village}
                          onChange={(value) => setVillage(value)}
                          options={editVillageOptions}
                          placeholder={
                            villagesLoading
                              ? "Loading villages..."
                              : villageOptions.length === 0
                                ? "No assessed villages available"
                                : "— Select Village —"
                          }
                          searchPlaceholder="Search villages..."
                          emptyText="No assessed village found"
                          disabled={villagesLoading || editVillageOptions.length === 0}
                          className="w-full"
                          buttonClassName="text-xs px-3 py-2"
                          ariaLabel="Village"
                        />
                        {villagesLoadError ? (
                          <span className="text-[10px] text-error">{villagesLoadError}</span>
                        ) : villageOptions.length === 0 && !villagesLoading ? (
                          <span className="text-[10px] text-on-surface-variant">
                            Villages come from Village Assessments.{" "}
                            <a
                              href="/participants/village-assessments"
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-primary hover:underline"
                            >
                              Add an assessment
                            </a>
                            .
                          </span>
                        ) : null}
                      </div>
                      <input type="text" placeholder="Nearby Landmark" value={landmark} onChange={e => setLandmark(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                      <div className="flex flex-col gap-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          pattern="[0-9]{6}"
                          title="Pincode must be exactly 6 digits."
                          placeholder="Pincode (6 digits)"
                          value={pincode}
                          onChange={e => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                        />
                        <span className="text-[11px] text-on-surface-variant">6-digit PIN code</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {editTab === "IDBank" && (
                <div className="space-y-4 text-xs">
                  <h4 className="font-bold text-sm text-primary uppercase tracking-wide">Identity Cards &amp; Documents</h4>
                  <p className="text-[10px] text-on-surface-variant">
                    Select Yes only for documents the participant has. Add the document number and
                    tick the support box when correction help is needed. When the document is not
                    available, tick the support box if help is needed to obtain it.
                  </p>

                  <BeneficiaryDocumentsFields
                    documents={documents}
                    onUpdate={updateDocument}
                  />

                  <h4 className="font-bold text-sm text-primary uppercase tracking-wide border-t border-surface-container-high pt-4">Bank Details</h4>
                  <p className="text-[10px] text-on-surface-variant">Optional. Leave blank if the participant does not have a bank account.</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Bank Name</label>
                      <input type="text" placeholder="e.g. State Bank of India" value={bankName} onChange={e => setBankName(e.target.value)} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Account Number</label>
                      <input type="text" inputMode="numeric" maxLength={18} pattern="[0-9]{9,18}" title="Bank account number must be 9 to 18 digits." value={bankAccountNo} onChange={e => setBankAccountNo(toBankAccountInput(e.target.value))} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold uppercase tracking-wider text-on-surface-variant">IFSC Code</label>
                      <input type="text" maxLength={11} pattern="[A-Z]{4}0[A-Z0-9]{6}" title="IFSC must be in the format SBIN0007421." placeholder="SBIN000XXXX" value={bankIfsc} onChange={e => setBankIfsc(toIfscInput(e.target.value))} className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface" />
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-surface-container-low/40 px-3 py-2 text-[11px] font-medium text-on-surface">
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
              )}

              {editTab === "Family" && (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="font-bold text-sm text-primary uppercase tracking-wide">Family Members List</h4>
                    <button
                      type="button"
                      onClick={addFamilyMemberRow}
                      className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                    >
                      + Add Member
                    </button>
                  </div>

                  <div className="space-y-3">
                    {familyMembers.map((m, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-3 md:flex md:flex-nowrap md:items-end p-3 border border-surface-container-high bg-surface-container-low/20 rounded-lg">
                        <div className="col-span-2 md:flex-1 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Full Name</label>
                          <input type="text" required maxLength={60} value={m.name} onChange={e => updateFamilyMemberRow(idx, "name", toPersonNameInput(e.target.value))} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:w-32 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Relation</label>
                          <input type="text" required value={m.relation} onChange={e => updateFamilyMemberRow(idx, "relation", e.target.value)} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:w-40 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">DOB</label>
                          <DateInput max={new Date().toISOString().slice(0, 10)} value={m.dob} onChange={e => updateFamilyMemberRow(idx, "dob", e.target.value)} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:w-44 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Contact Mobile</label>
                          <input type="tel" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." value={m.contactInfo} onChange={e => updateFamilyMemberRow(idx, "contactInfo", toMobileInput(e.target.value))} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFamilyMemberRow(idx)}
                          className="col-span-2 md:col-span-1 px-2 py-1.5 bg-error-container text-on-error-container hover:bg-error-container/80 transition-colors rounded cursor-pointer border-none flex items-center justify-center self-stretch shrink-0"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    ))}
                    {familyMembers.length === 0 && (
                      <p className="text-center text-on-surface-variant italic py-4">No family members registered. Click "+ Add Member" above.</p>
                    )}
                  </div>
                </div>
              )}

              {editTab === "Livestock" && (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="font-bold text-sm text-primary uppercase tracking-wide">Livestock Assets Directory</h4>
                    <button
                      type="button"
                      onClick={addLivestockRow}
                      className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
                    >
                      + Add Animal Asset
                    </button>
                  </div>

                  <div className="space-y-3">
                    {livestock.map((l, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-3 md:flex md:flex-nowrap md:items-end p-3 border border-surface-container-high bg-surface-container-low/20 rounded-lg">
                        <div className="col-span-2 md:w-48 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Animal ID (Auto-generated)</label>
                          <div className="px-2 py-1.5 border rounded bg-surface-container/50 border-outline-variant text-on-surface text-xs font-mono flex items-center min-h-[34px] break-all">
                            {l.tagNumber || "Generated on save"}
                          </div>
                        </div>
                        <div className="md:w-32 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Animal Type</label>
                          <input type="text" required value={l.animalType} onChange={e => updateLivestockRow(idx, "animalType", e.target.value)} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:flex-1 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Breed Name</label>
                          <input type="text" value={l.breed} onChange={e => updateLivestockRow(idx, "breed", e.target.value)} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:w-24 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Age (Months)</label>
                          <input type="number" value={l.ageMonths} onChange={e => updateLivestockRow(idx, "ageMonths", e.target.value)} className="w-full px-2 py-1.5 border rounded bg-transparent border-outline-variant text-on-surface text-xs" />
                        </div>
                        <div className="md:w-36 min-w-0 flex flex-col gap-1">
                          <label className="font-semibold text-on-surface-variant text-[11px] uppercase tracking-wider">Health Status</label>
                          <select value={l.healthStatus} onChange={e => updateLivestockRow(idx, "healthStatus", e.target.value)} className="w-full px-2 py-1.5 pr-8 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface text-xs">
                            <option value="Healthy">Healthy</option>
                            <option value="Needs Check">Needs Check</option>
                            <option value="Sick">Sick</option>
                            <option value="Vaccinated">Vaccinated</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLivestockRow(idx)}
                          className="col-span-2 md:col-span-1 px-2 py-1.5 bg-error-container text-on-error-container hover:bg-error-container/80 transition-colors rounded cursor-pointer border-none flex items-center justify-center self-stretch shrink-0"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    ))}
                    {livestock.length === 0 && (
                      <p className="text-center text-on-surface-variant italic py-4">No livestock registered. Click "+ Add Animal Asset" above.</p>
                    )}
                  </div>
                </div>
              )}

              {editTab === "Programs" && (
                <div className="space-y-5 text-xs">
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Filter Programs</label>
                    <input
                      type="search"
                      value={programSearch}
                      onChange={(e) => setProgramSearch(e.target.value)}
                      placeholder="Search programs by name..."
                      className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                    />
                  </div>
                  {["FARM", "NON_FARM", "MIXED"].map((category) => {
                    const label =
                      category === "FARM"
                        ? "Farm Programs"
                        : category === "NON_FARM"
                          ? "Non-Farm Programs"
                          : "Integrated Programs";
                    const query = programSearch.trim().toLowerCase();
                    const programs = livelihoodPrograms.filter(
                      (p) =>
                        p.category === category &&
                        (!query || (p.name || "").toLowerCase().includes(query))
                    );
                    if (programs.length === 0) return null;
                    return (
                      <div key={category} className="p-4 border border-outline-variant/10 bg-surface-container-low/20 rounded-xl space-y-3">
                        <h4 className="font-bold text-sm text-on-surface uppercase tracking-wide">{label}</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {programs.map((p) => {
                            const checked = selectedProgramIds.includes(p.id);
                            return (
                              <label key={p.id} className="flex items-start gap-2 cursor-pointer text-sm font-medium min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedProgramIds((prev) => [...prev, p.id]);
                                    } else {
                                      setSelectedProgramIds((prev) => prev.filter((pid) => pid !== p.id));
                                    }
                                  }}
                                  className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary w-4 h-4 shrink-0"
                                />
                                <span className="min-w-0 break-words" title={p.name}>{p.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {livelihoodPrograms.length === 0 && (
                    <p className="text-center text-on-surface-variant italic">No livelihood programs available.</p>
                  )}
                  {livelihoodPrograms.length > 0 && programSearch.trim() && (
                    <p className="text-[11px] text-on-surface-variant italic">
                      Showing programs matching &ldquo;{programSearch.trim()}&rdquo;.
                    </p>
                  )}

                  <p className="text-sm text-on-surface-variant italic p-4 bg-surface-container-low/20 rounded-xl border border-outline-variant/10">
                    Program assignments are applied when you click &quot;Save Profile Updates&quot;.
                  </p>
                </div>
              )}

          </form>
        </Modal>
      )}

      {/* Edit KYR Survey Modal */}
      {editingSurvey && (
        <Modal
          title="Edit Submitted KYR Form"
          subtitle={`Update the responses submitted on ${formatDate(editingSurvey.surveyDate)}.`}
          onClose={() => setEditingSurvey(null)}
          size="lg"
        >
          <ResilienceSurveyForm
            key={editingSurvey.id}
            mode="embedded"
            prefill={{ ...(editingSurvey.responses || {}), ...kyrProfileFields.prefill }}
            lockQuestionIds={kyrProfileFields.locks}
            submitLabel="Update Survey"
            title="Edit KYR Form"
            onBack={() => setEditingSurvey(null)}
            onSubmit={handleUpdateSurvey}
          />
        </Modal>
      )}

      {/* Income Form Modal */}
      {showIncomeModal && (
        <Modal
          title={editIncomeId ? "Edit Income Record" : "Add Income Record"}
          subtitle="One income entry per month."
          onClose={handleCloseIncomeForm}
          size="sm"
          footer={
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3 text-[11px] sm:text-xs font-sans">
              <ModalActionButton
                type="button"
                onClick={handleCloseIncomeForm}
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer font-bold uppercase tracking-wider bg-transparent"
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="income-form"
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full bg-primary text-white hover:bg-primary/95 transition-colors cursor-pointer border-none font-bold uppercase tracking-wider shadow-glow"
              >
                {editIncomeId ? "Update Record" : duplicateIncomeRecord ? "Update Existing Entry" : "Save Record"}
              </ModalActionButton>
            </div>
          }
        >
            <form id="income-form" onSubmit={handleIncomeSave} className="space-y-4 text-xs">
              <div className="rounded-lg border border-primary/15 bg-primary-container/10 p-3 flex items-start gap-2">
                <span className="material-symbols-outlined text-primary text-[18px]">schedule</span>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  Submitted on{" "}
                  <span className="font-bold text-on-surface">
                    {formatDate(editingIncomeRecord?.createdAt || new Date())}
                  </span>
                  . This date is saved automatically.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Month</label>
                  <select
                    required
                    value={incomeForm.month}
                    onChange={e => setIncomeForm({ ...incomeForm, month: e.target.value })}
                    className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface"
                  >
                    <option value="">Select month</option>
                    {MONTH_OPTIONS.map((month) => (
                      <option key={month.value} value={month.value}>{month.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Year</label>
                  <select
                    required
                    value={incomeForm.year}
                    onChange={e => setIncomeForm({ ...incomeForm, year: e.target.value })}
                    className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface"
                  >
                    <option value="">Select year</option>
                    {incomeFormYearOptions.map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                </div>
              </div>

              {duplicateIncomeRecord && (
                <div className={`p-3 rounded-lg border text-[11px] leading-relaxed ${
                  editIncomeId
                    ? "border-error/20 bg-error-container/10 text-on-error-container"
                    : "border-primary/20 bg-primary-container/10 text-on-surface-variant"
                }`}>
                  {editIncomeId
                    ? `An entry already exists for ${formatIncomePeriod(Number(incomeForm.month), Number(incomeForm.year))}. Please edit that entry instead of moving this one into the same month.`
                    : `An entry already exists for ${formatIncomePeriod(Number(incomeForm.month), Number(incomeForm.year))}. Saving will update that existing entry.`}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Amount (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={incomeForm.amount}
                  onChange={e => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                  placeholder="e.g. 5000"
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Income Source</label>
                <select
                  value={incomeForm.source}
                  onChange={e => setIncomeForm({ ...incomeForm, source: e.target.value })}
                  className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface"
                >
                  <option value="">Select source</option>
                  {PRIMARY_INCOME_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>

              {incomeForm.source === "Other" && (
                <div className="flex flex-col gap-1">
                  <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Specify Other Source</label>
                  <input
                    type="text"
                    required
                    value={incomeOtherSource}
                    onChange={e => setIncomeOtherSource(e.target.value)}
                    placeholder="e.g. Pension, Rental, Fishing..."
                    className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Notes</label>
                <textarea
                  rows="3"
                  value={incomeForm.notes}
                  onChange={e => setIncomeForm({ ...incomeForm, notes: e.target.value })}
                  placeholder="Additional notes about this income entry..."
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface resize-none"
                />
              </div>
            </form>
        </Modal>
      )}

      {/* Migration Form Modal */}
      {showMigrationModal && (
        <Modal
          title={editMigrationId ? "Edit Migration Record" : "Add Migration Record"}
          subtitle="Track seasonal and permanent migration for this household."
          onClose={handleCloseMigrationForm}
          size="sm"
          footer={
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3 text-[11px] sm:text-xs font-sans">
              <ModalActionButton
                type="button"
                onClick={handleCloseMigrationForm}
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer font-bold uppercase tracking-wider bg-transparent"
              >
                Cancel
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="migration-form"
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full bg-primary text-white hover:bg-primary/95 transition-colors cursor-pointer border-none font-bold uppercase tracking-wider shadow-glow"
              >
                {editMigrationId ? "Update Record" : "Save Record"}
              </ModalActionButton>
            </div>
          }
        >
            <form id="migration-form" onSubmit={handleMigrationSave} className="space-y-4 text-xs">
              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Migration Type</label>
                <select
                  value={migrationForm.migrationType}
                  onChange={e => setMigrationForm({ ...migrationForm, migrationType: e.target.value })}
                  className="px-3 py-2 pr-9 border rounded bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface"
                >
                  <option value="SEASONAL">Seasonal</option>
                  <option value="PERMANENT">Permanent</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Destination</label>
                <input
                  type="text"
                  required
                  value={migrationForm.destination}
                  onChange={e => setMigrationForm({ ...migrationForm, destination: e.target.value })}
                  placeholder="e.g. Mumbai, Maharashtra"
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Migration Date</label>
                <DateInput
                  required
                  value={migrationForm.migrationDate}
                  onChange={e => setMigrationForm({ ...migrationForm, migrationDate: e.target.value })}
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                />
              </div>

              {migrationForm.migrationType === "SEASONAL" && (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Expected Return Date</label>
                    <DateInput
                      value={migrationForm.expectedReturnDate}
                      onChange={e => setMigrationForm({ ...migrationForm, expectedReturnDate: e.target.value })}
                      className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Actual Return Date</label>
                    <DateInput
                      value={migrationForm.actualReturnDate}
                      onChange={e => setMigrationForm({ ...migrationForm, actualReturnDate: e.target.value })}
                      className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface"
                    />
                  </div>
                </>
              )}

              <div className="flex flex-col gap-1">
                <label className="font-semibold uppercase tracking-wider text-on-surface-variant">Notes</label>
                <textarea
                  rows="3"
                  value={migrationForm.notes}
                  onChange={e => setMigrationForm({ ...migrationForm, notes: e.target.value })}
                  placeholder="Additional details about this migration..."
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface resize-none"
                />
              </div>
            </form>
        </Modal>
      )}

      {/* Link Student Modal */}
      {showLinkStudentModal && (
        <Modal
          title="Link Student to Household"
          subtitle="Search for a student and link them to this participant."
          onClose={() => setShowLinkStudentModal(false)}
          size="sm"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3 text-xs font-sans">
              <ModalActionButton
                type="button"
                onClick={() => setShowLinkStudentModal(false)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer font-bold uppercase tracking-wider bg-transparent"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
            <div className="space-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Search Students</label>
                <input
                  type="text"
                  value={studentSearch}
                  onChange={e => handleStudentSearch(e.target.value)}
                  placeholder="Search by name, student ID..."
                  className="px-3 py-2 border rounded bg-transparent border-outline-variant text-on-surface text-sm"
                />
              </div>

              <div className="space-y-2 text-xs">
                {studentSearchLoading ? (
                  <p className="text-center text-on-surface-variant italic py-4">Searching...</p>
                ) : allStudents.length > 0 ? (
                  allStudents.map((student) => {
                    const isAlreadyLinked = beneficiary.students?.some(s => s.id === student.id);
                    return (
                      <div key={student.id} className="p-3 border border-surface-container-highest rounded-lg flex items-center justify-between gap-3 bg-surface-container-low/20">
                        <div>
                          <p className="font-bold text-on-surface text-sm capitalize">{student.name}</p>
                          <p className="text-on-surface-variant text-[10px] mt-0.5">
                            ID: {student.studentId || student.id} {student.grade ? `| Grade: ${student.grade}` : ""}
                          </p>
                        </div>
                        <button
                          onClick={() => isAlreadyLinked ? handleUnlinkStudent(student.id) : handleLinkStudent(student.id)}
                          className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer border-none transition-colors ${
                            isAlreadyLinked
                              ? "bg-error-container/20 text-on-error-container hover:bg-error-container/40"
                              : "bg-primary/10 text-primary hover:bg-primary/20"
                          }`}
                        >
                          {isAlreadyLinked ? "Unlink" : "Link"}
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-center text-on-surface-variant italic py-4">No students found.</p>
                )}
              </div>

              {/* Already Linked Students in this modal for reference */}
              {beneficiary.students && beneficiary.students.length > 0 && (
                <div className="border-t border-surface-container-high pt-4 mt-4">
                  <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider mb-3">Currently Linked Students</h4>
                  <div className="space-y-2">
                    {beneficiary.students.map((student) => (
                      <div key={student.id} className="p-2 border border-surface-container-highest rounded-lg flex items-center justify-between gap-3 bg-surface-container-low/20">
                        <div>
                          <p className="font-semibold text-on-surface text-xs capitalize">{student.name}</p>
                          <p className="text-on-surface-variant text-[9px]">ID: {student.studentId || student.id}</p>
                        </div>
                        <button
                          onClick={() => handleUnlinkStudent(student.id)}
                          className="px-2.5 py-1 bg-error-container/20 text-on-error-container hover:bg-error-container/40 rounded text-[9px] font-bold uppercase tracking-wider cursor-pointer border-none"
                        >
                          Unlink
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
        </Modal>
      )}

      <PhotoSourceModal
        open={showPhotoSource}
        onClose={() => setShowPhotoSource(false)}
        onUpload={() => photoInputRef.current?.click()}
        onCapture={() => setShowCamera(true)}
        busy={uploadingPhoto}
        title={beneficiary.photoUrl ? "Replace profile photo" : "Add profile photo"}
      />

      <SelfieCaptureModal
        open={showCamera}
        title="Profile photo"
        description="Take a photo of the participant, or close this to upload one from the device."
        facingMode="environment"
        mirror={false}
        captureLabel="Capture Photo"
        useLabel="Use Photo"
        busyLabel="Uploading..."
        showSkip={false}
        busy={uploadingPhoto}
        onClose={() => setShowCamera(false)}
        onUse={handleCameraPhoto}
      />

      {/* Photo Lightbox */}
      <PhotoLightbox src={lightboxPhoto} alt="Participant photo" onClose={() => setLightboxPhoto(null)} />

      <ConfirmActionModal
        isOpen={showConfirmMigrate}
        onClose={() => setShowConfirmMigrate(false)}
        onConfirm={handleToggleMigrated}
        title={beneficiary?.isMigrated ? "Unmark as Migrated" : "Mark as Migrated"}
        message={beneficiary?.isMigrated ? "Are you sure you want to unmark this participant as migrated?" : "Are you sure you want to mark this participant as migrated?"}
        confirmText={beneficiary?.isMigrated ? "Unmark" : "Mark as Migrated"}
        variant="primary"
      />

      <ConfirmActionModal
        isOpen={showConfirmDelete}
        onClose={() => setShowConfirmDelete(false)}
        onConfirm={handleDeleteBeneficiary}
        title="Delete Participant"
        message="Are you sure you want to permanently delete this participant? All associated records (income, family, livestock, surveys) will be removed. This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />
    </div>
  );
}
