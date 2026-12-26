"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useCallback, useId } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import ConfirmActionModal from "@/components/ConfirmActionModal";
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import AssessmentTemplatesModal from "@/components/AssessmentTemplatesModal";
import PhotoLightbox from "@/components/PhotoLightbox";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import Pagination from "@/components/ui/Pagination";
import Avatar from "@/components/ui/Avatar";
import AddBeneficiaryModal from "@/components/AddBeneficiaryModal";
import { sortSubjectOptions, deriveSession, currentSession } from "@/data/assessmentOptions";
import { buildLevelSnapshot, summarizeFormLevels, displayLevel } from "@/lib/assessmentLevels";
import { deriveAcademicStatus, getAcademicStatusClass } from "@/lib/academicStatus";
import { formatDate } from "@/lib/date";
import { toMobileInput, toPersonNameInput, toAadhaarInput } from "@/lib/validation";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";

// ─── Small helpers ─────────────────────────────────────────────────────────────
const GRADE_OPTIONS = Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`);

function InputField({ label, name, value, onChange, type = "text", required = false, options, error, hint, transform, ...rest }) {
  const inputClasses = `w-full px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${error ? "border-error" : "border-outline-variant"}`;
  const handleChange = (event) => {
    if (!transform) return onChange(event);
    onChange({ target: { name, value: transform(event.target.value) } });
  };
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">{label}{required && <span className="text-error ml-0.5">*</span>}</label>
      {options ? (
        <select
          name={name}
          value={value}
          onChange={handleChange}
          required={required}
          aria-invalid={Boolean(error)}
          className={inputClasses}
          {...rest}
        >
          {options.map((o, index) => {
            const optValue = typeof o === "string" ? o : o.value;
            const optLabel = typeof o === "string" ? o : o.label;
            return <option key={`${optValue}-${index}`} value={optValue}>{optLabel}</option>;
          })}
        </select>
      ) : type === "date" ? (
        <DateInput
          name={name}
          value={value}
          onChange={(event) => onChange({ target: { name, value: event.target.value } })}
          aria-invalid={Boolean(error)}
          className={inputClasses}
          required={required}
          {...rest}
        />
      ) : (
        <input
          type={type}
          name={name}
          value={value}
          onChange={handleChange}
          required={required}
          aria-invalid={Boolean(error)}
          className={inputClasses}
          {...rest}
        />
      )}
      {hint && !error && <span className="text-[11px] text-on-surface-variant">{hint}</span>}
      {error && <span className="text-[11px] font-medium text-error">{error}</span>}
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────────
export default function StudentProfileDetail() {
  const idPrefix = useId();
  const { id } = useParams();
  const router = useRouter();
  const { user, token, isInitializing, canDeleteRecords, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editPhoto, setEditPhoto] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [modal, setModal] = useState(null); // 'edit' | 'school' | 'attendance' | 'assessment_form'
  const [showConfirmMigrate, setShowConfirmMigrate] = useState(false);
  const [showDeleteStudent, setShowDeleteStudent] = useState(false);
  const [schools, setSchools] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [learningAssessments, setLearningAssessments] = useState([]);
  const [homeworkRecords, setHomeworkRecords] = useState([]);
  const [assessmentForms, setAssessmentForms] = useState([]);
  const [transitions, setTransitions] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [searchQ, setSearchQ] = useState("");

  // Per-section date filters
  const [assessmentDateFrom, setAssessmentDateFrom] = useState("");
  const [assessmentDateTo, setAssessmentDateTo] = useState("");
  const [learningDateFrom, setLearningDateFrom] = useState("");
  const [learningDateTo, setLearningDateTo] = useState("");
  const [homeworkDateFrom, setHomeworkDateFrom] = useState("");
  const [homeworkDateTo, setHomeworkDateTo] = useState("");
  const [selectedAttendanceLogId, setSelectedAttendanceLogId] = useState(null);
  const [assessmentPage, setAssessmentPage] = useState(1);

  // Form states
  const [editForm, setEditForm] = useState({});
  const [transitionForm, setTransitionForm] = useState({ academicYear: "", month: "", status: "CONTINUING_EDUCATION", description: "", location: "" });
  const [editTransitionId, setEditTransitionId] = useState(null);

  // Assessment form state
  const [activeFormTab, setActiveFormTab] = useState("basic");
  const [editingFormId, setEditingFormId] = useState(null);
  const [assessmentFormData, setAssessmentFormData] = useState({
    assessmentType: "", date: "",
    isEnrolledInSchool: null, reasonNotEnrolled: "",
    subjectResponses: [], flnScores: {}, selAnswers: {}
  });

  // Assessment templates
  const [templates, setTemplates] = useState({ flnCategories: [], selQuestions: [], subjectTemplates: [] });
  const [assessmentTypeFilter, setAssessmentTypeFilter] = useState("");
  const [assessmentSessionFilter, setAssessmentSessionFilter] = useState("");

  const authHeaders = useCallback(() => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }), [token]);

  const loadStudent = useCallback(async () => {
    try {
      const res = await fetch(`/api/students/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (json.success) {
        setStudent(json.data);
        setAttendanceLogs(json.data.attendanceLogs || []);
        setAssessmentForms(json.data.assessmentForms || []);
        setLearningAssessments(json.data.learningAssessments || []);
        setHomeworkRecords(json.data.homeworkRecords || []);
        setTransitions(json.data.transitions || []);
        if (json.data.beneficiary) setBeneficiaries([json.data.beneficiary]);
        setEditForm({
          name: json.data.name || "",
          dob: json.data.dob ? json.data.dob.split("T")[0] : "",
          gender: json.data.gender || "",
          email: json.data.email || "",
          address: json.data.address || "",
          state: json.data.state || "",
          block: json.data.block || "",
          village: json.data.village || "",
          landmark: json.data.landmark || "",
          aadharNumber: json.data.aadharNumber || "",
          grade: json.data.grade || "",
          gradeGroup: json.data.gradeGroup || "",
          district: json.data.district || "",
          guardianName: json.data.guardianName || "",
          guardianPhone: toMobileInput(json.data.guardianPhone || ""),
          guardianRelation: json.data.guardianRelation || "",
          fatherName: json.data.fatherName || "",
          fatherMobile: toMobileInput(json.data.fatherMobile || ""),
          motherName: json.data.motherName || "",
          motherMobile: toMobileInput(json.data.motherMobile || ""),
          enrolmentDate: json.data.enrolmentDate ? json.data.enrolmentDate.split("T")[0] : "",
          primaryLanguage: json.data.primaryLanguage || "",
        });
      }
    } catch (err) {
      console.error("Failed to load student:", err);
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    if (!isInitializing) {
      loadStudent();
    }
  }, [loadStudent, isInitializing]);

  // Scroll to a section anchor when the page is opened with a #hash deep link.
  useEffect(() => {
    if (!student || typeof window === "undefined") return;
    const hash = window.location.hash;
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const timer = setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    return () => clearTimeout(timer);
  }, [student]);

  // Fetch schools for the school-assign modal
  useEffect(() => {
    if (modal !== "school") return;
    fetch("/api/schools", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(r => r.json())
      .then(j => { if (j.success) setSchools(j.data); })
      .catch(console.error);
  }, [modal, token]);

  // Fetch assessment templates
  const loadTemplates = useCallback(async () => {
    try {
      const [flnRes, selRes, subjRes] = await Promise.all([
        fetch("/api/assessment-templates/fln-categories", { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
        fetch("/api/assessment-templates/sel-questions", { headers: token ? { Authorization: `Bearer ${token}` } : {} }),
        fetch("/api/assessment-templates/subjects?includeArchived=1", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      ]);
      const [flnData, selData, subjData] = await Promise.all([flnRes.json(), selRes.json(), subjRes.json()]);
      setTemplates({
        flnCategories: flnData.success ? flnData.data : [],
        selQuestions: selData.success ? selData.data : [],
        subjectTemplates: subjData.success ? subjData.data : []
      });
    } catch (err) { console.error("Failed to load templates:", err); }
  }, [token]);

  // Load assessment templates when modal opens or on mount
  useEffect(() => {
    if (!isInitializing && token) {
      loadTemplates();
    }
  }, [isInitializing, token, loadTemplates]);

  // Fetch fresh attendance
  const reloadAttendance = useCallback(async () => {
    const res = await fetch(`/api/students/${id}/attendance`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const j = await res.json();
    if (j.success) setAttendanceLogs(j.data);
  }, [id, token]);

  // Fetch fresh assessment forms
  const reloadAssessmentForms = useCallback(async () => {
    const res = await fetch(`/api/students/${id}/assessment-forms`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const j = await res.json();
    if (j.success) setAssessmentForms(j.data);
  }, [id, token]);

  // ─── Assessment Form Handlers ────────────────────────────────────────────────

  function openNewAssessmentForm() {
    setEditingFormId(null);
    setActiveFormTab("basic");
    const subjectResponses = (templates.subjectTemplates || [])
      .filter((st) => !st.archived)
      .map(st => ({
        subjectTemplateId: st.id, selectedOption: ""
      }));
    const flnScores = {};
    const selAnswers = {};
    (templates.flnCategories || []).forEach(cat => {
      (cat.questions || []).forEach(q => { flnScores[q.id] = ""; });
    });
    (templates.selQuestions || []).forEach(q => { selAnswers[q.id] = ""; });
    setAssessmentFormData({
      assessmentType: "", date: "",
      isEnrolledInSchool: null, reasonNotEnrolled: "",
      subjectResponses, flnScores, selAnswers
    });
    setModal("assessment_form");
  }

  function openEditAssessmentForm(form) {
    setEditingFormId(form.id);
    setActiveFormTab("basic");
    const subjectResponses = (templates.subjectTemplates || [])
      .filter((st) => !st.archived)
      .map(st => {
        const existing = (form.subjectResponses || []).find(sr => sr.subjectTemplateId === st.id);
        return { subjectTemplateId: st.id, selectedOption: existing ? existing.selectedOption : "" };
      });
    const flnScores = {};
    (templates.flnCategories || []).forEach(cat => {
      (cat.questions || []).forEach(q => {
        const existing = (form.flnResponses || []).find(fr => fr.flnQuestionId === q.id);
        flnScores[q.id] = existing ? existing.score : "";
      });
    });
    const selAnswers = {};
    (templates.selQuestions || []).forEach(q => {
      const existing = (form.selResponses || []).find(sr => sr.selQuestionId === q.id);
      selAnswers[q.id] = existing ? existing.answer : "";
    });
    setAssessmentFormData({
      assessmentType: form.assessmentType || "",
      date: form.date ? form.date.split("T")[0] : "",
      isEnrolledInSchool: form.isEnrolledInSchool,
      reasonNotEnrolled: form.reasonNotEnrolled || "",
      subjectResponses, flnScores, selAnswers
    });
    setModal("assessment_form");
  }

  async function handleAssessmentFormSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        assessmentType: assessmentFormData.assessmentType,
        date: assessmentFormData.date,
        isEnrolledInSchool: assessmentFormData.isEnrolledInSchool,
        reasonNotEnrolled: assessmentFormData.reasonNotEnrolled || null,
        subjectResponses: assessmentFormData.subjectResponses.filter(sr => sr.selectedOption),
        flnScores: Object.fromEntries(
          Object.entries(assessmentFormData.flnScores).filter(([, v]) => v !== "" && v !== null)
        ),
        selAnswers: Object.fromEntries(
          Object.entries(assessmentFormData.selAnswers).filter(([, v]) => v !== "" && v !== null)
        )
      };

      if (editingFormId) {
        await fetch(`/api/assessment-forms/${editingFormId}/responses`, {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify(payload)
        });
      } else {
        await fetch(`/api/students/${id}/assessment-forms`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(payload)
        });
      }
      await reloadAssessmentForms();
      setModal(null);
      setEditingFormId(null);
    } catch (err) {
      console.error("Failed to save assessment form:", err);
    } finally { setSaving(false); }
  }

  async function handleDeleteAssessmentForm(formId) {
    const confirmed = await confirm({
      title: "Delete Assessment Form",
      message: "Delete this assessment form?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    await fetch(`/api/assessment-forms/${formId}`, {
      method: "DELETE",
      headers: authHeaders()
    });
    await reloadAssessmentForms();
  }

  // ─── Handlers ────────────────────────────────────────────────────────────────

  async function handleEditSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/students/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(editForm)
      });
      const json = await res.json();
      if (json.success) {
        if (editPhoto) {
          const fd = new FormData();
          fd.append("photo", editPhoto);
          await fetch(`/api/students/${id}/photo`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: fd
          });
        }
        setEditPhoto(null);
        await loadStudent();
        setModal(null);
        toast.success("Details saved");
      }
      else toast.error(json.error || "Failed to save");
    } finally { setSaving(false); }
  }

  async function handleDeleteStudent() {
    if (saving) return;
    setSaving(true);
    try {
      const targetId = student?.id || id;
      const res = await fetch(`/api/students/${targetId}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete student");
      }
      toast.success("Student deleted successfully");
      router.push("/education/students");
    } catch (err) {
      toast.error(err.message || "Failed to delete student");
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch(`/api/students/${id}/photo`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      });
      const json = await res.json();
      if (json.success) {
        await loadStudent();
        toast.success("Photo updated");
      }
      else toast.error(json.error || "Failed to upload photo");
    } catch (err) {
      console.error("Failed to upload photo:", err);
      toast.error("Error uploading photo");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleToggleMigrated() {
    setSaving(true);
    try {
      const res = await fetch(`/api/students/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ isMigrated: !student.isMigrated })
      });
      const json = await res.json();
      if (json.success) { await loadStudent(); }
      else toast.error(json.error || "Failed to update migration status");
    } finally { setSaving(false); setShowConfirmMigrate(false); }
  }

  async function handleSchoolAssign(schoolId) {
    setSaving(true);
    try {
      const res = await fetch(`/api/students/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ schoolId: schoolId || null })
      });
      const json = await res.json();
      if (json.success) { await loadStudent(); setModal(null); toast.success("School updated"); }
      else toast.error(json.error || "Failed to update school");
    } finally { setSaving(false); }
  }

  async function handleTransitionSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editTransitionId) {
        await fetch(`/api/students/${id}/transitions`, {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({ transitionId: editTransitionId, ...transitionForm })
        });
      } else {
        await fetch(`/api/students/${id}/transitions`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ ...transitionForm })
        });
      }
      await reloadTransitions();
      setTransitionForm({ academicYear: "", month: "", status: "CONTINUING_EDUCATION", description: "", location: "" });
      setEditTransitionId(null);
      setModal(null);
    } finally { setSaving(false); }
  }

  async function handleDeleteTransition(transitionId) {
    const confirmed = await confirm({
      title: "Delete Transition Record",
      message: "Delete this transition record?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    await fetch(`/api/students/${id}/transitions`, {
      method: "DELETE",
      headers: authHeaders(),
      body: JSON.stringify({ transitionId })
    });
    await reloadTransitions();
  }

  async function handleLinkBeneficiary(beneficiaryId) {
    await fetch(`/api/students/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ beneficiaryId })
    });
    await loadStudent();
    setModal(null);
  }

  async function handleUnlinkBeneficiary() {
    await fetch(`/api/students/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ beneficiaryId: null })
    });
    await loadStudent();
    setBeneficiaries([]);
  }

  // Fetch fresh transitions
  const reloadTransitions = useCallback(async () => {
    const res = await fetch(`/api/students/${id}/transitions`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const j = await res.json();
    if (j.success) setTransitions(j.data);
  }, [id, token]);

  // Fetch beneficiaries for linking
  const loadBeneficiaries = useCallback(async () => {
    const res = await fetch("/api/beneficiaries/lookup", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const j = await res.json();
    if (j.success) setBeneficiaries(j.data);
  }, [token]);


  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!student) {
    return <div className="p-8 text-center text-on-surface-variant font-medium">Student not found</div>;
  }

  // Dropout risk calculation
  const dropoutRisk = (() => {
    const att = student.attendance || 0;
    const completedHW = homeworkRecords.filter(h => h.homeworkStatus === "DONE").length;
    const totalHW = homeworkRecords.filter(h => h.homeworkStatus !== "NO_HOMEWORK").length;
    const hwRate = totalHW > 0 ? (completedHW / totalHW) * 100 : 100;
    const canReadCount = learningAssessments.filter(a => a.canRead).length;
    const totalLA = learningAssessments.length;

    let risk = "Low";
    let color = "bg-primary/10 text-primary";
    let barColor = "bg-primary";
    let reasons = [];
    if (att < 60) {
      risk = att < 35 ? "High" : "Medium";
      color = att < 35 ? "bg-error/10 text-error" : "bg-yellow-500/10 text-yellow-600";
      barColor = att < 35 ? "bg-error" : "bg-yellow-500";
    }
    const recentAtt = attendanceLogs.slice(0, 3);
    if (recentAtt.length >= 2 && recentAtt.every(l => l.percentage < 50)) reasons.push("Declining recent attendance");
    if (totalHW > 0 && hwRate < 50) reasons.push("Low homework completion");
    if (totalLA > 3 && canReadCount < totalLA / 2) reasons.push("Reading difficulty");
    return { risk, color, barColor, reasons, att, hwRate };
  })();

  const name = student.name;

  // ── Date-range helpers ─────────────────────────────────────────────────────
  // Build a local YYYY-MM-DD string (avoids UTC off-by-one from toISOString).
  const toLocalDateKey = (d) => {
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "";
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  };
  const inDateRange = (dateValue, from, to) => {
    if (!from && !to) return true;
    const key = toLocalDateKey(dateValue);
    if (!key) return true;
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  };

  // Parse a free-form month string ("Apr 2026", "April 2026", "Apr", "2026-04") into "YYYY-MM".
  // Seed data stores bare month names with no year, so fall back to the selected range's year, then current year.
  const MONTH_INDEX = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const parseMonthYear = (monthStr, fallbackYear) => {
    if (!monthStr) return "";
    const str = String(monthStr).trim();
    let year = null;
    let month = null;
    const yearMatch = str.match(/\b(20\d{2})\b/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);
    const isoMatch = str.match(/\b(20\d{2})-(\d{1,2})\b/);
    if (isoMatch) {
      year = parseInt(isoMatch[1], 10);
      month = parseInt(isoMatch[2], 10);
    } else {
      const nameMatch = str.match(/[A-Za-z]{3,}/);
      if (nameMatch) {
        const key = nameMatch[0].slice(0, 3).toLowerCase();
        if (MONTH_INDEX[key]) month = MONTH_INDEX[key];
      }
    }
    if (!month) return "";
    if (!year) year = fallbackYear || new Date().getFullYear();
    return `${year}-${String(month).padStart(2, "0")}`;
  };

  const sortedAttendanceLogs = attendanceLogs
    .map((log, index) => ({
      ...log,
      monthKey: parseMonthYear(log.month, null),
      originalIndex: index,
    }))
    .sort((a, b) => {
      if (a.monthKey && b.monthKey && a.monthKey !== b.monthKey) {
        return a.monthKey.localeCompare(b.monthKey);
      }
      if (a.monthKey && !b.monthKey) return -1;
      if (!a.monthKey && b.monthKey) return 1;
      return a.originalIndex - b.originalIndex;
    });
  const selectedAttendanceIndex = sortedAttendanceLogs.findIndex(
    (log) => log.id === selectedAttendanceLogId
  );
  const safeAttendanceIndex = selectedAttendanceIndex >= 0
    ? selectedAttendanceIndex
    : Math.max(0, sortedAttendanceLogs.length - 1);
  const selectedAttendanceLog = sortedAttendanceLogs[safeAttendanceIndex] || null;
  const selectAttendanceLog = (index) => {
    const next = sortedAttendanceLogs[index];
    if (next) setSelectedAttendanceLogId(next.id);
  };

  const academicMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const currentYear = new Date().getFullYear();
  const academicYearOptions = [];
  for (let y = currentYear; y >= currentYear - 5; y--) {
    academicYearOptions.push(`${y - 1}-${y}`);
  }

  const assessmentSessions = Array.from(
    new Set(assessmentForms.filter(f => f.date).map(f => deriveSession(f.date)))
  ).sort().reverse();

  const filteredAssessmentForms = assessmentForms.filter(f => {
    if (assessmentTypeFilter && f.assessmentType !== assessmentTypeFilter) return false;
    if (assessmentSessionFilter && (!f.date || deriveSession(f.date) !== assessmentSessionFilter)) return false;
    if (!inDateRange(f.date, assessmentDateFrom, assessmentDateTo)) return false;
    return true;
  });
  const assessmentItemsPerPage = 5;
  const assessmentTotalPages = Math.max(1, Math.ceil(filteredAssessmentForms.length / assessmentItemsPerPage));
  const safeAssessmentPage = Math.min(Math.max(1, assessmentPage), assessmentTotalPages);
  const pagedAssessmentForms = filteredAssessmentForms.slice(
    (safeAssessmentPage - 1) * assessmentItemsPerPage,
    safeAssessmentPage * assessmentItemsPerPage
  );

  const activeSubjectTemplates = (templates.subjectTemplates || []).filter((st) => !st.archived);
  const activeAssessmentSession =
    assessmentSessionFilter || assessmentSessions[0] || currentSession();
  const levelSnapshot = buildLevelSnapshot({
    forms: assessmentForms,
    subjectTemplates: templates.subjectTemplates,
    flnCategories: templates.flnCategories,
    session: activeAssessmentSession,
  });

  const filteredLearningAssessments = learningAssessments.filter(a =>
    inDateRange(a.date, learningDateFrom, learningDateTo)
  );
  const filteredHomeworkRecords = homeworkRecords.filter(h =>
    inDateRange(h.date, homeworkDateFrom, homeworkDateTo)
  );

  const canEditStudent = can("education-students", "WRITE");
  const stateOptions = withCurrentOption(
    INDIA_STATES.map((state) => state.name),
    editForm.state
  );
  const districtOptions = withCurrentOption(
    getDistrictsForState(editForm.state),
    editForm.district
  );

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
      {/* Back Link */}
      <Link href="/education/students" className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit">
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">arrow_back</span>
        <span className="text-[11px] font-bold uppercase tracking-widest font-sans">Back to Students Directory</span>
      </Link>

      {/* Hero Section */}
      <header className="bg-surface-container-lowest rounded-xl p-5 sm:p-6 shadow-ambient flex flex-col gap-5 relative overflow-hidden group mb-6 border border-surface-container-low">
        <div className="absolute top-0 right-0 w-80 h-80 bg-primary/5 rounded-bl-full blur-3xl -mr-10 -mt-10 transition-transform group-hover:scale-110 duration-700"></div>
        <div className="relative z-10 flex flex-col lg:flex-row gap-6 items-start justify-between">
          <div className="flex min-w-0 flex-1 flex-col md:flex-row gap-6 items-start">
            <div className="relative w-24 h-24 md:w-32 md:h-32 shrink-0">
              <div className="w-full h-full rounded-full overflow-hidden bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-4xl border-4 border-surface shadow-md">
                <Avatar
                  src={student.photoUrl}
                  name={student.name}
                  className="w-full h-full object-cover cursor-pointer"
                  onClick={() => setLightboxPhoto(student.photoUrl)}
                />
              </div>
              <label className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow-lg hover:bg-primary-container transition-colors" title="Upload photo">
                <span className="material-symbols-outlined text-[18px]">{uploadingPhoto ? "hourglass_top" : "photo_camera"}</span>
                <input type="file" accept="image/*" className="hidden" disabled={uploadingPhoto} onChange={handlePhotoUpload} />
              </label>
            </div>
            <div className="pt-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h2 className="page-title text-on-surface capitalize break-words">{student.name}</h2>
                <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${getAcademicStatusClass(deriveAcademicStatus(student.attendance))}`}>
                  {deriveAcademicStatus(student.attendance)}
                </span>
                {student.isMigrated && (
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-variant text-on-surface-variant">
                    Migrated
                  </span>
                )}
              </div>
              <p className="text-on-surface-variant font-medium mb-1 flex items-center gap-2 break-words">
                <span className="material-symbols-outlined text-sm text-primary shrink-0">school</span>
                {student.school ? student.school.name : "Unassigned"} • {student.grade}
              </p>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 shrink-0 sm:flex sm:w-auto sm:flex-wrap sm:gap-3 lg:self-start">
            {canEditStudent && (
            <>
            <button
              onClick={() => setShowConfirmMigrate(true)}
              disabled={saving}
              className="w-full sm:w-auto justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">
                {student.isMigrated ? "undo" : "moving"}
              </span>
              {student.isMigrated ? "Unmark Migrated" : "Mark Migrated"}
            </button>
            <button
              onClick={() => setModal("edit")}
              className="w-full sm:w-auto justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">edit</span>
              Edit Student Info
            </button>
            <button
              onClick={() => setModal("school")}
              className="w-full sm:w-auto justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">school</span>
              Manage School
            </button>
            </>
            )}
            {canDeleteRecords && (
              <button
                onClick={() => setShowDeleteStudent(true)}
                disabled={saving}
                className="w-full sm:w-auto justify-center bg-error-container text-on-error-container px-3 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-error/20 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">delete</span>
                Delete Student
              </button>
            )}
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-surface-container pt-4 text-sm font-sans sm:gap-x-6 lg:grid-cols-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Student ID</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{student.studentId || "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">District</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{student.district || "—"}</p>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Email</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">
              {student.email ? (
                <a href={`mailto:${student.email}`} className="text-primary hover:underline break-all">
                  {student.email}
                </a>
              ) : "—"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Guardian</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">
              {student.guardianName || "—"}{student.guardianRelation ? ` (${student.guardianRelation})` : ""}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Guardian Phone</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{student.guardianPhone || "—"}</p>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Father</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">
              {student.fatherName || "—"}{student.fatherMobile ? ` · ${student.fatherMobile}` : ""}
            </p>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Mother</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">
              {student.motherName || "—"}{student.motherMobile ? ` · ${student.motherMobile}` : ""}
            </p>
          </div>
        </div>
      </header>

      {/* Full-width sections */}
      <div className="flex flex-col gap-6">
        {/* Left Column */}
        <div className="contents">

          {/* Demographics */}
          <div id="demographics" className="order-1 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <h3 className="section-title text-on-surface mb-4 sm:mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">badge</span>
              Demographics &amp; Enrolment Records
            </h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 font-sans text-xs sm:gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Full Name", name],
                ["Age / Gender", `${student.dob ? `${Math.floor((new Date() - new Date(student.dob)) / 31557600000)} Years` : "—"} / ${student.gender || "—"}`],
                ["Enrolment Date", formatDate(student.enrolmentDate)],
                ["Primary Language", student.primaryLanguage || "—"],
                ["Grade", student.grade || "—"],
                ["Grade Group", student.gradeGroup || "—"],
                ["Home Location", student.address || "—"],
                ["State", student.state || "—"],
                ["Block", student.block || "—"],
                ["City / Village", student.village || "—"],
                ["Nearby Landmark", student.landmark || "—"],
                ["Aadhaar Number", student.aadharNumber || "—"],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className={`min-w-0 border-b border-surface-container pb-2 ${
                    ["Full Name", "Home Location"].includes(label)
                      ? "col-span-2 sm:col-span-2 lg:col-span-1"
                      : ""
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-on-surface capitalize break-words">{val}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Academic Assessments */}
          <div id="academic-assessments" className="order-4 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">analytics</span>
                Academic Assessments
              </h3>
              {canEditStudent && user?.roleName !== "FELLOW" && (
                <button
                  onClick={() => { loadTemplates(); setModal("assessment_templates"); }}
                  className="bg-surface-container text-on-surface px-3 py-1.5 rounded-full text-sm font-semibold hover:bg-surface-container-high transition-colors flex items-center gap-1.5 cursor-pointer border border-outline-variant/20"
                >
                  <span className="material-symbols-outlined text-[16px]">tune</span>
                  Manage Templates
                </button>
              )}
            </div>

            {/* Current Learning Levels snapshot */}
            <div className="mb-6 rounded-xl border border-outline-variant/20 bg-surface-container-low/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                  Current Learning Levels
                </p>
                <span className="text-[10px] text-on-surface-variant">Session {activeAssessmentSession}</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 font-sans">
                {levelSnapshot.subjects.map((subject) => (
                  <div key={subject.id} className="rounded-lg bg-surface border border-outline-variant/10 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-on-surface-variant truncate" title={subject.name}>
                      {subject.name}
                    </p>
                    <p className={`text-sm font-semibold mt-1 break-words ${subject.option ? "text-on-surface" : "text-on-surface-variant/70"}`}>
                      {subject.option ? displayLevel(subject.option) : "Not assessed"}
                    </p>
                    {subject.phase && (
                      <p className="text-[10px] text-on-surface-variant mt-0.5">
                        {subject.phase} · {formatDate(subject.date)}
                      </p>
                    )}
                  </div>
                ))}
                <div className="rounded-lg bg-surface border border-outline-variant/10 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-on-surface-variant">Reading Fluency</p>
                  <p className={`text-sm font-semibold mt-1 break-words ${levelSnapshot.readingFluency?.level ? "text-on-surface" : "text-on-surface-variant/70"}`}>
                    {levelSnapshot.readingFluency?.level || "Not assessed"}
                  </p>
                  {levelSnapshot.readingFluency?.phase && (
                    <p className="text-[10px] text-on-surface-variant mt-0.5">
                      {levelSnapshot.readingFluency.score}/{levelSnapshot.readingFluency.max} ·{" "}
                      {levelSnapshot.readingFluency.phase} · {formatDate(levelSnapshot.readingFluency.date)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-end gap-3 mb-6 pb-4 border-b border-outline-variant/20">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide">Assessment Type</label>
                <select value={assessmentTypeFilter} onChange={(e) => { setAssessmentTypeFilter(e.target.value); setAssessmentPage(1); }}
                  className="px-3 py-1.5 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary">
                  <option value="">All Types</option>
                  <option value="BASELINE">Baseline</option>
                  <option value="MIDLINE">Midline</option>
                  <option value="ENDLINE">Endline</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide">Academic Session</label>
                <select value={assessmentSessionFilter} onChange={(e) => { setAssessmentSessionFilter(e.target.value); setAssessmentPage(1); }}
                  className="px-3 py-1.5 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary">
                  <option value="">All Sessions</option>
                  {assessmentSessions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <DateRangeFilter
                from={assessmentDateFrom}
                to={assessmentDateTo}
                onFromChange={(value) => { setAssessmentDateFrom(value); setAssessmentPage(1); }}
                onToChange={(value) => { setAssessmentDateTo(value); setAssessmentPage(1); }}
              />
              <div className="flex gap-2 ml-auto">
                {canEditStudent && (
                <button
                  onClick={() => { loadTemplates().then(() => openNewAssessmentForm()); }}
                  className="bg-primary/10 text-primary px-3 py-1.5 rounded-full text-sm font-semibold hover:bg-primary/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  New Assessment
                </button>
                )}
              </div>
            </div>

            {/* Assessment Forms List */}
            {filteredAssessmentForms.length === 0 ? (
              <p className="text-center py-4 text-on-surface-variant font-sans text-xs">No assessment forms recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {pagedAssessmentForms.map((form) => {
                  const typeColors = {
                    BASELINE: "bg-blue-100 text-blue-700",
                    MIDLINE: "bg-yellow-100 text-yellow-700",
                    ENDLINE: "bg-green-100 text-green-700"
                  };
                  const formLevels = summarizeFormLevels(form, templates.flnCategories);
                  return (
                    <div key={form.id} className="p-4 bg-surface-container-low rounded-lg border border-outline-variant/10 group">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${typeColors[form.assessmentType] || "bg-surface-variant text-on-surface-variant"}`}>
                            {form.assessmentType}
                          </span>
                          <span className="text-xs text-on-surface-variant">
                            {formatDate(form.date)}
                          </span>
                          {form.fellow && (
                            <span className="text-xs text-on-surface-variant">by {form.fellow.name}</span>
                          )}
                          {formLevels.subjects.map((subject) => (
                            <span
                              key={subject.id}
                              className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-surface-container px-2 py-0.5 text-[10px] text-on-surface-variant"
                              title={`${subject.name}: ${displayLevel(subject.option)}`}
                            >
                              <span className="min-w-0 break-words font-semibold text-on-surface">{subject.name}</span>
                              <span className="min-w-0 break-words">{displayLevel(subject.option)}</span>
                            </span>
                          ))}
                          {formLevels.rfLevel && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              <span>Reading Fluency</span>
                              <span>{formLevels.rfLevel}</span>
                            </span>
                          )}
                        </div>
                        <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity items-center">
                          <button
                            onClick={() => { loadTemplates().then(() => openEditAssessmentForm(form)); }}
                            className={`p-1 hover:bg-surface-container rounded-full cursor-pointer text-on-surface-variant ${canEditStudent ? "" : "hidden"}`}
                          >
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                          </button>
                          {canDeleteRecords && (
                            <button
                              onClick={() => handleDeleteAssessmentForm(form.id)}
                              className="inline-flex items-center justify-center min-w-9 min-h-9 p-1 hover:bg-error-container rounded-full cursor-pointer text-error"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Summary mini-cards */}
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                        <div className="bg-surface rounded p-2 text-center">
                          <p className="text-[10px] text-on-surface-variant uppercase tracking-wide">Enrolled</p>
                          <p className="text-sm font-semibold text-on-surface">
                            {form.isEnrolledInSchool === null ? "—" : form.isEnrolledInSchool ? "Yes" : "No"}
                          </p>
                        </div>
                        <div className="bg-surface rounded p-2 text-center">
                          <p className="text-[10px] text-on-surface-variant uppercase tracking-wide">RF Score</p>
                          <p className="text-sm font-semibold text-on-surface">
                            {formLevels.rfScore !== null ? `${formLevels.rfScore}/${formLevels.rfMax}` : "—"}
                          </p>
                          {formLevels.rfLevel && (
                            <p className="text-[10px] text-primary font-semibold mt-0.5">{formLevels.rfLevel}</p>
                          )}
                        </div>
                        <div className="bg-surface rounded p-2 text-center">
                          <p className="text-[10px] text-on-surface-variant uppercase tracking-wide">SEL</p>
                          <p className="text-sm font-semibold text-on-surface">
                            {form.selResponses?.length || 0}/{templates.selQuestions.length || 0}
                          </p>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
            {filteredAssessmentForms.length > 0 && (
              <Pagination
                compact
                currentPage={safeAssessmentPage}
                totalItems={filteredAssessmentForms.length}
                itemsPerPage={assessmentItemsPerPage}
                onPageChange={setAssessmentPage}
                className="-mx-6 -mb-6 mt-4"
              />
            )}
          </div>

          <div className="order-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Learning Assessment History */}
          <div id="learning-assessment-history" className="scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">menu_book</span>
                Learning Assessment History
              </h3>
              <DateRangeFilter
                from={learningDateFrom}
                to={learningDateTo}
                onFromChange={setLearningDateFrom}
                onToChange={setLearningDateTo}
              />
            </div>
            {filteredLearningAssessments.length === 0 ? (
              <p className="text-center py-4 text-on-surface-variant text-xs">No learning assessments recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto font-sans text-sm">
                {filteredLearningAssessments
                  .map(assess => (
                  <div key={assess.id} className="flex items-center justify-between py-2 border-b border-surface-container last:border-none">
                    <span className="text-on-surface-variant text-xs">
                      {formatDate(assess.date)}
                    </span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${assess.canRead ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'}`}>
                      {assess.canRead ? "Can Read" : "Cannot Read"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Homework History */}
          <div id="homework-history" className="scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">assignment</span>
                Homework History
              </h3>
              <DateRangeFilter
                from={homeworkDateFrom}
                to={homeworkDateTo}
                onFromChange={setHomeworkDateFrom}
                onToChange={setHomeworkDateTo}
              />
            </div>
            {filteredHomeworkRecords.length === 0 ? (
              <p className="text-center py-4 text-on-surface-variant text-xs">No homework records yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto font-sans text-sm">
                {filteredHomeworkRecords
                  .map(hw => {
                  const statusColors = {
                    DONE: "bg-primary/10 text-primary",
                    NOT_DONE: "bg-error/10 text-error",
                    NO_HOMEWORK: "bg-surface-container text-on-surface-variant"
                  };
                  const statusLabels = { DONE: "Done", NOT_DONE: "Not Done", NO_HOMEWORK: "No HW" };
                  return (
                    <div key={hw.id} className="flex items-center justify-between py-2 border-b border-surface-container last:border-none">
                      <span className="text-on-surface-variant text-xs">
                        {formatDate(hw.date)}
                      </span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusColors[hw.homeworkStatus] || 'bg-surface-container text-on-surface-variant'}`}>
                        {statusLabels[hw.homeworkStatus] || hw.homeworkStatus}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </div>

          {/* School Transition History */}
          <div id="transition-history" className="order-6 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">trending_up</span>
                School Transition History
              </h3>
              {canEditStudent && (
              <button
                onClick={() => {
                  const now = new Date();
                  setModal("transition"); setEditTransitionId(null);
                  setTransitionForm({ academicYear: `${now.getFullYear() - 1}-${now.getFullYear()}`, month: now.toLocaleString('en-US', { month: 'short' }), status: "CONTINUING_EDUCATION", description: "", location: "" });
                }}
                className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold hover:bg-primary/20 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">add</span>
                Add
              </button>
              )}
            </div>
            {transitions.length === 0 ? (
              <p className="text-center py-4 text-on-surface-variant text-xs">No transition records yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto font-sans text-sm">
                {transitions.map(t => {
                  const statusColors = {
                    CONTINUING_EDUCATION: "bg-primary/10 text-primary",
                    ENROLLED_COLLEGE: "bg-secondary/10 text-secondary",
                    WORKING: "bg-tertiary/10 text-tertiary",
                    DROPOUT: "bg-error/10 text-error",
                    OTHER: "bg-surface-container text-on-surface-variant"
                  };
                  const statusLabels = {
                    CONTINUING_EDUCATION: "Continuing Education",
                    ENROLLED_COLLEGE: "Enrolled in College",
                    WORKING: "Working",
                    DROPOUT: "Dropout",
                    OTHER: "Other"
                  };
                  return (
                    <div key={t.id} className="flex items-center justify-between py-2 border-b border-surface-container last:border-none">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusColors[t.status] || 'bg-surface-container text-on-surface-variant'}`}>
                            {statusLabels[t.status] || t.status}
                          </span>
                          <span className="text-xs text-on-surface-variant">{t.month} {t.academicYear}</span>
                        </div>
                        {(t.description || t.location) && (
                          <p className="text-xs text-on-surface-variant mt-0.5 truncate">{[t.description, t.location].filter(Boolean).join(' — ')}</p>
                        )}
                      </div>
                      <div className="flex gap-1 ml-2 shrink-0">
                        <button onClick={() => { setEditTransitionId(t.id); setTransitionForm({ academicYear: t.academicYear || "", month: t.month || "", status: t.status, description: t.description || "", location: t.location || "" }); setModal("transition"); }}
                          className={`p-1 hover:bg-surface-container rounded-full cursor-pointer text-on-surface-variant ${canEditStudent ? "" : "hidden"}`}>
                          <span className="material-symbols-outlined text-[14px]">edit</span>
                        </button>
                        {canDeleteRecords && (
                          <button onClick={() => handleDeleteTransition(t.id)}
                            className="inline-flex items-center justify-center min-w-9 min-h-9 p-1 hover:bg-error-container rounded-full cursor-pointer text-error">
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="contents">
          <div className="order-2 grid grid-cols-1 gap-6 lg:grid-cols-2">

          {/* Attendance Ledger */}
          <div id="attendance-ledger" className="scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <div className="mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">calendar_month</span>
                Attendance Ledger
              </h3>
            </div>
            <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-outline-variant/20 bg-surface-container-low/30 px-2 py-1.5 font-sans">
              <button
                type="button"
                onClick={() => selectAttendanceLog(0)}
                disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0}
                aria-label="First available month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                «
              </button>
              <button
                type="button"
                onClick={() => selectAttendanceLog(safeAttendanceIndex - 1)}
                disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex === 0}
                aria-label="Previous month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                ‹
              </button>
              <span className="min-w-0 flex-1 truncate text-center text-xs font-bold text-on-surface">
                {selectedAttendanceLog ? selectedAttendanceLog.month : "No months"}
              </span>
              <button
                type="button"
                onClick={() => selectAttendanceLog(safeAttendanceIndex + 1)}
                disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex >= sortedAttendanceLogs.length - 1}
                aria-label="Next month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                ›
              </button>
              <button
                type="button"
                onClick={() => selectAttendanceLog(sortedAttendanceLogs.length - 1)}
                disabled={sortedAttendanceLogs.length === 0 || safeAttendanceIndex >= sortedAttendanceLogs.length - 1}
                aria-label="Latest available month"
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                »
              </button>
            </div>
            <div className="space-y-4 font-sans text-sm">
              {!selectedAttendanceLog ? (
                <p className="text-center py-4 text-on-surface-variant text-xs">No attendance records found.</p>
              ) : (
                <div className="flex flex-col gap-1.5 py-2">
                  <div className="flex justify-between font-semibold">
                    <span className="text-on-surface">{selectedAttendanceLog.month}</span>
                    <span className="text-primary">{selectedAttendanceLog.percentage}% ({selectedAttendanceLog.present}/{selectedAttendanceLog.total})</span>
                  </div>
                  <div className="w-full bg-surface-container-low h-2 rounded-full overflow-hidden">
                    <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${selectedAttendanceLog.percentage}%` }}></div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dropout Risk */}
          <div id="dropout-risk" className={`scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border ${dropoutRisk.risk === "High" ? "border-error/30" : dropoutRisk.risk === "Medium" ? "border-yellow-500/30" : "border-outline-variant/10"}`}>
            <h3 className="section-title text-on-surface mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">warning</span>
              Dropout Risk
            </h3>
            <div className="space-y-3 font-sans text-sm">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Risk Level</span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${dropoutRisk.color}`}>{dropoutRisk.risk}</span>
              </div>
              <div className="w-full bg-surface-container-low h-2.5 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${dropoutRisk.barColor}`} style={{ width: `${Math.max(dropoutRisk.att, 5)}%` }}></div>
              </div>
              <p className="text-xs text-on-surface-variant">Attendance: {dropoutRisk.att}%</p>
              {dropoutRisk.reasons.length > 0 && (
                <ul className="text-xs text-on-surface-variant space-y-1 list-disc pl-4">
                  {dropoutRisk.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          </div>

          {/* Program Linkages */}
          <div id="program-linkages" className="order-3 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10">
            <h3 className="section-title text-on-surface mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">hub</span>
              Program Linkages
            </h3>
            <div className="grid grid-cols-1 gap-3 font-sans text-sm md:grid-cols-3">
              <div className="p-4 bg-surface rounded-lg">
                <p className="text-xs uppercase tracking-widest text-on-surface-variant font-bold mb-1">Partner School</p>
                {student.school ? (
                  <Link href={`/education/schools/${student.school.id}`} className="font-semibold text-primary hover:underline">
                    {student.school.name}
                  </Link>
                ) : (
                  <span className="font-semibold text-on-surface-variant">Unassigned</span>
                )}
                <p className="text-xs text-on-surface-variant mt-1">
                  {student.school ? `${student.school.location || ""}` : "Not yet linked to any institution."}
                </p>
              </div>

              <div className="p-4 bg-surface rounded-lg">
                <p className="text-xs uppercase tracking-widest text-on-surface-variant font-bold mb-2">Fellows (via School)</p>
                {student.school?.fellows && student.school.fellows.length > 0 ? (
                  <div className="space-y-2">
                    {student.school.fellows.map(fs => (
                      <div key={fs.fellow?.id || fs.id} className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-bold">
                          {fs.fellow?.name ? fs.fellow.name[0].toUpperCase() : "?"}
                        </div>
                        <Link href={`/education/fellows/${fs.fellow?.id}`} className="font-semibold text-primary text-sm hover:underline">
                          {fs.fellow?.name || "—"}
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-on-surface-variant">
                    {student.school ? "No fellows assigned to this school." : "Assign a school first."}
                  </span>
                )}
              </div>

              <div className="p-4 bg-surface rounded-lg">
                <p className="text-xs uppercase tracking-widest text-on-surface-variant font-bold mb-2">Family</p>
                {student.beneficiary ? (
                  <div className="flex items-center justify-between">
                    <Link href={`/participants/${student.beneficiary.id}`} className="font-semibold text-primary text-sm hover:underline">
                      {student.beneficiary.name}
                    </Link>
                    <button onClick={() => handleUnlinkBeneficiary()}
                      className="text-error hover:underline text-xs font-medium cursor-pointer">Unlink</button>
                  </div>
                ) : (
                  <button onClick={() => { setModal("linkBeneficiary"); setSearchQ(""); loadBeneficiaries(); }}
                    className="text-primary text-xs font-medium hover:underline cursor-pointer">
                    + Link Parents
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── MODALS ──────────────────────────────────────────────────────────────── */}

      {/* Edit Student Info Modal */}
      {modal === "edit" && (
        <Modal
          title="Edit Student Info"
          onClose={() => setModal(null)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setModal(null)} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm">Cancel</ModalActionButton>
              <ModalActionButton type="submit" form={`${idPrefix}-edit`} disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Saving..." : "Save Changes"}
              </ModalActionButton>
            </div>
          }
        >
          <form id={`${idPrefix}-edit`} onSubmit={handleEditSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="col-span-2 flex items-center gap-4">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-surface-container-high flex items-center justify-center shrink-0">
                  {editPhoto ? (
                    <img alt="preview" className="w-full h-full object-cover" src={URL.createObjectURL(editPhoto)} />
                  ) : (
                    <Avatar
                      src={student.photoUrl}
                      name={student.name}
                      alt="student"
                      fallbackClassName="text-lg font-bold text-on-surface-variant"
                    />
                  )}
                </div>
                <label className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors cursor-pointer">
                  {editPhoto ? "Change Photo" : "Upload Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setEditPhoto(e.target.files?.[0] || null)}
                  />
                </label>
                {editPhoto && (
                  <button type="button" onClick={() => setEditPhoto(null)} className="text-sm text-error font-semibold hover:underline cursor-pointer">
                    Remove
                  </button>
                )}
              </div>
              <InputField label="Full Name" name="name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required transform={toPersonNameInput} maxLength={60} />
              <InputField label="Date of Birth" name="dob" type="date" value={editForm.dob} onChange={e => setEditForm(f => ({ ...f, dob: e.target.value }))} required max={new Date().toISOString().slice(0, 10)} />
              <InputField label="Gender" name="gender" value={editForm.gender} onChange={e => setEditForm(f => ({ ...f, gender: e.target.value }))} required options={["", "Male", "Female", "Other"]} />
              <InputField label="Grade" name="grade" value={editForm.grade} onChange={e => setEditForm(f => ({ ...f, grade: e.target.value }))} required options={[
                { value: "", label: "Select grade..." },
                ...GRADE_OPTIONS.map((grade) => ({ value: grade, label: grade })),
                ...(editForm.grade && !GRADE_OPTIONS.includes(editForm.grade) ? [{ value: editForm.grade, label: editForm.grade }] : []),
              ]} />
              <InputField label="Grade Group" name="gradeGroup" value={editForm.gradeGroup} onChange={e => setEditForm(f => ({ ...f, gradeGroup: e.target.value }))} required options={["", "Primary", "Middle", "Secondary", "Senior Secondary"]} />
              <InputField
                label="State"
                name="state"
                value={editForm.state}
                onChange={e => setEditForm(f => ({ ...f, state: e.target.value, district: "" }))}
                required
                options={[{ value: "", label: "Select state..." }, ...stateOptions.map((state) => ({ value: state, label: state }))]}
              />
              <InputField
                label="District"
                name="district"
                value={editForm.district}
                onChange={e => setEditForm(f => ({ ...f, district: e.target.value }))}
                required
                disabled={!editForm.state}
                options={[
                  { value: "", label: editForm.state ? "Select district..." : "Select state first" },
                  ...districtOptions.map((district) => ({ value: district, label: district })),
                ]}
              />
              <InputField label="Block" name="block" value={editForm.block} onChange={e => setEditForm(f => ({ ...f, block: e.target.value }))} required maxLength={80} />
              <InputField label="City / Village" name="village" value={editForm.village} onChange={e => setEditForm(f => ({ ...f, village: e.target.value }))} required maxLength={80} />
              <InputField label="Nearby Landmark (optional)" name="landmark" value={editForm.landmark} onChange={e => setEditForm(f => ({ ...f, landmark: e.target.value }))} maxLength={120} />
              <InputField label="Primary Language" name="primaryLanguage" value={editForm.primaryLanguage} onChange={e => setEditForm(f => ({ ...f, primaryLanguage: e.target.value }))} required />
              <InputField label="Aadhaar Number (optional)" name="aadharNumber" value={editForm.aadharNumber} onChange={e => setEditForm(f => ({ ...f, aadharNumber: toAadhaarInput(e.target.value) }))} inputMode="numeric" maxLength={12} pattern="[0-9]{12}" title="Enter exactly 12 digits." hint="Optional. 12 digits, numbers only." />
              <InputField label="Email" name="email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} autoComplete="email" />
              <InputField label="Guardian Name" name="guardianName" value={editForm.guardianName} onChange={e => setEditForm(f => ({ ...f, guardianName: e.target.value }))} transform={toPersonNameInput} maxLength={60} />
              <InputField label="Guardian Relation" name="guardianRelation" value={editForm.guardianRelation} onChange={e => setEditForm(f => ({ ...f, guardianRelation: e.target.value }))} />
              <InputField label="Guardian Phone" name="guardianPhone" value={editForm.guardianPhone} onChange={e => setEditForm(f => ({ ...f, guardianPhone: e.target.value }))} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
              <InputField label="Father's Name" name="fatherName" value={editForm.fatherName} onChange={e => setEditForm(f => ({ ...f, fatherName: e.target.value }))} required transform={toPersonNameInput} maxLength={60} />
              <InputField label="Father's Mobile" name="fatherMobile" value={editForm.fatherMobile} onChange={e => setEditForm(f => ({ ...f, fatherMobile: e.target.value }))} required type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
              <InputField label="Mother's Name" name="motherName" value={editForm.motherName} onChange={e => setEditForm(f => ({ ...f, motherName: e.target.value }))} required transform={toPersonNameInput} maxLength={60} />
              <InputField label="Mother's Mobile" name="motherMobile" value={editForm.motherMobile} onChange={e => setEditForm(f => ({ ...f, motherMobile: e.target.value }))} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
              <InputField label="Enrolment Date" name="enrolmentDate" type="date" value={editForm.enrolmentDate} onChange={e => setEditForm(f => ({ ...f, enrolmentDate: e.target.value }))} required max={new Date().toISOString().slice(0, 10)} />

            </div>
          </form>
        </Modal>
      )}

      {/* Manage School Modal */}
      {modal === "school" && (
        <Modal title="Manage School Assignment" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">
            Currently assigned: <strong className="text-on-surface">{student.school?.name || "None"}</strong>
          </p>
          <div className="space-y-2 max-h-72 overflow-y-auto mb-4">
            <button
              onClick={() => handleSchoolAssign(null)}
              className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer text-sm font-sans ${!student.schoolId ? "border-primary bg-primary/10 text-primary" : "border-outline-variant hover:bg-surface-container"}`}
            >
              <span className="font-semibold">Unassign (No School)</span>
            </button>
            {schools.map(s => (
              <button
                key={s.id}
                onClick={() => handleSchoolAssign(s.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer text-sm font-sans ${student.schoolId === s.id ? "border-primary bg-primary/10 text-primary" : "border-outline-variant hover:bg-surface-container"}`}
              >
                <span className="font-semibold">{s.name}</span>
                <span className="text-xs text-on-surface-variant ml-2">{s.location}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}

      {/* Assessment Form Modal */}
      {modal === "assessment_form" && (
        <Modal
          title={editingFormId ? "Edit Assessment Form" : "New Assessment Form"}
          onClose={() => { setModal(null); setEditingFormId(null); }}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => { setModal(null); setEditingFormId(null); }} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm">Cancel</ModalActionButton>
              <ModalActionButton type="submit" form={`${idPrefix}-assessment`} disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Saving..." : editingFormId ? "Update" : "Save Assessment"}
              </ModalActionButton>
            </div>
          }
        >
          <form id={`${idPrefix}-assessment`} onSubmit={handleAssessmentFormSave} className="space-y-4">
            {/* Tab navigation */}
            <div className="flex gap-1 border-b border-outline-variant/20 pb-2 overflow-x-auto tabs-mobile-wrap">
              {["basic", "enrollment", "subjects", "fln", "sel"].map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFormTab(tab)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeFormTab === tab ? "bg-primary text-white" : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  {tab === "basic" ? "Basic Info" : tab === "enrollment" ? "Enrollment" : tab === "subjects" ? "Subjects" : tab === "fln" ? "RF" : "SEL"}
                </button>
              ))}
            </div>

            {/* Basic Info Tab */}
            {activeFormTab === "basic" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">Fellow / Manager Name</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold">
                      {user?.fellowName || user?.name || "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">Student Name</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold">
                      {student.name}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">Gender</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold">
                      {student.gender || "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">Age</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold">
                      {student.dob ? `${Math.floor((new Date() - new Date(student.dob)) / 31557600000)} Years` : "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">Class / Grade</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold">
                      {student.grade || "—"}
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">School Name</label>
                    <span className="px-3 py-2 border border-outline-variant rounded-lg bg-surface-container-low text-on-surface text-sm font-semibold break-words">
                      {student.school?.name || "Unassigned"}
                    </span>
                  </div>
                </div>
                <InputField label="Assessment Type" name="assessmentType" value={assessmentFormData.assessmentType}
                  onChange={e => setAssessmentFormData(f => ({ ...f, assessmentType: e.target.value }))}
                  options={["", "BASELINE", "MIDLINE", "ENDLINE"]} required />
                <InputField label="Date" name="date" type="date" value={assessmentFormData.date}
                  onChange={e => setAssessmentFormData(f => ({ ...f, date: e.target.value }))} required />
              </div>
            )}

            {/* Enrollment Tab */}
            {activeFormTab === "enrollment" && (
              <div className="space-y-4">
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-on-surface">Is the child enrolled in School?</label>
                  <div className="flex gap-4">
                    {[true, false].map(val => (
                      <label key={String(val)} className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="isEnrolled" checked={assessmentFormData.isEnrolledInSchool === val}
                          onChange={() => setAssessmentFormData(f => ({ ...f, isEnrolledInSchool: val, reasonNotEnrolled: val ? "" : f.reasonNotEnrolled }))}
                          className="accent-primary" />
                        <span className="text-sm text-on-surface">{val ? "Yes" : "No"}</span>
                      </label>
                    ))}
                  </div>
                </div>
                {assessmentFormData.isEnrolledInSchool === false && (
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">If no, why?</label>
                    <textarea rows="3" value={assessmentFormData.reasonNotEnrolled}
                      onChange={e => setAssessmentFormData(f => ({ ...f, reasonNotEnrolled: e.target.value }))}
                      className="px-3 py-2 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary resize-none" />
                  </div>
                )}
              </div>
            )}

            {/* Subjects Tab */}
            {activeFormTab === "subjects" && (
              <div className="space-y-4">
                {activeSubjectTemplates.length === 0 ? (
                  <p className="text-center py-4 text-on-surface-variant text-xs">No subject templates configured.</p>
                ) : (
                  activeSubjectTemplates.map((st) => {
                    const resp = assessmentFormData.subjectResponses.find(sr => sr.subjectTemplateId === st.id);
                    const options = Array.isArray(st.options) ? st.options : [];
                    return (
                      <InputField key={st.id}
                        label={st.name}
                        name={`subject_${st.id}`}
                        value={resp ? resp.selectedOption : ""}
                        onChange={e => {
                          setAssessmentFormData(f => ({
                            ...f,
                            subjectResponses: f.subjectResponses.map(sr =>
                              sr.subjectTemplateId === st.id ? { ...sr, selectedOption: e.target.value } : sr
                            )
                          }));
                        }}
                        options={["", ...sortSubjectOptions(options)]} />
                    );
                  })
                )}
              </div>
            )}

            {/* RF Tab */}
            {activeFormTab === "fln" && (
              <div className="space-y-6">
                {templates.flnCategories.length === 0 ? (
                  <p className="text-center py-4 text-on-surface-variant text-xs">No RF categories configured.</p>
                ) : (
                  templates.flnCategories.map(cat => {
                    const catScore = (cat.questions || []).reduce((sum, q) =>
                      sum + (parseFloat(assessmentFormData.flnScores[q.id]) || 0), 0);
                    const catMax = (cat.questions || []).reduce((sum, q) => sum + (q.marks || 0), 0);
                    return (
                      <div key={cat.id} className="border border-outline-variant/20 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="font-headline font-bold text-sm text-on-surface">{cat.name}</h4>
                          <span className="text-xs text-on-surface-variant">{catScore}/{catMax}</span>
                        </div>
                        {(cat.questions || []).map(q => (
                          <div key={q.id} className="flex items-center gap-3 py-1.5">
                            <span className="text-xs text-on-surface-variant flex-1">
                              Q{q.order}. {q.questionText}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <input type="number" min="0" max={q.marks}
                                value={assessmentFormData.flnScores[q.id] ?? ""}
                                onChange={e => {
                                  const parsed = parseFloat(e.target.value);
                                  const val = Number.isNaN(parsed) ? "" : Math.min(Math.max(0, parsed), q.marks);
                                  setAssessmentFormData(f => ({
                                    ...f,
                                    flnScores: { ...f.flnScores, [q.id]: val }
                                  }));
                                }}
                                className="w-16 px-2 py-1 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm text-center focus:outline-none focus:border-primary" />
                              <span className="text-xs text-on-surface-variant">/ {q.marks}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })
                )}
                {templates.flnCategories.length > 0 && (
                  <div className="text-right pt-2 border-t border-outline-variant/20">
                    <span className="text-sm font-bold text-on-surface">
                      Total RF: {
                        Object.entries(assessmentFormData.flnScores).reduce((sum, [, v]) => sum + (parseFloat(v) || 0), 0)
                      } / {
                        templates.flnCategories.reduce((sum, cat) =>
                          sum + (cat.questions || []).reduce((s, q) => s + (q.marks || 0), 0), 0)
                      }
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* SEL Tab */}
            {activeFormTab === "sel" && (
              <div className="space-y-3 max-h-[60vh] overflow-y-auto">
                {templates.selQuestions.length === 0 ? (
                  <p className="text-center py-4 text-on-surface-variant text-xs">No SEL questions configured.</p>
                ) : (
                  templates.selQuestions.map(q => {
                    const options = Array.isArray(q.options) ? q.options : [];
                    return (
                      <div key={q.id} className="border-b border-outline-variant/10 pb-3">
                        <label className="text-sm font-medium text-on-surface mb-1.5 block">
                          Q{q.order}. {q.questionText}
                        </label>
                        <select
                          value={assessmentFormData.selAnswers[q.id] || ""}
                          onChange={e => setAssessmentFormData(f => ({
                            ...f,
                            selAnswers: { ...f.selAnswers, [q.id]: e.target.value }
                          }))}
                          className="px-3 py-1.5 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary w-full"
                        >
                          <option value="">Select...</option>
                          {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </div>
                    );
                  })
                )}
              </div>
            )}

          </form>
        </Modal>
      )}

      {modal === "assessment_templates" && (
        <AssessmentTemplatesModal
          token={token}
          onClose={() => setModal(null)}
          onChanged={loadTemplates}
        />
      )}

      {/* Transition Modal */}
      {modal === "transition" && (
        <Modal
          title={editTransitionId ? "Edit Transition" : "Add Transition Record"}
          onClose={() => { setModal(null); setEditTransitionId(null); setTransitionForm({ academicYear: "", month: "", status: "CONTINUING_EDUCATION", description: "", location: "" }); }}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => { setModal(null); setEditTransitionId(null); }} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm">Cancel</ModalActionButton>
              <ModalActionButton type="submit" form={`${idPrefix}-transition`} disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Saving..." : editTransitionId ? "Update" : "Add Transition"}
              </ModalActionButton>
            </div>
          }
        >
          <form id={`${idPrefix}-transition`} onSubmit={handleTransitionSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField label="Academic Year" name="academicYear" value={transitionForm.academicYear} onChange={e => setTransitionForm(f => ({ ...f, academicYear: e.target.value }))} options={["", ...academicYearOptions]} />
              <InputField label="Month" name="month" value={transitionForm.month} onChange={e => setTransitionForm(f => ({ ...f, month: e.target.value }))} options={["", ...academicMonths]} />
            </div>
            <InputField label="Status" name="status" value={transitionForm.status} onChange={e => setTransitionForm(f => ({ ...f, status: e.target.value }))}
              options={["CONTINUING_EDUCATION", "ENROLLED_COLLEGE", "WORKING", "DROPOUT", "OTHER"]} />
            {transitionForm.status === "OTHER" && (
              <InputField label="Describe (Other)" name="description" value={transitionForm.description} onChange={e => setTransitionForm(f => ({ ...f, description: e.target.value }))} />
            )}
            {transitionForm.status !== "OTHER" && (
              <InputField label="Description" name="description" value={transitionForm.description} onChange={e => setTransitionForm(f => ({ ...f, description: e.target.value }))} />
            )}
            <InputField label="Location" name="location" value={transitionForm.location} onChange={e => setTransitionForm(f => ({ ...f, location: e.target.value }))} />
          </form>
        </Modal>
      )}

      {/* Link Parents Modal */}
      {modal === "linkBeneficiary" && (
        <Modal title="Link Parents" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">
            Search and select an existing participant, or add parents&apos; details.
          </p>
          <button
            onClick={() => setModal("addBeneficiary")}
            className="w-full mb-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-primary text-on-primary text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Add Parents Details
          </button>
          <input type="text" placeholder="Search participants..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
            className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-4" />
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {beneficiaries
              .filter(b =>
                b.name?.toLowerCase().includes(searchQ.toLowerCase()) ||
                b.enrolmentId?.toLowerCase().includes(searchQ.toLowerCase()) ||
                b.village?.toLowerCase().includes(searchQ.toLowerCase())
              )
              .map(b => (
                <button key={b.id}
                  onClick={() => handleLinkBeneficiary(b.id)}
                  className="w-full text-left p-3 rounded-lg border border-outline-variant hover:bg-surface-container transition-colors cursor-pointer text-sm font-sans"
                >
                  <span className="font-semibold text-on-surface">{b.name}</span>
                  <span className="text-xs text-on-surface-variant ml-2">{b.enrolmentId}</span>
                  {(b.village || b.district) && (
                    <span className="block mt-0.5 text-xs text-on-surface-variant">
                      {[b.village, b.district].filter(Boolean).join(", ")}
                    </span>
                  )}
                </button>
              ))}
            {beneficiaries.filter(b =>
              b.name?.toLowerCase().includes(searchQ.toLowerCase()) ||
              b.enrolmentId?.toLowerCase().includes(searchQ.toLowerCase()) ||
              b.village?.toLowerCase().includes(searchQ.toLowerCase())
            ).length === 0 && (
              <p className="text-sm text-on-surface-variant text-center py-6">
                No participants found. Use Add Parents Details to create one.
              </p>
            )}
          </div>
        </Modal>
      )}

      {/* Add Parents Details Modal */}
      {modal === "addBeneficiary" && (
        <AddBeneficiaryModal
          studentId={student.id}
          title="Add Parents Details"
          allPrograms={user?.roleName === "FELLOW"}
          onCreated={() => loadStudent()}
          onClose={() => setModal(null)}
        />
      )}

      <ConfirmActionModal
        isOpen={showConfirmMigrate}
        onClose={() => setShowConfirmMigrate(false)}
        onConfirm={handleToggleMigrated}
        title={student.isMigrated ? "Unmark as Migrated" : "Mark as Migrated"}
        message={student.isMigrated ? "Are you sure you want to unmark this student as migrated?" : "Are you sure you want to mark this student as migrated?"}
        confirmText={student.isMigrated ? "Unmark" : "Mark as Migrated"}
        variant="primary"
      />

      <ConfirmDeleteModal
        isOpen={showDeleteStudent}
        onClose={() => setShowDeleteStudent(false)}
        onConfirm={handleDeleteStudent}
        title="Delete Student"
        message={`Are you sure you want to permanently delete ${student.name} and all of their records? This cannot be undone.`}
      />

      <PhotoLightbox src={lightboxPhoto} alt="Student photo" onClose={() => setLightboxPhoto(null)} />

    </div>
  );
}
