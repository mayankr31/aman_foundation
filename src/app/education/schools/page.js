"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { extractMapEmbedUrl, isValidMapEmbedUrl } from "@/lib/mapUrl";
import { toMobileInput, toPersonNameInput, digitsOnly } from "@/lib/validation";
import { INDIA_STATES, getDistrictsForState, withCurrentOption } from "@/lib/indiaLocations";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import SearchableSelect from "@/components/ui/SearchableSelect";
import usePagination from "@/lib/usePagination";

const EMPTY_SCHOOL_FORM = {
  name: "",
  principalName: "",
  udiseCode: "",
  email: "",
  phone: "",
  addressLine: "",
  location: "",
  district: "",
  state: "",
  pincode: "",
  mapUrl: "",
  totalStudents: "",
  totalTeachers: "",
};

function InputField({ label, name, value, onChange, type = "text", required = false, options, error, hint, transform, selectClassName = "", ...rest }) {
  const inputClasses = `w-full px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${error ? "border-error" : "border-outline-variant"}`;
  const handleChange = (event) => {
    if (!transform) return onChange(event);
    onChange({ target: { name, value: transform(event.target.value) } });
  };
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
        {label}
        {required && <span className="text-error ml-0.5">*</span>}
      </label>
      {options ? (
        <div className="relative">
          <select
            name={name}
            value={value}
            onChange={handleChange}
            required={required}
            aria-invalid={Boolean(error)}
            className={`${inputClasses} appearance-none pr-9 cursor-pointer ${selectClassName}`}
            {...rest}
          >
            {options.map((o) => {
              const optValue = typeof o === "string" ? o : o.value;
              const optLabel = typeof o === "string" ? o : o.label;
              return <option key={optValue} value={optValue}>{optLabel}</option>;
            })}
          </select>
          <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant pointer-events-none">
            expand_more
          </span>
        </div>
      ) : (
        <input type={type} name={name} value={value} onChange={handleChange} required={required} aria-invalid={Boolean(error)} className={inputClasses} {...rest} />
      )}
      {hint && !error && <span className="text-[11px] text-on-surface-variant">{hint}</span>}
      {error && <span className="text-[11px] font-medium text-error">{error}</span>}
    </div>
  );
}

