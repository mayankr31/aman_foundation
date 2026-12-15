"use client";

import Link from "next/link";
import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { deriveAcademicStatus, getAcademicStatusClass, PERFORMANCE_FILTERS } from "@/lib/academicStatus";
import { formatDate } from "@/lib/date";
import { toMobileInput, toPersonNameInput, toAadhaarInput } from "@/lib/validation";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";
import DateInput from "@/components/ui/DateInput";
import Avatar from "@/components/ui/Avatar";
import SearchableSelect from "@/components/ui/SearchableSelect";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import { currentSession, recentSessions } from "@/data/assessmentOptions";
import StudentGrowthChart from "@/components/StudentGrowthChart";
import StudentLearningProgressCell from "@/components/StudentLearningProgressCell";
import OrgLearningLevelsPanel from "@/components/OrgLearningLevelsPanel";
import { displayLevel } from "@/lib/assessmentLevels";

const EMPTY_STUDENT_FORM = {
  name: "",
  centreId: "",
  fellowId: "",
  dob: "",
  gender: "",
  grade: "Grade 1",
  gradeGroup: "Primary",
  state: "",
  district: "",
  block: "",
  village: "",
  landmark: "",
  aadharNumber: "",
  primaryLanguage: "",
  email: "",
  guardianName: "",
  guardianPhone: "",
  guardianRelation: "",
  fatherName: "",
  fatherMobile: "",
  motherName: "",
  motherMobile: "",
  enrolmentDate: "",
};

const GRADE_GROUP_ORDER = ["Primary", "Middle", "Secondary", "Senior Secondary"];

function normalizeGradeGroup(value) {
  const base = (value || "").split(" (")[0].trim();
  return base === "High" ? "Secondary" : base;
}

