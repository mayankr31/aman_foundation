"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { extractMapEmbedUrl, getSafeMapEmbedUrl, isValidMapEmbedUrl } from "@/lib/mapUrl";
import { toMobileInput, toPersonNameInput, digitsOnly } from "@/lib/validation";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";
import { deriveAcademicStatus, getAcademicStatusClass } from "@/lib/academicStatus";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import PhotoLightbox from "@/components/PhotoLightbox";
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import StudentDataView from "@/components/StudentDataView";
import DateInput from "@/components/ui/DateInput";
import { formatRoleLabel, ASSIGNMENT_ROLES } from "@/lib/roles";
import { formatDate } from "@/lib/date";
import { currentSession } from "@/data/assessmentOptions";


function InputField({ label, name, value, onChange, type = "text", required = false, options, error, hint, transform, ...rest }) {
  const inputClasses = `px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${error ? "border-error" : "border-outline-variant"}`;
  const handleChange = (event) => {
    if (!transform) return onChange(event);
    onChange({ target: { name, value: transform(event.target.value) } });
  };
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">{label}{required && <span className="text-error ml-0.5">*</span>}</label>
      {options ? (
        <div className="relative">
          <select name={name} value={value} onChange={handleChange} required={required} aria-invalid={Boolean(error)} className={`${inputClasses} appearance-none pr-9 cursor-pointer`} {...rest}>
            {options.map((o) => {
              const optValue = typeof o === "string" ? o : o.value;
              const optLabel = typeof o === "string" ? o : o.label;
              return <option key={optValue} value={optValue}>{optLabel}</option>;
            })}
          </select>
          <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant pointer-events-none">expand_more</span>
        </div>
      ) : type === "date" ? (
        <DateInput
          name={name}
          value={value}
          onChange={(event) => onChange({ target: { name, value: event.target.value } })}
          required={required}
          aria-invalid={Boolean(error)}
          className={inputClasses}
          {...rest}
        />
      ) : (
        <input type={type} name={name} value={value} onChange={handleChange} required={required} aria-invalid={Boolean(error)} className={inputClasses} {...rest} />
      )}
      {hint && !error && <span className="text-[11px] text-on-surface-variant">{hint}</span>}
      {error && <span className="text-[11px] font-medium text-error">{error}</span>}
    </div>
  );
}