function SortHeader({ label, column, sort, onSort, className = "" }) {
  const active = sort.key === column;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-3 py-3 text-left font-semibold ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors cursor-pointer hover:text-primary ${active ? "text-primary" : ""}`}
      >
        <span>{label}</span>
        <span className="material-symbols-outlined text-[14px]">
          {active ? (sort.dir === "asc" ? "arrow_upward" : "arrow_downward") : "unfold_more"}
        </span>
      </button>
    </th>
  );
}

export default function SchoolsModule() {
  const router = useRouter();
  const { token, can } = useAuth();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [showAddModal, setShowAddModal] = useState(false);
  const [schools, setSchools] = useState([]);
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState({ key: "name", dir: "asc" });

  const [addForm, setAddForm] = useState(EMPTY_SCHOOL_FORM);
  const stateOptions = withCurrentOption(
    INDIA_STATES.map((state) => state.name),
    addForm.state
  );
  const districtOptions = withCurrentOption(
    getDistrictsForState(addForm.state),
    addForm.district
  );

  useEffect(() => {
    async function loadSchools() {
      try {
        const res = await fetch("/api/schools", {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const json = await res.json();
        if (json.success) {
          setSchools(json.data);
        }
      } catch (err) {
        console.error("Failed to load schools:", err);
      }
    }
    loadSchools();
  }, [token]);

  const handleAddSchool = async (e) => {
    e.preventDefault();
    const requiredFields = [
      [addForm.name, "School Name is required."],
      [addForm.principalName, "Principal / Headmaster Name is required."],
      [addForm.udiseCode, "UDISE Code is required."],
      [addForm.phone, "Phone is required."],
      [addForm.addressLine, "Address Line is required."],
      [addForm.location, "Location / City is required."],
      [addForm.district, "District is required."],
      [addForm.state, "State is required."],
      [addForm.pincode, "Pincode is required."],
      [addForm.mapUrl, "Google Maps embed URL is required."],
      [addForm.totalStudents, "Total Students is required."],
      [addForm.totalTeachers, "Total Teachers is required."],
    ];
    for (const [value, message] of requiredFields) {
      if (!String(value || "").trim()) {
        toast.error(message);
        return;
      }
    }
    if (!/^\d{6}$/.test(addForm.pincode.trim())) {
      toast.error("Pincode must be exactly 6 digits.");
      return;
    }
    if (!isValidMapEmbedUrl(addForm.mapUrl)) {
      toast.error("Enter a valid Google Maps embed URL or iframe code.");
      return;
    }
    setSaving(true);

    try {
      const res = await fetch("/api/schools", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          name: addForm.name.trim(),
          principalName: addForm.principalName.trim(),
          udiseCode: addForm.udiseCode.trim(),
          email: addForm.email,
          phone: addForm.phone,
          location: addForm.location.trim(),
          address: addForm.addressLine.trim(),
          district: addForm.district.trim(),
          state: addForm.state.trim(),
          pincode: addForm.pincode.trim(),
          mapUrl: extractMapEmbedUrl(addForm.mapUrl),
          totalStudents: addForm.totalStudents,
          totalTeachers: addForm.totalTeachers,
        })
      });
      const json = await res.json();
      if (json.success) {
        const loadRes = await fetch("/api/schools", {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const loadJson = await loadRes.json();
        if (loadJson.success) setSchools(loadJson.data);
        setAddForm(EMPTY_SCHOOL_FORM);
        setShowAddModal(false);
        toast.success("School added successfully");
      } else {
        toast.error(json.error || "Failed to add school");
      }
    } catch (err) {
      console.error("Failed to add school:", err);
      toast.error("Failed to add school. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (visibleSchools.length === 0) {
      toast.info("No school records to export.");
      return;
    }

    const rows = visibleSchools.map((s) => ({
      "School Name": s.name,
      "Principal Name": s.principalName || "",
      "UDISE Code": s.udiseCode || "",
      "Email": s.email || "",
      "Phone": s.phone || "",
      "Location": s.location || "",
      "Address": s.address || "",
      "District": s.district || "",
      "State": s.state || "",
      "Pincode": s.pincode || "",
      "Aman Students": s.enrolled ?? 0,
      "School Students": s.totalStudents ?? "",
      "Total Teachers": s.totalTeachers ?? "",
      "Programs": s.programs ?? 0,
      "Map URL": s.mapUrl || "",
    }));

    try {
      const imported = await import("xlsx");
      const XLSX = imported.default || imported;
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Schools");
      const date = new Date().toISOString().split("T")[0];
      XLSX.writeFile(workbook, `schools_export_${date}.xlsx`);
    } catch (err) {
      console.error("Failed to export schools:", err);
      toast.error("Failed to export schools. Please try again.");
    }
  };

  const locationOptions = useMemo(() => {
    const values = schools
      .map((school) => (school.location || "").split(",")[0].trim())
      .filter(Boolean);
    return [...new Set(values)].sort((a, b) => a.localeCompare(b));
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return schools.filter((s) => {
      const locationValue = (s.location || "").toLowerCase();
      const matchesSearch =
        !term ||
        (s.name || "").toLowerCase().includes(term) ||
        (s.principalName || "").toLowerCase().includes(term) ||
        (s.udiseCode || "").toLowerCase().includes(term) ||
        locationValue.includes(term);
      const matchesLocation =
        selectedLocation === "All" ||
        locationValue.startsWith(selectedLocation.toLowerCase());
      return matchesSearch && matchesLocation;
    });
  }, [schools, searchQuery, selectedLocation]);

  const sortedSchools = useMemo(() => {
    const factor = sort.dir === "asc" ? 1 : -1;
    const valueFor = (school) => {
      switch (sort.key) {
        case "principal": return (school.principalName || "").toLowerCase();
        case "udise": return (school.udiseCode || "").toLowerCase();
        case "location": return (school.location || "").toLowerCase();
        case "students": return Number(school.enrolled ?? 0);
        case "programs": return Number(school.programs ?? 0);
        default: return (school.name || "").toLowerCase();
      }
    };
    return [...filteredSchools].sort((a, b) => {
      const av = valueFor(a);
      const bv = valueFor(b);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * factor || (a.name || "").localeCompare(b.name || "");
      }
      return String(av).localeCompare(String(bv)) * factor;
    });
  }, [filteredSchools, sort]);

  const {
    pageItems: paginatedSchools,
    currentPage,
    setCurrentPage,
  } = usePagination(sortedSchools, 10, { pageParam: "page" });

  const toggleSort = (key) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setCurrentPage(1);
  };

  // Alias used by export before pagination is applied.
  const visibleSchools = sortedSchools;

  const locationSelectOptions = useMemo(
    () => [{ value: "All", label: "All Locations" }, ...locationOptions.map((loc) => ({ value: loc, label: loc }))],
    [locationOptions]
  );

  return (
    <div className={pageContainerClass()}>
      <Link
        href="/education"
        className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-3 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal">
          arrow_back
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest">
          Back to Education Hub
        </span>
      </Link>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="page-title text-on-surface">Partner Schools</h2>
            <p className="page-description mt-1">
              Monitoring school profiles, program participation, and geographic impact across targeted regions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={handleExport}
              className="px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high transition-colors text-on-surface font-label text-xs uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer border border-outline-variant/10"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              <span className="whitespace-nowrap">Export</span>
            </button>
            {can("education-schools", "WRITE") && (
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 rounded-full bg-primary text-on-primary hover:opacity-90 transition-opacity font-label text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_8px_24px_-10px_rgba(0,104,87,0.4)] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span className="whitespace-nowrap">Add School</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact summary row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">school</span>
              Total Schools
            </p>
            <p className="stat-value text-on-surface mt-1">{schools.length}</p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">groups</span>
              Aman Students
            </p>
            <p className="stat-value text-primary mt-1">
              {schools.reduce((acc, s) => acc + (s.enrolled ?? 0), 0).toLocaleString()}
            </p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">campaign</span>
              Total Programs
            </p>
            <p className="stat-value text-on-surface mt-1">
              {schools.reduce((acc, s) => acc + (s.programs ?? 0), 0)}
            </p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">badge</span>
              Total Teachers
            </p>
            <p className="stat-value text-on-surface mt-1">
              {schools.reduce((acc, s) => acc + (Number(s.totalTeachers) || 0), 0).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Table section */}
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/10 shadow-ambient overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-surface-container">
            <div className="flex flex-1 flex-col sm:flex-row gap-2 sm:items-center">
              <div className="relative w-full sm:max-w-xs">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]">
                  search
                </span>
                <input
                  className="w-full pl-9 pr-4 py-2 bg-surface-container rounded-full border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-primary text-sm placeholder-on-surface-variant/70 transition-shadow"
                  placeholder="Search schools, principal, UDISE..."
                  type="text"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                />
              </div>
              <SearchableSelect
                value={selectedLocation}
                onChange={(value) => { setSelectedLocation(value); setCurrentPage(1); }}
                options={locationSelectOptions}
                placeholder="All Locations"
                searchPlaceholder="Search locations..."
                emptyText="No locations found"
                className="w-full sm:w-52"
                buttonClassName="rounded-full bg-surface-container border-outline-variant/20 px-4 py-2 text-sm"
                ariaLabel="Filter by location"
              />
            </div>
            <p className="text-[11px] uppercase tracking-wide text-on-surface-variant whitespace-nowrap">
              {filteredSchools.length} of {schools.length} schools
            </p>
          </div>

          <div
            className="w-full overflow-x-auto"
            data-list-page-param="page"
            data-list-detail-prefix="/education/schools/"
          >
            <table className="mobile-card-table w-full min-w-[880px] text-left border-collapse font-sans">
              <thead>
                <tr className="bg-surface-container-low/60 text-[11px] uppercase tracking-wider text-on-surface-variant border-b border-surface-container">
                  <SortHeader label="School" column="name" sort={sort} onSort={toggleSort} className="pl-4" />
                  <SortHeader label="Principal" column="principal" sort={sort} onSort={toggleSort} />
                  <SortHeader label="UDISE" column="udise" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Location / District" column="location" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Students" column="students" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Programs" column="programs" sort={sort} onSort={toggleSort} />
                  <th scope="col" className="px-3 py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {paginatedSchools.map((s) => {
                  const detailHref = `/education/schools/${s.id}`;
                  return (
                  <tr
                    key={s.id}
                    data-list-item-key={s.id}
                    onClick={() => router.push(detailHref)}
                    className="border-b border-surface-container-low last:border-none hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                  >
                    <td data-label="" className="px-3 py-2.5 pl-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-surface-container overflow-hidden shrink-0 flex items-center justify-center">
                          {s.img ? (
                            <img alt={s.name} className="w-full h-full object-cover" src={s.img} />
                          ) : (
                            <span className="material-symbols-outlined text-on-surface-variant text-[18px]">school</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={detailHref} onClick={(e) => e.stopPropagation()} className="font-semibold text-on-surface hover:text-primary transition-colors break-words">
                            {s.name}
                          </Link>
                          {s.email && <p className="text-[11px] text-on-surface-variant truncate max-w-[220px]">{s.email}</p>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Principal" className="px-3 py-2.5 text-on-surface break-words">{s.principalName || "—"}</td>
                    <td data-label="UDISE" className="px-3 py-2.5 text-on-surface-variant whitespace-nowrap">{s.udiseCode || "—"}</td>
                    <td data-label="Location" className="px-3 py-2.5">
                      <p className="text-on-surface break-words">{s.location || "—"}</p>
                      {s.pincode && <p className="text-[11px] text-on-surface-variant">PIN {s.pincode}</p>}
                    </td>
                    <td data-label="Students" className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-semibold text-on-surface">{s.enrolled ?? 0}</span>
                      <span className="text-[11px] text-on-surface-variant"> / {s.totalStudents ?? "—"}</span>
                    </td>
                    <td data-label="Programs" className="px-3 py-2.5 text-on-surface">{s.programs ?? 0}</td>
                    <td data-label="Actions" className="px-3 py-2.5 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={detailHref}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-primary hover:bg-primary/5 px-2 py-1 rounded-full text-[11px] font-bold transition-colors"
                        >
                          View
                          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {filteredSchools.length === 0 && (
                  <tr>
                    <td colSpan="7" className="text-center py-10 text-sm text-on-surface-variant">
                      No partner schools match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={sortedSchools.length}
            itemsPerPage={10}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* Add School Modal */}
      {showAddModal && (
        <Modal
          title="Add New Partner School"
          subtitle="All fields are required except email."
          onClose={() => setShowAddModal(false)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setShowAddModal(false)} disabled={saving} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm disabled:opacity-50">
                Close
              </ModalActionButton>
              <ModalActionButton type="submit" form="add-school-form" disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Adding..." : "Add School"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="add-school-form" onSubmit={handleAddSchool} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField label="School Name" name="name" value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} required />
              <InputField label="Principal / Headmaster Name" name="principalName" value={addForm.principalName} onChange={e => setAddForm(f => ({ ...f, principalName: e.target.value }))} transform={toPersonNameInput} maxLength={60} required />
              <InputField label="UDISE Code" name="udiseCode" value={addForm.udiseCode} onChange={e => setAddForm(f => ({ ...f, udiseCode: e.target.value }))} inputMode="numeric" maxLength={11} transform={digitsOnly} hint="11-digit UDISE code." required />
              <InputField label="Email" name="email" type="email" value={addForm.email} onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} autoComplete="email" />
              <InputField label="Phone" name="phone" value={addForm.phone} onChange={e => setAddForm(f => ({ ...f, phone: e.target.value }))} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." required />
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <InputField label="Address Line" name="addressLine" value={addForm.addressLine} onChange={e => setAddForm(f => ({ ...f, addressLine: e.target.value }))} placeholder="House / street / village" maxLength={160} required />
                </div>
                <InputField label="City / Location" name="location" value={addForm.location} onChange={e => setAddForm(f => ({ ...f, location: e.target.value }))} required />
                <InputField
                  label="State"
                  name="state"
                  value={addForm.state}
                  onChange={e => setAddForm(f => ({ ...f, state: e.target.value, district: "" }))}
                  options={[{ value: "", label: "Select state" }, ...stateOptions]}
                  required
                />
                <InputField
                  label="District"
                  name="district"
                  value={addForm.district}
                  onChange={e => setAddForm(f => ({ ...f, district: e.target.value }))}
                  options={[{ value: "", label: addForm.state ? "Select district" : "Select state first" }, ...districtOptions]}
                  required
                />
                <InputField label="Pincode" name="pincode" value={addForm.pincode} onChange={e => setAddForm(f => ({ ...f, pincode: e.target.value }))} inputMode="numeric" maxLength={6} transform={digitsOnly} pattern="[0-9]{6}" title="Enter exactly 6 digits." hint="6 digits." required />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Google Maps Embed URL or iframe code
                <span className="text-error ml-0.5">*</span>
              </label>
              <input
                value={addForm.mapUrl}
                onChange={e => setAddForm(f => ({ ...f, mapUrl: extractMapEmbedUrl(e.target.value) }))}
                required
                placeholder='Paste the embed URL, or the full <iframe src="..."> code'
                className={`px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${addForm.mapUrl && !isValidMapEmbedUrl(addForm.mapUrl) ? "border-error" : "border-outline-variant"}`}
              />
              <p className="text-[11px] text-on-surface-variant">
                In Google Maps, click Share &rarr; Embed a map, copy the iframe, and paste it here. The URL is extracted automatically.
              </p>
              {addForm.mapUrl && !isValidMapEmbedUrl(addForm.mapUrl) && (
                <p className="text-[11px] font-medium text-error">Only valid Google Maps embed URLs will be shown on the school page.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField label="Total Students (School)" name="totalStudents" value={addForm.totalStudents} onChange={e => setAddForm(f => ({ ...f, totalStudents: e.target.value }))} inputMode="numeric" maxLength={6} transform={digitsOnly} hint="Full school strength, including students outside Aman Foundation." required />
              <InputField label="Total Teachers" name="totalTeachers" value={addForm.totalTeachers} onChange={e => setAddForm(f => ({ ...f, totalTeachers: e.target.value }))} inputMode="numeric" maxLength={5} transform={digitsOnly} required />
            </div>
          </form>
        </Modal>
      )}

    </div>
  );
}