function FormField({ label, name, value, onChange, type = "text", required = false, placeholder, options, disabled = false, error, hint, transform, ...rest }) {
  const inputClasses =
    `w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary bg-transparent text-on-surface disabled:opacity-50 ${error ? "border-error" : "border-outline-variant"}`;
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">{label}{required && <span className="text-error ml-0.5">*</span>}</label>
      {options ? (
        <select name={name} value={value} onChange={(e) => onChange(name, e.target.value)} required={required} disabled={disabled} className={inputClasses} {...rest}>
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
          onChange={(e) => onChange(name, e.target.value)}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          className={inputClasses}
          {...rest}
        />
      ) : (
        <input
          type={type}
          name={name}
          value={value}
          onChange={(e) => onChange(name, transform ? transform(e.target.value) : e.target.value)}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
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

export default function AfterSchoolStudentsModule() {
  const router = useRouter();
  const { token, user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("All Grades");
  const [performanceFilter, setPerformanceFilter] = useState("All Performance");
  const [centreFilter, setCentreFilter] = useState("All Centres");
  const [fellowFilter, setFellowFilter] = useState("All Fellows");
  const [session, setSession] = useState(() => currentSession());
  const sessions = useMemo(() => recentSessions(4), []);
  const [growthTarget, setGrowthTarget] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const [sort, setSort] = useState({ key: "name", dir: "asc" });

  const [students, setStudents] = useState([]);
  const [centres, setCentres] = useState([]);

  // Form state for adding an after school student
  const [newStudentForm, setNewStudentForm] = useState(EMPTY_STUDENT_FORM);
  const [newStudentPhoto, setNewStudentPhoto] = useState(null);
  const [centreFellows, setCentreFellows] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const isFellow = user?.roleName === "FELLOW";

  const handleNewStudentChange = (name, value) => {
    setNewStudentForm((f) => ({ ...f, [name]: value }));
  };

  const stateOptions = withCurrentOption(
    INDIA_STATES.map((state) => state.name),
    newStudentForm.state
  );
  const districtOptions = withCurrentOption(
    getDistrictsForState(newStudentForm.state),
    newStudentForm.district
  );

  useEffect(() => {
    async function loadData() {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const params = new URLSearchParams({
          assessments: "1",
          session,
        });
        const [studRes, centreRes] = await Promise.all([
          fetch(`/api/after-school-students?${params.toString()}`, { headers }),
          fetch("/api/after-school-centres", { headers })
        ]);
        const studJson = await studRes.json();
        const centreJson = await centreRes.json();
        if (studJson.success) setStudents(studJson.data);
        if (centreJson.success) setCentres(centreJson.data);
      } catch (err) {
        console.error("Failed to load after school students/centres data:", err);
      }
    }
    loadData();
  }, [token, session]);

  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    if (!newStudentForm.name || !newStudentForm.centreId) {
      toast.error("Full Name and Partner Centre are required.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/after-school-students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          ...newStudentForm,
          attendance: 0,
          dob: newStudentForm.dob || null,
          enrolmentDate: newStudentForm.enrolmentDate || null,
          fellowId: newStudentForm.fellowId || null,
        })
      });
      const json = await res.json();
      if (json.success) {
        const newId = json.data?.id;
        if (newStudentPhoto && newId) {
          const fd = new FormData();
          fd.append("photo", newStudentPhoto);
          await fetch(`/api/after-school-students/${newId}/photo`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: fd
          });
        }
        const loadRes = await fetch(
          `/api/after-school-students?assessments=1&session=${encodeURIComponent(session)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
          }
        );
        const loadJson = await loadRes.json();
        if (loadJson.success) {
          setStudents(loadJson.data);
        }
        setNewStudentForm(EMPTY_STUDENT_FORM);
        setNewStudentPhoto(null);
        setCentreFellows([]);
        setShowAddModal(false);
        toast.success("Student added successfully");
      } else {
        toast.error(json.error || "Failed to add student");
      }
    } catch (err) {
      console.error("Failed to add student:", err);
      toast.error("Failed to add student. Please try again.");
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const formatPhaseForExport = (phase) => {
    if (!phase) return "";
    const score =
      phase.scorePercent !== null && phase.scorePercent !== undefined
        ? `${phase.scorePercent}%`
        : "";
    return [phase.level, score].filter(Boolean).join(" ");
  };

  const handleExport = async () => {
    if (filteredStudents.length === 0) {
      toast.info("No student records to export.");
      return;
    }

    // Union of every subject that appears in the visible students' latest
    // assessment, so the export always has a stable, complete set of columns.
    const subjectNames = new Map();
    for (const student of filteredStudents) {
      for (const subject of student.assessmentSummary?.currentSubjects || []) {
        if (subject.name) subjectNames.set(subject.id, subject.name);
      }
    }
    const subjectColumns = Array.from(subjectNames.values());

    const rows = filteredStudents.map((s) => {
      const row = {
        "Student ID": s.studentId,
        "Name": s.name,
        "Centre": s.centre ? s.centre.name : "Unassigned",
        "Grade": s.grade || "",
        "Grade Group": s.gradeGroup || "",
        "Gender": s.gender || "",
        "Date of Birth": formatDate(s.dob, ""),
        "District": s.district || "",
        "Primary Language": s.primaryLanguage || "",
        "Guardian Name": s.guardianName || "",
        "Guardian Relation": s.guardianRelation || "",
        "Guardian Phone": s.guardianPhone || "",
        "Father's Name": s.fatherName || "",
        "Father's Mobile": s.fatherMobile || "",
        "Mother's Name": s.motherName || "",
        "Mother's Mobile": s.motherMobile || "",
        "Email": s.email || "",
        "Address": s.address || "",
        "Enrolment Date": formatDate(s.enrolmentDate, ""),
        "Attendance (%)": Number(s.attendance) > 0 ? s.attendance : "No Data",
        "Academic Status": deriveAcademicStatus(Number(s.attendance) > 0 ? s.attendance : null),
        "Fellow": s.fellow ? s.fellow.name : "",
        "Baseline (RF)": formatPhaseForExport(s.assessmentSummary?.phases?.BASELINE),
        "Midline (RF)": formatPhaseForExport(s.assessmentSummary?.phases?.MIDLINE),
        "Endline (RF)": formatPhaseForExport(s.assessmentSummary?.phases?.ENDLINE),
        "Current RF Level": s.assessmentSummary?.currentLevel?.level || "",
      };
      for (const name of subjectColumns) {
        row[`${name} Level`] = "";
      }
      for (const subject of s.assessmentSummary?.currentSubjects || []) {
        if (subject.name) {
          row[`${subject.name} Level`] = displayLevel(subject.option);
        }
      }
      return row;
    });

    try {
      const imported = await import("xlsx");
      const XLSX = imported.default || imported;
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Students");
      const date = new Date().toISOString().split("T")[0];
      XLSX.writeFile(workbook, `after_school_students_export_${date}.xlsx`);
    } catch (err) {
      console.error("Failed to export students:", err);
      toast.error("Failed to export students. Please try again.");
    }
  };

  const handleCentreChange = async (centreId, name = "centreId") => {
    setNewStudentForm((f) => ({ ...f, [name]: centreId, fellowId: "" }));
    setCentreFellows([]);
    if (!centreId) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/after-school-centres/${centreId}/fellows`, { headers });
      const json = await res.json();
      if (json.success) setCentreFellows(json.data);
    } catch (err) {
      console.error("Failed to load centre fellows:", err);
    }
  };

  const gradeOptions = useMemo(() => {
    const found = students
      .map((student) => normalizeGradeGroup(student.gradeGroup))
      .filter(Boolean);
    return ["All Grades", ...new Set([...GRADE_GROUP_ORDER, ...found])];
  }, [students]);

  const fellowOptions = useMemo(() => {
    const map = new Map();
    for (const student of students) {
      if (student.fellow?.id) {
        map.set(student.fellow.id, student.fellow.name);
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [students]);

  const clearFilters = () => {
    setGradeFilter("All Grades");
    setPerformanceFilter("All Performance");
    setCentreFilter("All Centres");
    setFellowFilter("All Fellows");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const getInitials = (name) => {
    return name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2) || "ST";
  };

  const getBgClass = (name) => {
    const bgClasses = [
      "bg-primary-container text-on-primary-container",
      "bg-secondary-container text-on-secondary-container",
      "bg-tertiary-container text-on-tertiary-container",
      "bg-surface-variant text-on-surface"
    ];
    return bgClasses[name.length % bgClasses.length];
  };

  const getAttendanceColors = (attendance) => {
    const att = parseFloat(attendance || 0);
    const color = att > 85 ? "text-primary" : att > 70 ? "text-on-surface-variant" : "text-secondary";
    const bar = att > 85 ? "bg-primary" : att > 70 ? "bg-surface-tint" : "bg-secondary";
    return { color, bar, glow: att > 90 };
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.centre && s.centre.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      s.studentId.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesGrade =
      gradeFilter === "All Grades" ||
      normalizeGradeGroup(s.gradeGroup) === gradeFilter;

    const matchesPerformance =
      performanceFilter === "All Performance" ||
      deriveAcademicStatus(Number(s.attendance) > 0 ? s.attendance : null) === performanceFilter;

    const matchesCentre =
      centreFilter === "All Centres" || (s.centre && s.centre.id === centreFilter);

    const matchesFellow =
      fellowFilter === "All Fellows" ||
      (s.fellow && s.fellow.id === fellowFilter);

    return (
      matchesSearch &&
      matchesGrade &&
      matchesPerformance &&
      matchesCentre &&
      matchesFellow
    );
  });

  const sortedStudents = (() => {
    const factor = sort.dir === "asc" ? 1 : -1;
    const valueFor = (student) => {
      switch (sort.key) {
        case "centre": return ((student.centre && student.centre.name) || "").toLowerCase();
        case "attendance": {
          const value = student.attendance;
          if (value === null || value === undefined || value === "") return -1;
          const numeric = Number(value);
          return Number.isFinite(numeric) && numeric > 0 ? numeric : -1;
        }
        default: return (student.name || "").toLowerCase();
      }
    };
    return [...filteredStudents].sort((a, b) => {
      const av = valueFor(a);
      const bv = valueFor(b);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * factor;
      }
      return String(av).localeCompare(String(bv)) * factor;
    });
  })();

  const {
    pageItems: paginatedStudents,
    currentPage,
    setCurrentPage,
  } = usePagination(sortedStudents, 10, { pageParam: "page" });

  const toggleSort = (key) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setCurrentPage(1);
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 pb-24 overflow-x-hidden max-w-7xl mx-auto w-full">
      {/* Header Section */}
      <Link
        href="/education"
        className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
          arrow_back
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest font-sans">
          Back to Education Hub
        </span>
      </Link>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <h2 className="page-title text-on-surface">
            After School Students Directory
          </h2>
          <p className="page-description mt-2">
            Manage after school learners, track attendance and academic progress across community learning centres.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto shrink-0 flex-wrap">
          <button
            onClick={handleExport}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high transition-colors text-on-surface font-label text-xs uppercase tracking-widest flex-shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span className="whitespace-nowrap">Export</span>
          </button>
          {can("education-after-school-students", "WRITE") && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-primary text-on-primary hover:opacity-90 transition-all font-label text-sm uppercase tracking-widest flex-shrink-0 cursor-pointer shadow-[0_8px_24px_-10px_rgba(0,104,87,0.4)]"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span className="whitespace-nowrap">Add Student</span>
          </button>
          )}
        </div>
      </div>

      <OrgLearningLevelsPanel
        students={filteredStudents}
        session={session}
        sessions={sessions}
        onSessionChange={(next) => { setSession(next); setCurrentPage(1); }}
        token={token}
      />

      {/* Filters & Stats Bento */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8 font-sans">
        <div className="bg-surface-container-lowest rounded-xl p-6 relative overflow-hidden group hover:-translate-y-1 transition-all duration-300 shadow-[0_8px_24px_rgba(25,28,29,0.04)]">
          <div className="absolute inset-0 bg-gradient-to-br from-surface-container-low to-surface-container opacity-50"></div>
          <div className="relative z-10 flex flex-col gap-2">
            <span className="text-xs uppercase tracking-widest text-on-surface-variant font-label">
              Total Enrolled
            </span>
            <span className="stat-value text-on-surface">{students.length.toLocaleString()}</span>
            <div className="flex items-center gap-1 text-primary text-xs font-medium mt-1">
              <span className="material-symbols-outlined text-xs">location_city</span>
              <span>Across {centres.length} learning {centres.length === 1 ? "centre" : "centres"}</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-3 bg-surface-container-lowest rounded-xl p-4 sm:p-5 shadow-[0_8px_24px_rgba(25,28,29,0.04)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="relative w-full sm:max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]">
                search
              </span>
              <input
                className="w-full pl-9 pr-4 py-2 bg-surface-container rounded-full border-none focus:ring-2 focus:ring-primary text-sm placeholder-on-surface-variant/70 transition-shadow"
                placeholder="Search students..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                type="text"
              />
            </div>
            <button
              onClick={clearFilters}
              className="text-primary text-xs font-semibold hover:underline cursor-pointer self-start sm:self-auto"
            >
              Clear filters
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={gradeFilter}
              onChange={(e) => { setGradeFilter(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 bg-surface-container border-none rounded-full text-sm py-2 pl-4 pr-8 text-on-surface focus:ring-2 focus:ring-primary cursor-pointer"
            >
              {gradeOptions.map((grade) => (
                <option key={grade}>{grade}</option>
              ))}
            </select>
            <select
              value={performanceFilter}
              onChange={(e) => { setPerformanceFilter(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 bg-surface-container border-none rounded-full text-sm py-2 pl-4 pr-8 text-on-surface focus:ring-2 focus:ring-primary cursor-pointer"
            >
              {PERFORMANCE_FILTERS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              value={centreFilter}
              onChange={(e) => { setCentreFilter(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 bg-surface-container border-none rounded-full text-sm py-2 pl-4 pr-8 text-on-surface focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="All Centres">All Centres</option>
              {centres.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={fellowFilter}
              onChange={(e) => { setFellowFilter(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 bg-surface-container border-none rounded-full text-sm py-2 pl-4 pr-8 text-on-surface focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="All Fellows">All Fellows</option>
              {fellowOptions.map((fellow) => (
                <option key={fellow.id} value={fellow.id}>{fellow.name}</option>
              ))}
            </select>
          </div>
          <p className="mt-3 text-[10px] uppercase tracking-widest text-on-surface-variant">
            Reading Fluency · Session {session}
          </p>
        </div>
      </div>

      {/* Student Data Container */}
      <div
        className="bg-surface-container-lowest rounded-xl overflow-hidden pt-4 pb-2 shadow-[0_8px_24px_rgba(25,28,29,0.04)]"
        data-list-page-param="page"
        data-list-detail-prefix="/education/after-school-students/"
      >
        <div className="w-full overflow-x-auto">
          <table className="mobile-card-table w-full text-left border-collapse min-w-[760px] font-sans">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-on-surface-variant font-label border-b border-surface-container bg-surface-container-low/50">
                {[
                  { key: "name", label: "Student Info" },
                  { key: "centre", label: "Centre Linkage" },
                  { key: "attendance", label: "Attendance" },
                ].map(({ key, label }) => {
                  const active = sort.key === key;
                  return (
                    <th key={key} scope="col" className="px-4 py-3 font-semibold" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => toggleSort(key)} className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors cursor-pointer hover:text-primary ${active ? "text-primary" : ""}`}>
                        <span>{label}</span>
                        <span className="material-symbols-outlined text-[14px]">
                          {active ? (sort.dir === "asc" ? "arrow_upward" : "arrow_downward") : "unfold_more"}
                        </span>
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="w-12 px-2 py-3 font-semibold text-center">Progress</th>
                <th scope="col" className="px-4 py-3 pr-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {paginatedStudents.map((s, index) => {
                const initials = getInitials(s.name);
                const bgClass = getBgClass(s.name);
                const parsedAttendance = s.attendance === null || s.attendance === undefined || s.attendance === "" ? NaN : Number(s.attendance);
                const hasAttendance = Number.isFinite(parsedAttendance) && parsedAttendance > 0;
                const attendanceValue = hasAttendance ? parsedAttendance : null;
                const { color: attendanceColor, bar: barColor, glow: hasGlow } = getAttendanceColors(attendanceValue ?? 0);
                const academicStatus = deriveAcademicStatus(hasAttendance ? attendanceValue : null);
                const statusClass = getAcademicStatusClass(academicStatus);
                const isExpanded = expandedStudentId === s.id;

                const profileHref = `/education/after-school-students/${s.id}`;
                return (
                  <Fragment key={s.id}>
                    <tr
                      data-list-item-key={s.id}
                      onClick={() => router.push(profileHref)}
                      className={`group hover:bg-surface-container-low/50 transition-colors cursor-pointer ${
                        index > 0 ? "border-t border-surface-container-low" : ""
                      }`}
                    >
                      <td data-label="" className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full overflow-hidden flex items-center justify-center font-bold text-base shrink-0 ${bgClass}`}
                          >
                            <Avatar src={s.photoUrl} name={s.name} fallback={initials} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-on-surface break-words">{s.name}</div>
                            <div className="text-[11px] text-on-surface-variant mt-0.5 break-words">ID: {s.studentId}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Centre Linkage" className="px-4 py-3">
                        <div className="font-medium text-on-surface break-words">{s.centre ? s.centre.name : "Unassigned"}</div>
                        <div className="text-[11px] text-on-surface-variant mt-0.5 break-words">
                          {s.grade || s.gradeGroup || "—"} • {s.district || s.centre?.location || "Community Learning Centre"}
                        </div>
                        <div className="text-[11px] text-on-surface-variant mt-0.5 break-words">
                          Fellow: {s.fellow?.name || "Unassigned"}
                        </div>
                      </td>
                      <td data-label="Attendance" className="px-4 py-3">
                        {hasAttendance ? (
                          <div className="flex flex-col gap-1.5 w-full max-w-[8rem]">
                            <div className="flex justify-between text-xs font-medium">
                              <span className="text-on-surface">Attendance</span>
                              <span className={attendanceColor}>
                                {attendanceValue}%
                              </span>
                            </div>
                            <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full relative ${barColor}`}
                                style={{ width: `${Math.min(100, Math.max(0, attendanceValue))}%` }}
                              >
                                {hasGlow && (
                                  <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/30 rounded-full blur-[1px]"></div>
                                )}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider w-max mt-1 ${statusClass}`}
                            >
                              {academicStatus}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                            NO DATA
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedStudentId(isExpanded ? null : s.id);
                          }}
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? `Hide learning progress for ${s.name}` : `Show learning progress for ${s.name}`}
                          className="p-1.5 rounded-full text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                        >
                          <span className={`material-symbols-outlined text-[20px] transition-transform ${isExpanded ? "rotate-180" : ""}`}>
                            expand_more
                          </span>
                        </button>
                      </td>
                      <td data-label="Actions" className="px-4 py-3 pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={profileHref}
                            onClick={(e) => e.stopPropagation()}
                            className="text-primary hover:bg-primary/5 px-2 py-1 rounded-full text-[11px] font-bold transition-colors inline-block hover:underline whitespace-nowrap"
                          >
                            View Profile
                          </Link>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-surface-container-low/40 border-t border-surface-container-low">
                        <td colSpan="5" className="px-4 sm:px-6 py-4">
                          <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
                            Learning Progress · {s.name}
                          </p>
                          <StudentLearningProgressCell
                            summary={s.assessmentSummary}
                            onView={(summary) => setGrowthTarget({ summary, student: s })}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-10 text-on-surface-variant text-xs font-sans">
                    No student records match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={sortedStudents.length}
          itemsPerPage={10}
          onPageChange={setCurrentPage}
        />
      </div>
      
      {/* Add Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl font-sans">
            <div className="flex justify-between items-center p-6 border-b border-outline-variant/20 sticky top-0 bg-surface-container-lowest z-10">
              <h3 className="text-lg font-bold font-headline text-on-surface">Add New After School Student</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 hover:bg-surface-container rounded-full transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-on-surface-variant">close</span>
              </button>
            </div>
            <div className="p-6">
              <form onSubmit={handleAddStudent} className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="md:col-span-2 flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-surface-container-high flex items-center justify-center shrink-0">
                    {newStudentPhoto ? (
                      <img alt="preview" className="w-full h-full object-cover" src={URL.createObjectURL(newStudentPhoto)} />
                    ) : (
                      <span className="material-symbols-outlined text-on-surface-variant">person</span>
                    )}
                  </div>
                  <label className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors cursor-pointer">
                    {newStudentPhoto ? "Change Photo" : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setNewStudentPhoto(e.target.files?.[0] || null)}
                    />
                  </label>
                  {newStudentPhoto && (
                    <button
                      type="button"
                      onClick={async () => {
                        const confirmed = await confirm({
                          title: "Remove Photo",
                          message: "Remove the selected student photo?",
                          confirmText: "Remove",
                          variant: "danger",
                        });
                        if (confirmed) setNewStudentPhoto(null);
                      }}
                      className="text-sm text-error font-semibold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <FormField label="Full Name" name="name" value={newStudentForm.name} onChange={handleNewStudentChange} required placeholder="e.g. Aarav Kumar" transform={toPersonNameInput} maxLength={60} />
                <div className="md:col-span-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                      Centre<span className="text-error ml-0.5">*</span>
                    </label>
                    <SearchableSelect
                      value={newStudentForm.centreId}
                      onChange={(value) => handleCentreChange(value, "centreId")}
                      options={centres.map((c) => ({ value: c.id, label: c.name }))}
                      placeholder="Select community learning centre..."
                      searchPlaceholder="Search centres..."
                      emptyText="No centres found"
                    />
                  </div>
                </div>
                {!isFellow && (
                  <div className="md:col-span-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                        Assign under Fellow (Optional)
                      </label>
                      <SearchableSelect
                        value={newStudentForm.fellowId}
                        onChange={(value) => handleNewStudentChange("fellowId", value)}
                        options={centreFellows.map((f) => ({ value: f.id, label: f.name }))}
                        placeholder={newStudentForm.centreId ? "Select fellow..." : "Select a centre first"}
                        searchPlaceholder="Search fellows..."
                        emptyText="No fellows found"
                        disabled={!newStudentForm.centreId}
                      />
                    </div>
                  </div>
                )}
                <FormField label="Date of Birth" name="dob" type="date" value={newStudentForm.dob} onChange={handleNewStudentChange} required max={new Date().toISOString().slice(0, 10)} />
                <FormField label="Gender" name="gender" value={newStudentForm.gender} onChange={handleNewStudentChange} required options={["", "Male", "Female", "Other"]} />
                <FormField label="Grade" name="grade" value={newStudentForm.grade} onChange={handleNewStudentChange} required options={Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)} />
                <FormField label="Grade Group" name="gradeGroup" value={newStudentForm.gradeGroup} onChange={handleNewStudentChange} required options={[{ value: "", label: "Not applicable" }, "Primary", "Middle", "Secondary", "Senior Secondary"]} />
                <FormField
                  label="State"
                  name="state"
                  value={newStudentForm.state}
                  onChange={(name, value) => setNewStudentForm((f) => ({ ...f, state: value, district: "" }))}
                  required
                  options={[{ value: "", label: "Select state..." }, ...stateOptions.map((state) => ({ value: state, label: state }))]}
                />
                <FormField
                  label="District"
                  name="district"
                  value={newStudentForm.district}
                  onChange={handleNewStudentChange}
                  required
                  disabled={!newStudentForm.state}
                  options={[
                    { value: "", label: newStudentForm.state ? "Select district..." : "Select state first" },
                    ...districtOptions.map((district) => ({ value: district, label: district })),
                  ]}
                />
                <FormField label="Block" name="block" value={newStudentForm.block} onChange={handleNewStudentChange} required placeholder="e.g. Kalgachia" maxLength={80} />
                <FormField label="City / Village" name="village" value={newStudentForm.village} onChange={handleNewStudentChange} required placeholder="e.g. Bartary" maxLength={80} />
                <FormField label="Nearby Landmark (optional)" name="landmark" value={newStudentForm.landmark} onChange={handleNewStudentChange} placeholder="e.g. Near the community hall" maxLength={120} />
                <FormField label="Primary Language" name="primaryLanguage" value={newStudentForm.primaryLanguage} onChange={handleNewStudentChange} required />
                <FormField label="Aadhaar Number (optional)" name="aadharNumber" value={newStudentForm.aadharNumber} onChange={handleNewStudentChange} transform={toAadhaarInput} inputMode="numeric" maxLength={12} pattern="[0-9]{12}" title="Enter exactly 12 digits." hint="Optional. 12 digits, numbers only." />
                <FormField label="Guardian Name" name="guardianName" value={newStudentForm.guardianName} onChange={handleNewStudentChange} transform={toPersonNameInput} maxLength={60} />
                <FormField label="Guardian Relation" name="guardianRelation" value={newStudentForm.guardianRelation} onChange={handleNewStudentChange} placeholder="e.g. Father" />
                <FormField label="Guardian Phone" name="guardianPhone" value={newStudentForm.guardianPhone} onChange={handleNewStudentChange} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
                <FormField label="Email" name="email" type="email" value={newStudentForm.email} onChange={handleNewStudentChange} autoComplete="email" />
                <FormField label="Father's Name" name="fatherName" value={newStudentForm.fatherName} onChange={handleNewStudentChange} required transform={toPersonNameInput} maxLength={60} />
                <FormField label="Father's Mobile" name="fatherMobile" value={newStudentForm.fatherMobile} onChange={handleNewStudentChange} required type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
                <FormField label="Mother's Name" name="motherName" value={newStudentForm.motherName} onChange={handleNewStudentChange} required transform={toPersonNameInput} maxLength={60} />
                <FormField label="Mother's Mobile" name="motherMobile" value={newStudentForm.motherMobile} onChange={handleNewStudentChange} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." />
                <FormField label="Enrolment Date" name="enrolmentDate" type="date" value={newStudentForm.enrolmentDate} onChange={handleNewStudentChange} required max={new Date().toISOString().slice(0, 10)} />
                <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? "Adding..." : "Add Student"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {growthTarget && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-container-lowest p-5 sm:p-6 shadow-2xl border border-outline-variant/10">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface">
                  Reading Fluency Growth
                </h3>
                <p className="text-sm text-on-surface-variant">
                  {growthTarget.student?.name || "Student"} · Session{" "}
                  {growthTarget.summary?.session || session}
                </p>
                <p className="text-xs text-on-surface-variant mt-1">
                  Baseline → Midline → Endline score (%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrowthTarget(null)}
                className="p-1.5 rounded-full hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-on-surface-variant">close</span>
              </button>
            </div>
            <StudentGrowthChart summary={growthTarget.summary} />
          </div>
        </div>
      )}

    </div>
  );
}