export default function SchoolProfileDetail() {
  const { id } = useParams();
  const router = useRouter();
  const { token, isInitializing, user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const photoInputRef = useRef(null);
  const [school, setSchool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDeleteSchool, setShowDeleteSchool] = useState(false);
  const { pageItems: pagedEnrolledStudents, currentPage: studentsPage, setCurrentPage: setStudentsPage } = usePagination(school?.students || [], 10, { pageParam: "studentsPage" });
  const { pageItems: pagedPrograms, currentPage: programsPage, setCurrentPage: setProgramsPage } = usePagination(school?.programs || [], 2, { pageParam: "programsPage" });
  const [modal, setModal] = useState(null); // 'edit' | 'students' | 'fellows' | 'programs' | 'attendance' | 'managers'

  // For assignment modals
  const [allStudents, setAllStudents] = useState([]);
  const [allFellows, setAllFellows] = useState([]);
  const [allPrograms, setAllPrograms] = useState([]);
  const [allProgramManagers, setAllProgramManagers] = useState([]);
  const [searchQ, setSearchQ] = useState("");

  const [attendanceDate, setAttendanceDate] = useState("");
  const [attendanceSelection, setAttendanceSelection] = useState(new Set());
  const [isEditingAttendance, setIsEditingAttendance] = useState(false);
  const [attendanceReviewMode, setAttendanceReviewMode] = useState(false);
  const [viewOnlyMode, setViewOnlyMode] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [calendarData, setCalendarData] = useState({});

  const [includeLearningAssessment, setIncludeLearningAssessment] = useState(false);
  const [includeHomework, setIncludeHomework] = useState(false);
  const [learningAssessmentMap, setLearningAssessmentMap] = useState({});
  const [homeworkMap, setHomeworkMap] = useState({});

  const [editForm, setEditForm] = useState({});
  const stateOptions = withCurrentOption(
    INDIA_STATES.map((state) => state.name),
    editForm.state
  );
  const districtOptions = withCurrentOption(
    getDistrictsForState(editForm.state),
    editForm.district
  );

  const authHeaders = useCallback(() => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }), [token]);

  const loadSchool = useCallback(async () => {
    try {
      const res = await fetch(`/api/schools/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (json.success) {
        const s = json.data;
        setSchool(s);
        setEditForm({
          name: s.name || "",
          principalName: s.principalName || "",
          udiseCode: s.udiseCode || "",
          email: s.email || "",
          phone: toMobileInput(s.phone || ""),
          addressLine: s.address || "",
          location: s.location || "",
          district: s.district || "",
          state: s.state || "",
          pincode: s.pincode || "",
          mapUrl: s.mapUrl || "",
          totalStudents: s.totalStudents ?? "",
          totalTeachers: s.totalTeachers ?? "",
        });
      }
    } catch (err) { console.error("Failed to load school:", err); }
    finally { setLoading(false); }
  }, [id, token]);

  useEffect(() => {
    if (!isInitializing) {
      loadSchool();
    }
  }, [loadSchool, isInitializing]);

  // Scroll to a section anchor when the page is opened with a #hash deep link.
  useEffect(() => {
    if (!school || typeof window === "undefined") return;
    const hash = window.location.hash;
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const timer = setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    return () => clearTimeout(timer);
  }, [school]);

  // Load relevant lists when modals open
  useEffect(() => {
    if (!modal) return;
    const h = token ? { Authorization: `Bearer ${token}` } : {};
    if (modal === "students") {
      const params = new URLSearchParams({
        assessments: "1",
        session: currentSession(),
      });
      fetch(`/api/students?${params.toString()}`, { headers: h }).then(r => r.json()).then(j => { if (j.success) setAllStudents(j.data); });
    }
    if (modal === "fellows") {
      fetch("/api/fellows", { headers: h }).then(r => r.json()).then(j => { if (j.success) setAllFellows(j.data); });
    }
    if (modal === "programs") {
      fetch("/api/programs", { headers: h }).then(r => r.json()).then(j => { if (j.success) setAllPrograms(j.data); });
    }
    if (modal === "managers") {
      fetch("/api/users?permission=education", { headers: h }).then(r => r.json()).then(j => { if (j.success) setAllProgramManagers(j.data); });
    }
  }, [modal, token]);

  const loadExistingAttendance = useCallback(async (date) => {
    if (!date) return;
    try {
      const res = await fetch(`/api/schools/${id}/attendance?date=${date}`, { headers: authHeaders() });
      const json = await res.json();
      if (json.success && json.data.length > 0) {
        setIsEditingAttendance(true);
        const presentIds = new Set(json.data.filter(d => d.status === "Present" || d.status === "Late" || d.status === "Excused").map(d => d.studentId));
        setAttendanceSelection(presentIds);
        setViewOnlyMode(true);
      } else {
        setIsEditingAttendance(false);
        setAttendanceSelection(new Set(school?.students?.map(s => s.id) || []));
        setViewOnlyMode(false);
      }
      if (json.learningAssessments && json.learningAssessments.length > 0) {
        const laMap = {};
        json.learningAssessments.forEach(a => { laMap[a.studentId] = a.canRead; });
        setLearningAssessmentMap(laMap);
        setIncludeLearningAssessment(true);
      } else {
        setLearningAssessmentMap({});
        setIncludeLearningAssessment(false);
      }
      if (json.homework && json.homework.length > 0) {
        const hwMap = {};
        json.homework.forEach(h => { hwMap[h.studentId] = h.homeworkStatus; });
        setHomeworkMap(hwMap);
        setIncludeHomework(true);
      } else {
        setHomeworkMap({});
        setIncludeHomework(false);
      }
    } catch (err) {
      console.error("Failed to load existing attendance");
    }
  }, [id, authHeaders, school?.students]);

  const loadCalendarData = useCallback(async () => {
    try {
      const res = await fetch(`/api/schools/${id}/attendance?month=${currentMonth}&year=${currentYear}`, { headers: authHeaders() });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success) {
        const dataMap = {};
        json.data.forEach(d => { dataMap[d.date] = d; });
        setCalendarData(dataMap);
      }
    } catch (err) {
      console.error("Failed to load calendar data", err);
    }
  }, [id, currentMonth, currentYear, authHeaders]);

  useEffect(() => {
    if (school) {
      loadCalendarData();
    }
  }, [school, loadCalendarData]);

  useEffect(() => {
    if (modal === "attendance" && attendanceDate && !attendanceReviewMode) {
      loadExistingAttendance(attendanceDate);
    }
  }, [attendanceDate, modal, attendanceReviewMode, loadExistingAttendance]);

  // ─── Handlers ────────────────────────────────────────────────────────────────

  async function handleEditSave(e) {
    e.preventDefault();
    const requiredFields = [
      [editForm.name, "School Name is required."],
      [editForm.principalName, "Principal / Headmaster Name is required."],
      [editForm.udiseCode, "UDISE Code is required."],
      [editForm.phone, "Phone is required."],
      [editForm.addressLine, "Address Line is required."],
      [editForm.location, "Location / City is required."],
      [editForm.district, "District is required."],
      [editForm.state, "State is required."],
      [editForm.pincode, "Pincode is required."],
      [editForm.mapUrl, "Google Maps embed URL is required."],
      [editForm.totalStudents, "Total Students is required."],
      [editForm.totalTeachers, "Total Teachers is required."],
    ];
    for (const [value, message] of requiredFields) {
      if (!String(value || "").trim()) { toast.error(message); return; }
    }
    if (!/^\d{6}$/.test(String(editForm.pincode).trim())) { toast.error("Pincode must be exactly 6 digits."); return; }
    if (!isValidMapEmbedUrl(editForm.mapUrl)) { toast.error("Enter a valid Google Maps embed URL or iframe code."); return; }
    setSaving(true);
    try {
      const payload = {
        name: editForm.name.trim(),
        principalName: editForm.principalName.trim(),
        udiseCode: editForm.udiseCode.trim(),
        email: editForm.email,
        phone: editForm.phone,
        location: editForm.location.trim(),
        address: editForm.addressLine.trim(),
        district: editForm.district.trim(),
        state: editForm.state.trim(),
        pincode: editForm.pincode.trim(),
        mapUrl: extractMapEmbedUrl(editForm.mapUrl),
        totalStudents: editForm.totalStudents,
        totalTeachers: editForm.totalTeachers,
      };
      const res = await fetch(`/api/schools/${id}`, { method: "PATCH", headers: authHeaders(), body: JSON.stringify(payload) });
      const json = await res.json();
      if (json.success) { await loadSchool(); setModal(null); toast.success("Profile saved"); }
      else toast.error(json.error || "Failed to save");
    } finally { setSaving(false); }
  }

  async function handleDeleteSchool() {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/schools/${school?.id || id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete school");
      }
      toast.success("School deleted successfully");
      router.push("/education/schools");
    } catch (err) {
      toast.error(err.message || "Failed to delete school");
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
      const res = await fetch(`/api/schools/${id}/photo`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      });
      const json = await res.json();
      if (json.success) { await loadSchool(); toast.success("School image updated"); }
      else toast.error(json.error || "Failed to upload image");
    } catch (err) {
      console.error("Failed to upload school image:", err);
      toast.error("Error uploading image");
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  async function handleAssignStudent(studentId) {
    await fetch(`/api/schools/${id}/students`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ studentId }) });
    toast.success("Student assigned to school");
    await loadSchool();
  }

  async function handleRemoveStudent(studentId) {
    const confirmed = await confirm({
      title: "Remove Student",
      message: "Remove this student from the school?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    await fetch(`/api/schools/${id}/students`, { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ studentId }) });
    toast.success("Student removed from school");
    await loadSchool();
  }

  async function handleAssignFellow(fellowId) {
    await fetch(`/api/schools/${id}/fellows`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ fellowId }) });
    toast.success("Fellow assigned to school");
    await loadSchool();
  }

  async function handleRemoveFellow(fellowId) {
    const confirmed = await confirm({
      title: "Remove Fellow",
      message: "Remove this fellow from the school?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    await fetch(`/api/schools/${id}/fellows`, { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ fellowId }) });
    toast.success("Fellow removed from school");
    await loadSchool();
  }

  async function handleAssignManager(userId) {
    const res = await fetch(`/api/schools/${id}/program-managers`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ userId }) });
    const json = await res.json();
    if (!json.success) toast.error(json.error || "Failed to assign staff");
    else toast.success("Staff member assigned");
    await loadSchool();
  }

  async function handleRemoveManager(userId) {
    const confirmed = await confirm({
      title: "Remove Staff Member",
      message: "Remove this staff member from the school?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    const res = await fetch(`/api/schools/${id}/program-managers`, { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ userId }) });
    const json = await res.json();
    if (!json.success) toast.error(json.error || "Failed to remove staff");
    await loadSchool();
  }

  async function handleAssignProgram(programId) {
    await fetch(`/api/schools/${id}/programs`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ programId }) });
    toast.success("Program added to school");
    await loadSchool();
  }

  async function handleRemoveProgram(programId) {
    const confirmed = await confirm({
      title: "Remove Program",
      message: "Remove this program from the school?",
      confirmText: "Remove",
      variant: "danger",
    });
    if (!confirmed) return;
    await fetch(`/api/schools/${id}/programs`, { method: "DELETE", headers: authHeaders(), body: JSON.stringify({ programId }) });
    toast.success("Program removed from school");
    await loadSchool();
  }

  function handleReviewAttendance(e) {
    e.preventDefault();
    setAttendanceReviewMode(true);
  }

  async function handleConfirmAttendance() {
    setSaving(true);
    try {
      const studentStatuses = (school?.students || []).map(s => ({
        studentId: s.id,
        status: attendanceSelection.has(s.id) ? "Present" : "Absent"
      }));
      const body = { date: attendanceDate, studentStatuses };
      if (includeLearningAssessment) {
        body.learningAssessments = (school?.students || []).map(s => ({
          studentId: s.id,
          canRead: !!learningAssessmentMap[s.id]
        }));
      }
      if (includeHomework) {
        body.homework = (school?.students || []).map(s => ({
          studentId: s.id,
          status: homeworkMap[s.id] || "NO_HOMEWORK"
        }));
      }
      const res = await fetch(`/api/schools/${id}/attendance`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(body)
      });
      const json = await res.json();
      if (json.success) {
        toast.success(isEditingAttendance ? "Attendance updated successfully!" : "Attendance marked successfully!");
        setModal(null);
        setAttendanceReviewMode(false);
        await loadSchool();
        await loadCalendarData();
      } else {
        toast.error(json.error || "Failed to mark attendance");
      }
    } catch (err) {
      toast.error("An error occurred while marking attendance.");
    } finally {
      setSaving(false);
    }
  }

  if (isInitializing || loading) return (
    <div className="p-8 flex justify-center items-center h-96">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
    </div>
  );
  if (!school) return <div className="p-8 text-center text-on-surface-variant font-medium">School not found</div>;

  const enrolledStudents = school.students || [];
  const assignedFellows = school.fellows || [];
  const assignedPrograms = school.programs || [];
  const assignedManagers = school.programManagers || [];
  const isAdmin = user?.roleName === "ADMIN";
  const isClassAssistant = user?.roleName === "CLASS_ASSISTANT";
  const safeMapUrl = getSafeMapEmbedUrl(school.mapUrl);
  const canManageFellows = isAdmin || ASSIGNMENT_ROLES.includes(user?.roleName);
  const canManageStaff =
    !isClassAssistant &&
    (isAdmin || assignedManagers.some((manager) => manager.userId === user?.id));
  const canEditSchoolProfile = can("education-schools", "WRITE");
  const { totalEnrolled = 0, genderRatio = {} } = school;
  const maleCount = genderRatio.male || 0;
  const femaleCount = genderRatio.female || 0;
  const malePercent = totalEnrolled > 0 ? Math.round((maleCount / totalEnrolled) * 100) : 0;
  const femalePercent = totalEnrolled > 0 ? Math.round((femaleCount / totalEnrolled) * 100) : 0;
  const reachPercent =
    school.totalStudents > 0 ? Math.round((totalEnrolled / school.totalStudents) * 100) : null;

  const schoolStudentIds = new Set(enrolledStudents.map(s => s.id));
  const schoolFellowIds = new Set(assignedFellows.map(f => f.fellowId));
  const schoolProgramIds = new Set(assignedPrograms.map(p => p.programId));
  const schoolManagerIds = new Set(assignedManagers.map(m => m.userId));

  const filteredStudents = allStudents.filter(s => s.name.toLowerCase().includes(searchQ.toLowerCase()) || s.studentId?.includes(searchQ));
  const filteredFellows = allFellows.filter(f => f.name.toLowerCase().includes(searchQ.toLowerCase()));
  const filteredPrograms = allPrograms.filter(p => p.title.toLowerCase().includes(searchQ.toLowerCase()));
  const filteredManagers = allProgramManagers.filter(m => m.id !== user?.id && ((m.name || "").toLowerCase().includes(searchQ.toLowerCase()) || (m.email || "").toLowerCase().includes(searchQ.toLowerCase())));

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
      {/* Back */}
      <Link href="/education/schools" className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit">
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">arrow_back</span>
        <span className="text-[11px] font-bold uppercase tracking-widest font-sans">Back to Schools Directory</span>
      </Link>

      {/* Hero Header */}
      <header className="bg-surface-container-lowest rounded-xl p-5 sm:p-6 shadow-ambient flex flex-col gap-5 relative overflow-hidden group mb-6 border border-surface-container-low">
        <div className="absolute top-0 right-0 w-80 h-80 bg-primary/5 rounded-bl-full blur-3xl -mr-10 -mt-10 transition-transform group-hover:scale-110 duration-700"></div>
        <div className="relative z-10 flex flex-col lg:flex-row gap-6 items-start justify-between">
          <div className="flex min-w-0 flex-1 flex-col md:flex-row gap-6 items-start">
            <div className="relative w-24 h-24 md:w-32 md:h-32 shrink-0">
              {school.img ? (
                <div className="w-full h-full rounded-xl bg-surface-container overflow-hidden border-4 border-surface shadow-md">
                  <img alt="School" className="w-full h-full object-cover cursor-pointer" src={school.img} onClick={() => setLightboxPhoto(school.img)} />
                </div>
              ) : (
                <div className="w-full h-full rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center text-4xl font-bold border-4 border-surface shadow-md">
                  {school.name[0]}
                </div>
              )}
              {canEditSchoolProfile && (
                <label className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow-lg hover:bg-primary-container transition-colors" title={school.img ? "Replace image" : "Upload image"}>
                  <span className="material-symbols-outlined text-[18px]">{uploadingPhoto ? "hourglass_top" : "photo_camera"}</span>
                  <input ref={photoInputRef} type="file" accept="image/*" className="hidden" disabled={uploadingPhoto} onChange={handlePhotoUpload} />
                </label>
              )}
            </div>
            <div className="pt-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h2 className="page-title text-on-surface capitalize break-words">{school.name}</h2>
              </div>
              <p className="text-on-surface-variant font-medium flex items-center gap-2 break-words">
                <span className="material-symbols-outlined text-sm text-primary shrink-0">location_on</span>
                {school.location} • Regional Impact Partner
              </p>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 shrink-0 sm:flex sm:w-auto sm:flex-wrap sm:gap-3 lg:self-start">
            {canEditSchoolProfile && (
              <button onClick={() => setModal("edit")}
                className="justify-center bg-surface-container text-on-surface px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-outline-variant/20">
                <span className="material-symbols-outlined text-[18px] shrink-0">edit</span> Edit Profile
              </button>
            )}
            {isAdmin && (
              <button onClick={() => setShowDeleteSchool(true)} disabled={saving}
                className="justify-center bg-error-container text-on-error-container px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-error/20 disabled:opacity-50">
                <span className="material-symbols-outlined text-[18px] shrink-0">delete</span> Delete School
              </button>
            )}
            <button className="col-span-2 sm:col-span-1 justify-center bg-gradient-to-br from-primary to-primary-container text-white px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-lg shadow-primary/20 hover:opacity-90 transition-opacity flex items-center gap-1.5 sm:gap-2 cursor-pointer">
              <span className="material-symbols-outlined text-[18px] shrink-0">download</span> Export Report
            </button>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-surface-container pt-4 text-sm font-sans sm:gap-x-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Principal</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{school.principalName || "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">UDISE Code</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{school.udiseCode || "—"}</p>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-2 lg:col-span-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Email</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">
              {school.email ? (
                <a href={`mailto:${school.email}`} className="text-primary hover:underline break-all">{school.email}</a>
              ) : "—"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Phone</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{school.phone || "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Total Students</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{school.totalStudents ?? "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Teachers</p>
            <p className="mt-0.5 font-semibold text-on-surface break-words">{school.totalTeachers ?? "—"}</p>
          </div>
          {(school.address || school.district || school.state || school.pincode) && (
            <div className="col-span-2 min-w-0 break-words sm:col-span-2 lg:col-span-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Address</p>
              <p className="mt-0.5 font-semibold text-on-surface break-words">
                {[school.address, school.district, school.state, school.pincode].filter(Boolean).join(", ") || "—"}
              </p>
            </div>
          )}
        </div>
      </header>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">

        {/* Left: Map & Programs */}
        <div className="contents">

          {/* Map */}
          {safeMapUrl && (
            <div className="order-1 bg-surface-container-lowest rounded-xl p-2 shadow-ambient border border-outline-variant/10 lg:col-span-12">
              <div className="relative w-full h-[220px] sm:h-[280px] rounded-lg overflow-hidden bg-surface-container-low">
                <iframe src={safeMapUrl} width="100%" height="100%" style={{ border: 0 }} allowFullScreen="" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="w-full h-full"></iframe>
              </div>
            </div>
          )}

          {/* Programs */}
          <div id="active-programs" className="order-2 flex h-full scroll-mt-24 flex-col rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-ambient sm:p-6 lg:col-span-6 lg:h-[340px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">campaign</span>
                Active Program Participation
              </h3>
              {canEditSchoolProfile && (
              <button onClick={() => { setModal("programs"); setSearchQ(""); }}
                className="bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-semibold hover:bg-primary/20 transition-colors flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">add</span> Manage Programs
              </button>
              )}
            </div>
            {assignedPrograms.length === 0 ? (
              <p className="py-8 text-center text-on-surface-variant font-sans text-sm lg:flex-1">No programs linked. Click "Manage Programs" to add one.</p>
            ) : (
              <>
                <div className="space-y-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                  {pagedPrograms.map(({ program, programId }) => (
                    <div key={programId} className="p-3.5 bg-surface-container-low rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                      <div>
                        <h4 className="font-bold text-on-surface text-sm">{program.title}</h4>
                        <p className="text-xs text-on-surface-variant mt-0.5">{program.description}</p>
                      </div>
                      <div className="flex items-center gap-3 self-end md:self-auto shrink-0 font-sans">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${program.status === "Active" ? "bg-primary-fixed text-on-primary-fixed" : "bg-surface-container text-on-surface-variant"}`}>
                          {program.status}
                        </span>
                        <Link href={`/education/pta/program/${programId}`} className="text-xs text-primary hover:underline font-medium">View</Link>
                        <button onClick={() => handleRemoveProgram(programId)} className="p-1 hover:bg-error-container rounded-full cursor-pointer text-error">
                          <span className="material-symbols-outlined text-[14px]">remove_circle</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {assignedPrograms.length > 2 && (
                  <Pagination
                    compact
                    currentPage={programsPage}
                    totalItems={assignedPrograms.length}
                    itemsPerPage={2}
                    onPageChange={setProgramsPage}
                    className="-mx-4 -mb-4 mt-3 sm:-mx-6 sm:-mb-6"
                  />
                )}
              </>
            )}
          </div>

          {/* Daily Attendance Calendar */}
          <div id="daily-attendance" className="order-4 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-5 shadow-ambient border border-outline-variant/10 lg:col-span-6">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <h3 className="section-title text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">calendar_month</span>
                  Daily Attendance
                </h3>
                {(() => {
                  const todayForAvg = new Date();
                  const isCurrentMonthAvg = todayForAvg.getFullYear() === currentYear && (todayForAvg.getMonth() + 1) === currentMonth;
                  const isFutureMonthAvg = currentYear > todayForAvg.getFullYear() || (currentYear === todayForAvg.getFullYear() && currentMonth > (todayForAvg.getMonth() + 1));
                  
                  if (isFutureMonthAvg) return null;
                  
                  const lastDayToCount = isCurrentMonthAvg ? todayForAvg.getDate() : new Date(currentYear, currentMonth, 0).getDate();
                  let totalPresent = 0;
                  let totalStudents = 0;
                  
                  for (let i = 1; i <= lastDayToCount; i++) {
                    const dStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
                    if (calendarData[dStr]) {
                      totalPresent += calendarData[dStr].present;
                      totalStudents += calendarData[dStr].total;
                    }
                  }
                  
                  const averageAttendance = totalStudents > 0 ? Math.round((totalPresent / totalStudents) * 100) : 0;
                  return (
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                      MTD Avg: {averageAttendance}%
                    </span>
                  );
                })()}
              </div>
              <div className="flex items-center gap-4">
                <button onClick={() => {
                  if (currentMonth === 1) { setCurrentMonth(12); setCurrentYear(currentYear - 1); }
                  else { setCurrentMonth(currentMonth - 1); }
                }} className="p-1 hover:bg-surface-container rounded-full cursor-pointer transition-colors">
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                <span className="font-bold text-on-surface text-sm w-32 text-center">
                  {new Date(currentYear, currentMonth - 1).toLocaleString('default', { month: 'long', year: 'numeric' })}
                </span>
                <button onClick={() => {
                  if (currentMonth === 12) { setCurrentMonth(1); setCurrentYear(currentYear + 1); }
                  else { setCurrentMonth(currentMonth + 1); }
                }} className="p-1 hover:bg-surface-container rounded-full cursor-pointer transition-colors">
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
              </div>
            </div>
            
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                <div key={day} className="text-center text-[10px] sm:text-xs font-bold text-on-surface-variant py-1.5 sm:py-2 uppercase tracking-wider">{day}</div>
              ))}
              {Array.from({ length: new Date(currentYear, currentMonth - 1, 1).getDay() }).map((_, i) => (
                <div key={`empty-${i}`} className="p-1"></div>
              ))}
              {Array.from({ length: new Date(currentYear, currentMonth, 0).getDate() }).map((_, i) => {
                const dateNum = i + 1;
                const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;
                const dayData = calendarData[dateStr];
                
                const today = new Date();
                const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                const isToday = dateStr === todayStr;
                
                return (
                  <button 
                    key={dateNum}
                    onClick={() => { setModal("attendance"); setAttendanceDate(dateStr); setAttendanceSelection(new Set(enrolledStudents.map(s => s.id))); setAttendanceReviewMode(false); setSearchQ(""); setIncludeLearningAssessment(false); setIncludeHomework(false); setLearningAssessmentMap({}); setHomeworkMap({}); }}
                    className={`aspect-square p-1 sm:p-2 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer relative ${dayData ? 'border-primary/30 hover:border-primary/60 bg-surface-container-lowest' : 'border-outline-variant/30 hover:border-outline-variant bg-surface-container-low/20'} ${isToday ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-lowest font-bold !border-primary' : ''}`}
                  >
                    <span className={`text-xs sm:text-sm font-semibold ${isToday ? 'text-primary' : 'text-on-surface'}`}>{dateNum}</span>
                    {dayData && (
                      <span className={`hidden sm:inline text-[10px] font-bold mt-1 px-1.5 py-0.5 rounded-full ${dayData.percentage >= 80 ? 'bg-primary/20 text-primary' : dayData.percentage >= 50 ? 'bg-secondary/20 text-secondary' : 'bg-error/20 text-error'}`}>
                        {dayData.percentage}%
                      </span>
                    )}
                    {dayData && (
                      <span className={`sm:hidden w-1.5 h-1.5 rounded-full mt-0.5 ${dayData.percentage >= 80 ? 'bg-primary' : dayData.percentage >= 50 ? 'bg-secondary' : 'bg-error'}`} />
                    )}
                  </button>
                );
              })}
              </div>
            </div>

          {/* Enrolled Students */}
          <div id="enrolled-students" className="order-4 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-5 shadow-ambient border border-outline-variant/10 lg:col-span-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">groups</span>
                Enrolled Students ({totalEnrolled})
              </h3>
              <div className="flex gap-2">
                {canEditSchoolProfile && (
                <button onClick={() => { setModal("students"); setSearchQ(""); }}
                  className="bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-semibold hover:bg-primary/20 transition-colors flex items-center gap-1.5 cursor-pointer">
                  <span className="material-symbols-outlined text-[16px]">manage_accounts</span> Manage Students
                </button>
                )}
              </div>
            </div>
            {enrolledStudents.length === 0 ? (
              <p className="text-center py-8 text-on-surface-variant font-sans text-sm">No students enrolled. Click "Manage Students" to assign.</p>
            ) : (
              <>
              <div
                className="max-h-[55vh] overflow-auto pr-1"
                data-list-page-param="studentsPage"
                data-list-detail-prefix="/education/students/"
              >
                <table className="mobile-card-table w-full min-w-[620px] table-fixed text-left font-sans text-sm">
                  <thead>
                    <tr className="border-b border-surface-container text-on-surface-variant font-semibold">
                      <th className="w-[24%] py-2 px-2">Name</th>
                      <th className="w-[16%] py-2 px-2">Student ID</th>
                      <th className="w-[14%] py-2 px-2">Grade</th>
                      <th className="w-[14%] py-2 px-2">Status</th>
                      <th className="w-[12%] py-2 px-2">Risk</th>
                      <th className="w-[20%] py-2 px-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEnrolledStudents.map(s => (
                      <tr
                        key={s.id}
                        data-list-item-key={s.id}
                        onClick={() => router.push(`/education/students/${s.id}`)}
                        className="border-b border-surface-container last:border-none hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                      >
                        <td data-label="" className="py-2 px-2">
                          <Link href={`/education/students/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline break-words">{s.name}</Link>
                        </td>
                        <td data-label="Student ID" className="py-2 px-2 text-on-surface-variant break-words">{s.studentId}</td>
                        <td data-label="Grade" className="py-2 px-2 text-on-surface-variant">{s.grade}</td>
                        <td data-label="Status" className="py-2 px-2">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase ${getAcademicStatusClass(deriveAcademicStatus(s.attendance))}`}>
                            {deriveAcademicStatus(s.attendance)}
                          </span>
                        </td>
                        <td data-label="Risk" className="py-2 px-2">
                          {(() => {
                            const att = s.attendance || 0;
                            let risk = "Low";
                            let color = "bg-primary/10 text-primary";
                            if (att < 35) { risk = "High"; color = "bg-error/10 text-error"; }
                            else if (att < 60) { risk = "Med"; color = "bg-yellow-500/10 text-yellow-600"; }
                            return <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${color}`}>{risk}</span>;
                          })()}
                        </td>
                        <td data-label="Actions" className="py-2 px-2 text-right">
                          <button onClick={(e) => { e.stopPropagation(); handleRemoveStudent(s.id); }} className="text-error hover:underline text-xs font-medium cursor-pointer">Remove</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination compact currentPage={studentsPage} totalItems={enrolledStudents.length} itemsPerPage={10} onPageChange={setStudentsPage} />
              </>
            )}
          </div>
        </div>

        {/* Right: Metrics, Fellows */}
        <div className="contents">

          {/* School Metrics */}
          <div id="metrics" className="order-2 flex h-full scroll-mt-24 flex-col rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-ambient sm:p-5 lg:col-span-6 lg:h-[340px]">
            <h3 className="section-title text-on-surface mb-3">School Metrics</h3>
            <div className="space-y-0 font-sans text-sm">
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">Aman Students</span>
                <span className="font-bold text-on-surface">{totalEnrolled} Students</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">School Students</span>
                <span className="font-bold text-on-surface">{school.totalStudents ?? "—"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">Total Teachers</span>
                <span className="font-bold text-on-surface">{school.totalTeachers ?? "—"}</span>
              </div>
              {reachPercent !== null && (
                <div className="flex justify-between py-1.5 border-b border-surface-container">
                  <span className="text-on-surface-variant font-medium">Aman Reach</span>
                  <span className="font-bold text-primary">{reachPercent}%</span>
                </div>
              )}
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">Active Fellows</span>
                <span className="font-bold text-primary">{assignedFellows.length}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">Active Programs</span>
                <span className="font-bold text-primary">{assignedPrograms.length}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-surface-container">
                <span className="text-on-surface-variant font-medium">At Risk ({enrolledStudents.filter(s => (s.attendance || 0) < 35).length})</span>
                <span className="font-bold text-error">{enrolledStudents.filter(s => (s.attendance || 0) < 35).length} Students</span>
              </div>
            </div>
          </div>

          {/* Gender Ratio */}
          <div id="gender-ratio" className="order-3 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10 lg:col-span-4">
            <h3 className="section-title text-on-surface mb-4">Gender Ratio</h3>
            {totalEnrolled === 0 ? (
              <p className="text-sm text-on-surface-variant text-center py-4">No students enrolled yet.</p>
            ) : (
              <div className="space-y-4 font-sans text-sm">
                <div>
                  <div className="flex justify-between mb-1.5 font-medium">
                    <span className="text-primary">Male</span>
                    <span className="text-on-surface">{maleCount} ({malePercent}%)</span>
                  </div>
                  <div className="w-full bg-surface-container-low h-3 rounded-full overflow-hidden">
                    <div className="bg-primary h-full rounded-full" style={{ width: `${malePercent}%` }}></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1.5 font-medium">
                    <span className="text-secondary">Female</span>
                    <span className="text-on-surface">{femaleCount} ({femalePercent}%)</span>
                  </div>
                  <div className="w-full bg-surface-container-low h-3 rounded-full overflow-hidden">
                    <div className="bg-secondary h-full rounded-full" style={{ width: `${femalePercent}%` }}></div>
                  </div>
                </div>
                {genderRatio.other > 0 && (
                  <div>
                    <div className="flex justify-between mb-1.5 font-medium">
                      <span className="text-tertiary">Other</span>
                      <span className="text-on-surface">{genderRatio.other} ({100 - malePercent - femalePercent}%)</span>
                    </div>
                    <div className="w-full bg-surface-container-low h-3 rounded-full overflow-hidden">
                      <div className="bg-tertiary h-full rounded-full" style={{ width: `${100 - malePercent - femalePercent}%` }}></div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Assigned Fellows */}
          <div id="assigned-fellows" className="order-3 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10 lg:col-span-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">people</span>
                Fellows ({assignedFellows.length})
              </h3>
              {canManageFellows && (
                <button onClick={() => { setModal("fellows"); setSearchQ(""); }}
                  className="bg-primary/10 text-primary p-1.5 rounded-full text-sm hover:bg-primary/20 transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                </button>
              )}
            </div>
            {assignedFellows.length === 0 ? (
              <p className="text-sm text-on-surface-variant text-center py-4">No fellows assigned yet.</p>
            ) : (
              <div className="space-y-3">
                {assignedFellows.map(fs => (
                  <div key={fs.id} className="flex items-center justify-between gap-2 py-2 border-b border-surface-container last:border-none font-sans text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-bold shrink-0">
                        {fs.fellow?.name?.[0]?.toUpperCase() || "?"}
                      </div>
                      <div className="min-w-0">
                        <Link href={`/education/fellows/${fs.fellowId}`} className="font-semibold text-primary hover:underline text-sm">
                          {fs.fellow?.name || "—"}
                        </Link>
                        <p className="text-xs text-on-surface-variant truncate max-w-[180px]">{fs.fellow?.email || ""}</p>
                      </div>
                    </div>
                    {canManageFellows && (
                      <button onClick={() => handleRemoveFellow(fs.fellowId)} className="p-1 hover:bg-error-container rounded-full cursor-pointer text-error shrink-0">
                        <span className="material-symbols-outlined text-[14px]">remove_circle</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned Staff */}
          <div id="assigned-staff" className="order-3 scroll-mt-24 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10 lg:col-span-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="section-title text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">supervisor_account</span>
                Assigned Staff ({assignedManagers.length})
              </h3>
              {canManageStaff && (
                <button onClick={() => { setModal("managers"); setSearchQ(""); }}
                  className="bg-primary/10 text-primary p-1.5 rounded-full text-sm hover:bg-primary/20 transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                </button>
              )}
            </div>
            {assignedManagers.length === 0 ? (
              <p className="text-sm text-on-surface-variant text-center py-4">No staff assigned yet.</p>
            ) : (
              <div className="space-y-3">
                {assignedManagers.map(pm => (
                  <div key={pm.id} className="flex items-center justify-between gap-2 py-2 border-b border-surface-container last:border-none font-sans text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center text-xs font-bold shrink-0">
                        {pm.user?.name?.[0]?.toUpperCase() || "?"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-on-surface text-sm truncate">{pm.user?.name || "—"}</p>
                        <p className="text-xs text-on-surface-variant truncate max-w-[180px]">{pm.user?.email || ""}</p>
                        {pm.user?.role?.name && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-wide">
                            {formatRoleLabel(pm.user.role)}
                          </span>
                        )}
                      </div>
                    </div>
                    {canManageStaff && (
                      <button onClick={() => handleRemoveManager(pm.userId)} className="p-1 hover:bg-error-container rounded-full cursor-pointer text-error">
                        <span className="material-symbols-outlined text-[14px]">remove_circle</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Student Data */}
      <div
        id="student-data"
        className="scroll-mt-24 mt-8 bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10"
      >
        <StudentDataView
          schoolId={school.id}
          schoolName={school.name}
          token={token}
          source="school"
          canEditNotes={canEditSchoolProfile}
        />
      </div>

      {/* ─── MODALS ──────────────────────────────────────────────────────────────── */}

      {/* Mark Attendance Modal */}
      {modal === "attendance" && (
        <Modal
          title={viewOnlyMode ? "Review Marked Attendance" : (isEditingAttendance ? "Edit Attendance" : "Bulk Mark Attendance")}
          onClose={() => { setModal(null); setAttendanceReviewMode(false); setViewOnlyMode(false); setIncludeLearningAssessment(false); setIncludeHomework(false); setLearningAssessmentMap({}); setHomeworkMap({}); }}
          footer={viewOnlyMode ? undefined : attendanceReviewMode ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" disabled={saving} onClick={() => setAttendanceReviewMode(false)} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm disabled:opacity-50">Back</ModalActionButton>
              {canEditSchoolProfile && (
                <ModalActionButton type="button" disabled={saving} onClick={handleConfirmAttendance} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                  {saving ? "Saving..." : (isEditingAttendance ? "Update Attendance" : "Mark Attendance")}
                </ModalActionButton>
              )}
            </div>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => { setModal(null); setAttendanceReviewMode(false); }} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm">Cancel</ModalActionButton>
              <ModalActionButton type="button" disabled={!attendanceDate} onClick={handleReviewAttendance} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                Review Attendance
              </ModalActionButton>
            </div>
          )}
        >
          {viewOnlyMode ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4 border-b border-outline-variant/20 pb-4">
                <h4 className="font-bold text-lg text-on-surface">Date: {formatDate(attendanceDate)}</h4>
                <button type="button" onClick={() => setViewOnlyMode(false)} className="px-3 py-1.5 rounded-full bg-primary/10 text-primary font-semibold hover:bg-primary/20 transition-colors cursor-pointer text-sm">
                  Edit Attendance
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-primary mb-2 border-b border-outline-variant/20 pb-2">Present ({attendanceSelection.size})</h5>
                  <ul className="text-sm space-y-1 max-h-64 overflow-y-auto pl-4 list-disc text-on-surface-variant">
                    {enrolledStudents.filter(s => attendanceSelection.has(s.id)).map(s => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-error mb-2 border-b border-outline-variant/20 pb-2">Absent ({enrolledStudents.length - attendanceSelection.size})</h5>
                  <ul className="text-sm space-y-1 max-h-64 overflow-y-auto pl-4 list-disc text-on-surface-variant">
                    {enrolledStudents.filter(s => !attendanceSelection.has(s.id)).map(s => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
              </div>
              {includeLearningAssessment && Object.keys(learningAssessmentMap).length > 0 && (
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-secondary mb-2 border-b border-outline-variant/20 pb-2">Learning Assessment &mdash; Can Read</h5>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                    {enrolledStudents.map(s => (
                      <div key={s.id} className="text-sm flex items-center gap-2">
                        <span className={learningAssessmentMap[s.id] ? "text-primary font-bold" : "text-on-surface-variant"}>{learningAssessmentMap[s.id] ? "✓" : "✗"}</span>
                        <span className="text-on-surface-variant truncate">{s.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {includeHomework && Object.keys(homeworkMap).length > 0 && (
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-secondary mb-2 border-b border-outline-variant/20 pb-2">Homework Status</h5>
                  <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                    {enrolledStudents.map(s => {
                      const hw = homeworkMap[s.id];
                      const color = hw === "DONE" ? "text-primary" : hw === "NOT_DONE" ? "text-error" : "text-on-surface-variant";
                      const label = hw === "DONE" ? "Done" : hw === "NOT_DONE" ? "Not Done" : "No HW";
                      return (
                        <div key={s.id} className="text-xs flex items-center gap-1">
                          <span className={`font-semibold ${color}`}>{label}</span>
                          <span className="text-on-surface-variant truncate">{s.name}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex justify-end pt-4 mt-4 border-t border-outline-variant/20">
                <button type="button" onClick={() => { setModal(null); setViewOnlyMode(false); }} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm font-semibold">Close</button>
              </div>
            </div>
          ) : !attendanceReviewMode ? (
            <div className="space-y-4">
              <div className="flex gap-4 items-center">
                <InputField label="Attendance Date" name="date" type="date" value={attendanceDate} onChange={e => setAttendanceDate(e.target.value)} required />
              </div>
              <p className="text-sm text-on-surface-variant mb-4">All students are marked present by default. Uncheck the students who are absent.</p>
              <input type="text" placeholder="Search enrolled students..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
                className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-2" />
              
              <div className="flex items-center gap-2 mb-2 text-sm">
                <button type="button" className="text-primary font-medium hover:underline cursor-pointer" onClick={() => setAttendanceSelection(new Set(enrolledStudents.map(s => s.id)))}>Mark All Present</button>
                <span className="text-on-surface-variant">|</span>
                <button type="button" className="text-primary font-medium hover:underline cursor-pointer" onClick={() => setAttendanceSelection(new Set())}>Mark All Absent</button>
                <span className="ml-auto font-bold text-on-surface">{attendanceSelection.size} present / {enrolledStudents.length - attendanceSelection.size} absent</span>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto mb-4 border border-outline-variant/30 rounded-lg p-2">
                {enrolledStudents.filter(s => s.name.toLowerCase().includes(searchQ.toLowerCase()) || s.studentId?.includes(searchQ)).map(s => (
                  <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-surface-container rounded-lg cursor-pointer transition-colors">
                    <input type="checkbox" checked={attendanceSelection.has(s.id)} onChange={(e) => {
                      const newSet = new Set(attendanceSelection);
                      if (e.target.checked) newSet.add(s.id);
                      else newSet.delete(s.id);
                      setAttendanceSelection(newSet);
                    }} className="w-4 h-4 text-primary focus:ring-primary border-outline-variant rounded" />
                    <div>
                      <p className="font-semibold text-on-surface text-sm">{s.name}</p>
                      <p className="text-xs text-on-surface-variant">{s.studentId} • Grade {s.grade}</p>
                    </div>
                  </label>
                ))}
              </div>

              {/* Learning Assessment Toggle */}
              <div className="border border-outline-variant/30 rounded-lg p-4">
                <label className="flex items-center gap-2 cursor-pointer mb-3">
                  <input type="checkbox" checked={includeLearningAssessment} onChange={(e) => {
                    setIncludeLearningAssessment(e.target.checked);
                    if (!e.target.checked) setLearningAssessmentMap({});
                  }} className="w-4 h-4 text-secondary focus:ring-secondary border-outline-variant rounded" />
                  <span className="text-sm font-semibold text-on-surface">Mark Learning Assessment</span>
                  <span className="text-xs text-on-surface-variant">— "Was the student able to read?"</span>
                </label>
                {includeLearningAssessment && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 mb-2 text-xs">
                      <button type="button" className="text-primary font-medium hover:underline cursor-pointer" onClick={() => {
                        const map = {};
                        enrolledStudents.forEach(s => { map[s.id] = true; });
                        setLearningAssessmentMap(map);
                      }}>Mark All: Can Read</button>
                      <span className="text-on-surface-variant">|</span>
                      <button type="button" className="text-error font-medium hover:underline cursor-pointer" onClick={() => {
                        const map = {};
                        enrolledStudents.forEach(s => { map[s.id] = false; });
                        setLearningAssessmentMap(map);
                      }}>Mark All: Cannot Read</button>
                      <span className="ml-auto text-on-surface-variant">
                        {Object.values(learningAssessmentMap).filter(v => v === true).length} can read
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {enrolledStudents.map(s => (
                        <label key={s.id} className="flex items-center gap-2 text-xs p-1.5 hover:bg-surface-container rounded cursor-pointer">
                          <input type="checkbox" checked={!!learningAssessmentMap[s.id]} onChange={(e) => {
                            const map = { ...learningAssessmentMap };
                            map[s.id] = e.target.checked;
                            setLearningAssessmentMap(map);
                          }} className="w-3.5 h-3.5 text-secondary focus:ring-secondary border-outline-variant rounded" />
                          <span className="truncate text-on-surface-variant">{s.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Homework Toggle */}
              <div className="border border-outline-variant/30 rounded-lg p-4">
                <label className="flex items-center gap-2 cursor-pointer mb-3">
                  <input type="checkbox" checked={includeHomework} onChange={(e) => {
                    setIncludeHomework(e.target.checked);
                    if (!e.target.checked) setHomeworkMap({});
                  }} className="w-4 h-4 text-secondary focus:ring-secondary border-outline-variant rounded" />
                  <span className="text-sm font-semibold text-on-surface">Mark Homework</span>
                </label>
                {includeHomework && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 mb-2 text-xs">
                      <button type="button" className="text-primary font-medium hover:underline cursor-pointer" onClick={() => {
                        const map = { ...homeworkMap };
                        enrolledStudents.forEach(s => { map[s.id] = "DONE"; });
                        setHomeworkMap(map);
                      }}>All: Done</button>
                      <span className="text-on-surface-variant">|</span>
                      <button type="button" className="text-error font-medium hover:underline cursor-pointer" onClick={() => {
                        const map = { ...homeworkMap };
                        enrolledStudents.forEach(s => { map[s.id] = "NOT_DONE"; });
                        setHomeworkMap(map);
                      }}>All: Not Done</button>
                      <span className="text-on-surface-variant">|</span>
                      <button type="button" className="text-on-surface-variant font-medium hover:underline cursor-pointer" onClick={() => {
                        const map = { ...homeworkMap };
                        enrolledStudents.forEach(s => { map[s.id] = "NO_HOMEWORK"; });
                        setHomeworkMap(map);
                      }}>All: No Homework</button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {enrolledStudents.map(s => {
                        const hw = homeworkMap[s.id] || "NO_HOMEWORK";
                        return (
                          <div key={s.id} className="flex items-center gap-2 text-xs p-1.5">
                            <select value={hw} onChange={(e) => {
                              const map = { ...homeworkMap };
                              map[s.id] = e.target.value;
                              setHomeworkMap(map);
                            }} className="text-xs border border-outline-variant rounded px-1 py-0.5 bg-surface text-on-surface focus:outline-none focus:border-primary w-20">
                              <option value="NO_HOMEWORK">No HW</option>
                              <option value="DONE">Done</option>
                              <option value="NOT_DONE">Not Done</option>
                            </select>
                            <span className="truncate text-on-surface-variant">{s.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="space-y-4">
              <h4 className="font-bold text-lg text-on-surface mb-2">Review Attendance - {formatDate(attendanceDate)}</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="border border-outline-variant/30 rounded-lg p-3">
                  <h5 className="font-bold text-primary mb-2 border-b border-outline-variant/20 pb-2">Present ({attendanceSelection.size})</h5>
                  <ul className="text-sm space-y-1 max-h-48 overflow-y-auto pl-4 list-disc text-on-surface-variant">
                    {enrolledStudents.filter(s => attendanceSelection.has(s.id)).map(s => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
                <div className="border border-outline-variant/30 rounded-lg p-3">
                  <h5 className="font-bold text-error mb-2 border-b border-outline-variant/20 pb-2">Absent ({enrolledStudents.length - attendanceSelection.size})</h5>
                  <ul className="text-sm space-y-1 max-h-48 overflow-y-auto pl-4 list-disc text-on-surface-variant">
                    {enrolledStudents.filter(s => !attendanceSelection.has(s.id)).map(s => (
                      <li key={s.id}>{s.name}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {includeLearningAssessment && (
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-secondary mb-2 border-b border-outline-variant/20 pb-2">Learning Assessment</h5>
                  <p className="text-sm text-on-surface-variant">
                    Can Read: {Object.values(learningAssessmentMap).filter(v => v === true).length} of {enrolledStudents.length} students
                    &middot; Cannot Read: {Object.values(learningAssessmentMap).filter(v => v === false).length} of {enrolledStudents.length}
                  </p>
                </div>
              )}

              {includeHomework && (
                <div className="border border-outline-variant/30 rounded-lg p-3 bg-surface-container-low">
                  <h5 className="font-bold text-secondary mb-2 border-b border-outline-variant/20 pb-2">Homework</h5>
                  <p className="text-sm text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
                    <span>Done: {Object.values(homeworkMap).filter(v => v === "DONE").length}</span>
                    <span>Not Done: {Object.values(homeworkMap).filter(v => v === "NOT_DONE").length}</span>
                    <span>No Homework: {Object.values(homeworkMap).filter(v => v === "NO_HOMEWORK").length}</span>
                  </p>
                </div>
              )}

            </div>
          )}
        </Modal>
      )}

      {/* Edit School Profile */}
      {modal === "edit" && (
        <Modal
          title="Edit School Profile"
          subtitle="Principal name, UDISE code and location are required."
          onClose={() => setModal(null)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setModal(null)} disabled={saving} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm disabled:opacity-50">Close</ModalActionButton>
              <ModalActionButton type="submit" form="edit-school-form" disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Saving..." : "Save Changes"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="edit-school-form" onSubmit={handleEditSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField label="School Name" name="name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required />
              <InputField label="Principal / Headmaster Name" name="principalName" value={editForm.principalName} onChange={e => setEditForm(f => ({ ...f, principalName: e.target.value }))} transform={toPersonNameInput} maxLength={60} required />
              <InputField label="UDISE Code" name="udiseCode" value={editForm.udiseCode} onChange={e => setEditForm(f => ({ ...f, udiseCode: e.target.value }))} inputMode="numeric" maxLength={11} transform={digitsOnly} hint="11-digit UDISE code." required />
              <InputField label="Email" name="email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} autoComplete="email" />
              <InputField label="Phone" name="phone" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." required />
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <InputField label="Address Line" name="addressLine" value={editForm.addressLine} onChange={e => setEditForm(f => ({ ...f, addressLine: e.target.value }))} placeholder="House / street / village" maxLength={160} required />
                </div>
                <InputField label="City / Location" name="location" value={editForm.location} onChange={e => setEditForm(f => ({ ...f, location: e.target.value }))} required />
                <InputField
                  label="State"
                  name="state"
                  value={editForm.state}
                  onChange={e => setEditForm(f => ({ ...f, state: e.target.value, district: "" }))}
                  options={[{ value: "", label: "Select state" }, ...stateOptions]}
                  required
                />
                <InputField
                  label="District"
                  name="district"
                  value={editForm.district}
                  onChange={e => setEditForm(f => ({ ...f, district: e.target.value }))}
                  options={[{ value: "", label: editForm.state ? "Select district" : "Select state first" }, ...districtOptions]}
                  required
                />
                <InputField label="Pincode" name="pincode" value={editForm.pincode} onChange={e => setEditForm(f => ({ ...f, pincode: e.target.value }))} inputMode="numeric" maxLength={6} transform={digitsOnly} pattern="[0-9]{6}" title="Enter exactly 6 digits." hint="6 digits." required />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Google Maps Embed URL or iframe code
                <span className="text-error ml-0.5">*</span>
              </label>
              <input
                value={editForm.mapUrl}
                onChange={e => setEditForm(f => ({ ...f, mapUrl: extractMapEmbedUrl(e.target.value) }))}
                required
                placeholder='Paste the embed URL, or the full <iframe src="..."> code'
                className={`px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${editForm.mapUrl && !isValidMapEmbedUrl(editForm.mapUrl) ? "border-error" : "border-outline-variant"}`}
              />
              <p className="text-[11px] text-on-surface-variant">
                In Google Maps, click Share &rarr; Embed a map, copy the iframe, and paste it here. The URL is extracted automatically.
              </p>
              {editForm.mapUrl && !isValidMapEmbedUrl(editForm.mapUrl) && (
                <p className="text-[11px] font-medium text-error">Only valid Google Maps embed URLs will be shown on the school page.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField label="Total Students (School)" name="totalStudents" value={editForm.totalStudents} onChange={e => setEditForm(f => ({ ...f, totalStudents: e.target.value }))} inputMode="numeric" maxLength={6} transform={digitsOnly} hint={`Full school strength. Aman Foundation currently works with ${totalEnrolled} students here.`} required />
              <InputField label="Total Teachers" name="totalTeachers" value={editForm.totalTeachers} onChange={e => setEditForm(f => ({ ...f, totalTeachers: e.target.value }))} inputMode="numeric" maxLength={5} transform={digitsOnly} required />
            </div>
          </form>
        </Modal>
      )}

      {/* Manage Students */}
      {modal === "students" && (
        <Modal title="Manage Students" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">Assign or remove students from this school. Unassigned students are highlighted.</p>
          <input type="text" placeholder="Search students..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
            className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-4" />
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredStudents.map(s => {
              const isAssigned = schoolStudentIds.has(s.id);
              return (
                <div key={s.id} className={`flex flex-col gap-3 p-3 rounded-lg border transition-colors sm:flex-row sm:items-center sm:justify-between ${isAssigned ? "border-primary/30 bg-primary/5" : "border-outline-variant hover:bg-surface-container"}`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-on-surface text-sm">{s.name}</p>
                    <p className="text-xs text-on-surface-variant">{s.studentId} • {s.grade} • {s.schoolId ? (isAssigned ? "This School" : "Other School") : "Unassigned"}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-on-surface-variant">
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                        Baseline:{" "}
                        {s.assessmentSummary?.phases?.BASELINE
                          ? [
                              s.assessmentSummary.phases.BASELINE.level,
                              s.assessmentSummary.phases.BASELINE.scorePercent != null
                                ? `${s.assessmentSummary.phases.BASELINE.scorePercent}%`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : "Not assessed"}
                      </span>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary font-semibold">
                        Current: {s.assessmentSummary?.currentLevel?.level || "—"}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => isAssigned ? handleRemoveStudent(s.id) : handleAssignStudent(s.id)}
                    className={`w-full self-stretch rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors sm:w-auto sm:self-auto ${isAssigned ? "bg-error-container text-on-error-container hover:bg-error/20" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
                  >
                    {isAssigned ? "Remove" : "Assign"}
                  </button>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Manage Fellows */}
      {modal === "fellows" && (
        <Modal title="Manage Fellows" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">Assign or remove fellows from this school. A fellow can be in multiple schools.</p>
          <input type="text" placeholder="Search fellows..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
            className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-4" />
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredFellows.map(f => {
              const isAssigned = schoolFellowIds.has(f.id);
              return (
                <div key={f.id} className={`flex flex-col gap-2 p-3 rounded-lg border transition-colors sm:flex-row sm:items-center sm:justify-between ${isAssigned ? "border-primary/30 bg-primary/5" : "border-outline-variant hover:bg-surface-container"}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-bold shrink-0">
                      {f.name[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-on-surface text-sm break-words">{f.name}</p>
                      <p className="text-xs text-on-surface-variant break-all">{f.email || "—"}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => isAssigned ? handleRemoveFellow(f.id) : handleAssignFellow(f.id)}
                    className={`w-full rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors sm:w-auto shrink-0 ${isAssigned ? "bg-error-container text-on-error-container hover:bg-error/20" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
                  >
                    {isAssigned ? "Remove" : "Assign"}
                  </button>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Manage Programs */}
      {modal === "programs" && (
        <Modal title="Manage Programs" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">Assign or remove programs from this school.</p>
          <input type="text" placeholder="Search programs..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
            className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-4" />
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredPrograms.map(p => {
              const isAssigned = schoolProgramIds.has(p.id);
              return (
                <div key={p.id} className={`flex flex-col gap-2 p-3 rounded-lg border transition-colors sm:flex-row sm:items-center sm:justify-between ${isAssigned ? "border-primary/30 bg-primary/5" : "border-outline-variant hover:bg-surface-container"}`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-on-surface text-sm break-words">{p.title}</p>
                    <p className="text-xs text-on-surface-variant">{p.status} • {p.duration || "—"}</p>
                  </div>
                  <button
                    onClick={() => isAssigned ? handleRemoveProgram(p.id) : handleAssignProgram(p.id)}
                    className={`w-full rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors sm:w-auto shrink-0 ${isAssigned ? "bg-error-container text-on-error-container hover:bg-error/20" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
                  >
                    {isAssigned ? "Remove" : "Assign"}
                  </button>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Manage Assigned Staff */}
      {modal === "managers" && (
        <Modal title="Manage Assigned Staff" onClose={() => setModal(null)}>
          <p className="text-sm text-on-surface-variant mb-4">Assign or remove staff for this school. Assigned staff can manage the fellows and students of this school.</p>
          <input type="text" placeholder="Search staff..." value={searchQ} onChange={e => setSearchQ(e.target.value)}
            className="w-full px-4 py-2 border border-outline-variant rounded-lg bg-surface text-sm text-on-surface focus:outline-none focus:border-primary mb-4" />
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredManagers.length === 0 && (
              <p className="text-sm text-on-surface-variant text-center py-4">No staff accounts found.</p>
            )}
            {filteredManagers.map(m => {
              const isAssigned = schoolManagerIds.has(m.id);
              return (
                <div key={m.id} className={`flex flex-col gap-2 p-3 rounded-lg border transition-colors sm:flex-row sm:items-center sm:justify-between ${isAssigned ? "border-primary/30 bg-primary/5" : "border-outline-variant hover:bg-surface-container"}`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-on-surface text-sm break-words">{m.name}</p>
                    <p className="text-xs text-on-surface-variant break-all">{m.email}</p>
                    {m.role?.name && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-wide">
                        {formatRoleLabel(m.role)}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => isAssigned ? handleRemoveManager(m.id) : handleAssignManager(m.id)}
                    className={`w-full rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors sm:w-auto shrink-0 ${isAssigned ? "bg-error-container text-on-error-container hover:bg-error/20" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
                  >
                    {isAssigned ? "Remove" : "Assign"}
                  </button>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      <ConfirmDeleteModal
        isOpen={showDeleteSchool}
        onClose={() => setShowDeleteSchool(false)}
        onConfirm={handleDeleteSchool}
        title="Delete School"
        message={`Are you sure you want to permanently delete ${school.name}? Students and fellows will be unassigned from this school. This cannot be undone.`}
      />

      <PhotoLightbox src={lightboxPhoto} alt="School photo" onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
