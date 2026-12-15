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
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import SearchableSelect from "@/components/ui/SearchableSelect";
import usePagination from "@/lib/usePagination";

const EMPTY_CENTRE_FORM = {
  name: "",
  coordinatorName: "",
  email: "",
  phone: "",
  address: "",
  location: "",
  mapUrl: "",
  totalStudents: "",
  totalTeachers: "",
};

function InputField({ label, name, value, onChange, type = "text", required = false, options, error, hint, transform, ...rest }) {
  const inputClasses = `w-full px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${error ? "border-error" : "border-outline-variant"}`;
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

export default function AfterSchoolCentresModule() {
  const router = useRouter();
  const { token, can } = useAuth();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [showAddModal, setShowAddModal] = useState(false);
  const [centres, setCentres] = useState([]);
  const [saving, setSaving] = useState(false);
  const [sort, setSort] = useState({ key: "name", dir: "asc" });

  const [addForm, setAddForm] = useState(EMPTY_CENTRE_FORM);

  useEffect(() => {
    async function loadCentres() {
      try {
        const res = await fetch("/api/after-school-centres", {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const json = await res.json();
        if (json.success) {
          setCentres(json.data);
        }
      } catch (err) {
        console.error("Failed to load after school centres:", err);
      }
    }
    loadCentres();
  }, [token]);
 
  const handleAddCentre = async (e) => {
    e.preventDefault();
    const requiredFields = [
      [addForm.name, "Centre Name is required."],
      [addForm.coordinatorName, "Coordinator Name is required."],
      [addForm.phone, "Phone is required."],
      [addForm.location, "Location / City is required."],
      [addForm.address, "Address is required."],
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
    if (!isValidMapEmbedUrl(addForm.mapUrl)) {
      toast.error("Enter a valid Google Maps embed URL or iframe code.");
      return;
    }
    setSaving(true);

    try {
      const res = await fetch("/api/after-school-centres", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          ...addForm,
          name: addForm.name.trim(),
          coordinatorName: addForm.coordinatorName.trim(),
          location: addForm.location.trim(),
          address: addForm.address.trim(),
          mapUrl: extractMapEmbedUrl(addForm.mapUrl),
        })
      });
      const json = await res.json();
      if (json.success) {
        const loadRes = await fetch("/api/after-school-centres", {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const loadJson = await loadRes.json();
        if (loadJson.success) setCentres(loadJson.data);
        setAddForm(EMPTY_CENTRE_FORM);
        setShowAddModal(false);
        toast.success("After school centre added successfully");
      } else {
        toast.error(json.error || "Failed to add centre");
      }
    } catch (err) {
      console.error("Failed to add centre:", err);
      toast.error("Failed to add centre. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (sortedCentres.length === 0) {
      toast.info("No centre records to export.");
      return;
    }

    const rows = sortedCentres.map((c) => ({
      "Centre Name": c.name,
      "Coordinator Name": c.coordinatorName || "",
      "Email": c.email || "",
      "Phone": c.phone || "",
      "Location": c.location || "",
      "Address": c.address || "",
      "Aman Students": c.enrolled ?? 0,
      "Centre Students": c.totalStudents ?? "",
      "Total Teachers": c.totalTeachers ?? "",
      "Programs": c.programs ?? 0,
      "Map URL": c.mapUrl || "",
    }));

    try {
      const imported = await import("xlsx");
      const XLSX = imported.default || imported;
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Centres");
      const date = new Date().toISOString().split("T")[0];
      XLSX.writeFile(workbook, `after_school_centres_export_${date}.xlsx`);
    } catch (err) {
      console.error("Failed to export centres:", err);
      toast.error("Failed to export centres. Please try again.");
    }
  };

  const locationOptions = useMemo(() => {
    const values = centres
      .map((centre) => (centre.location || "").split(",")[0].trim())
      .filter(Boolean);
    return [...new Set(values)].sort((a, b) => a.localeCompare(b));
  }, [centres]);

  const locationSelectOptions = useMemo(
    () => [{ value: "All", label: "All Locations" }, ...locationOptions.map((loc) => ({ value: loc, label: loc }))],
    [locationOptions]
  );

  const filteredCentres = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return centres.filter((c) => {
      const locationValue = (c.location || "").toLowerCase();
      const matchesSearch =
        !term ||
        (c.name || "").toLowerCase().includes(term) ||
        (c.coordinatorName || "").toLowerCase().includes(term) ||
        locationValue.includes(term);
      const matchesLocation =
        selectedLocation === "All" ||
        locationValue.startsWith(selectedLocation.toLowerCase());
      return matchesSearch && matchesLocation;
    });
  }, [centres, searchQuery, selectedLocation]);

  const sortedCentres = (() => {
    const factor = sort.dir === "asc" ? 1 : -1;
    const valueFor = (centre) => {
      switch (sort.key) {
        case "coordinator": return (centre.coordinatorName || "").toLowerCase();
        case "location": return (centre.location || "").toLowerCase();
        case "students": return Number(centre.enrolled ?? 0);
        case "programs": return Number(centre.programs ?? 0);
        default: return (centre.name || "").toLowerCase();
      }
    };
    return [...filteredCentres].sort((a, b) => {
      const av = valueFor(a);
      const bv = valueFor(b);
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * factor || (a.name || "").localeCompare(b.name || "");
      }
      return String(av).localeCompare(String(bv)) * factor;
    });
  })();

  const {
    pageItems: paginatedCentres,
    currentPage,
    setCurrentPage,
  } = usePagination(sortedCentres, 10, { pageParam: "page" });

  const toggleSort = (key) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setCurrentPage(1);
  };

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
            <h2 className="page-title text-on-surface">After School Centres</h2>
            <p className="page-description mt-1">
              Monitoring after school centre profiles, program participation, and geographic impact across targeted regions.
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
            {can("education-after-school-centres", "WRITE") && (
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 rounded-full bg-primary text-on-primary hover:opacity-90 transition-opacity font-label text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_8px_24px_-10px_rgba(0,104,87,0.4)] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span className="whitespace-nowrap">Add Centre</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact summary row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">meeting_room</span>
              Total Centres
            </p>
            <p className="stat-value text-on-surface mt-1">{centres.length}</p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">groups</span>
              Aman Students
            </p>
            <p className="stat-value text-primary mt-1">
              {centres.reduce((acc, c) => acc + (c.enrolled ?? 0), 0).toLocaleString()}
            </p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">campaign</span>
              Total Programs
            </p>
            <p className="stat-value text-on-surface mt-1">
              {centres.reduce((acc, c) => acc + (c.programs ?? 0), 0)}
            </p>
          </div>
          <div className="bg-surface-container-low rounded-lg px-4 py-3 border border-outline-variant/10">
            <p className="font-label text-[11px] uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[16px]">badge</span>
              Total Teachers
            </p>
            <p className="stat-value text-on-surface mt-1">
              {centres.reduce((acc, c) => acc + (Number(c.totalTeachers) || 0), 0).toLocaleString()}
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
                  placeholder="Search centres or coordinators..."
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
              {filteredCentres.length} of {centres.length} centres
            </p>
          </div>

          <div
            className="w-full overflow-x-auto"
            data-list-page-param="page"
            data-list-detail-prefix="/education/after-school-centres/"
          >
            <table className="mobile-card-table w-full min-w-[880px] text-left border-collapse font-sans">
              <thead>
                <tr className="bg-surface-container-low/60 text-[11px] uppercase tracking-wider text-on-surface-variant border-b border-surface-container">
                  <SortHeader label="Centre" column="name" sort={sort} onSort={toggleSort} className="pl-4" />
                  <SortHeader label="Coordinator" column="coordinator" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Location / District" column="location" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Students" column="students" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Programs" column="programs" sort={sort} onSort={toggleSort} />
                  <th scope="col" className="px-3 py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {paginatedCentres.map((c) => {
                  const detailHref = `/education/after-school-centres/${c.id}`;
                  return (
                  <tr
                    key={c.id}
                    data-list-item-key={c.id}
                    onClick={() => router.push(detailHref)}
                    className="border-b border-surface-container-low last:border-none hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                  >
                    <td data-label="" className="px-3 py-2.5 pl-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-surface-container overflow-hidden shrink-0 flex items-center justify-center">
                          {c.img ? (
                            <img alt={c.name} className="w-full h-full object-cover" src={c.img} />
                          ) : (
                            <span className="material-symbols-outlined text-on-surface-variant text-[18px]">meeting_room</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={detailHref} onClick={(e) => e.stopPropagation()} className="font-semibold text-on-surface hover:text-primary transition-colors break-words">
                            {c.name}
                          </Link>
                          {c.email && <p className="text-[11px] text-on-surface-variant truncate max-w-[220px]">{c.email}</p>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Coordinator" className="px-3 py-2.5 text-on-surface break-words">{c.coordinatorName || "—"}</td>
                    <td data-label="Location" className="px-3 py-2.5 text-on-surface break-words">{c.location || "—"}</td>
                    <td data-label="Students" className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-semibold text-on-surface">{c.enrolled ?? 0}</span>
                      <span className="text-[11px] text-on-surface-variant"> / {c.totalStudents ?? "—"}</span>
                    </td>
                    <td data-label="Programs" className="px-3 py-2.5 text-on-surface">{c.programs ?? 0}</td>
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
                {filteredCentres.length === 0 && (
                  <tr>
                    <td colSpan="6" className="text-center py-10 text-sm text-on-surface-variant">
                      No partner centres match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={sortedCentres.length}
            itemsPerPage={10}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* Add Centre Modal */}
      {showAddModal && (
        <Modal
          title="Add New Partner Centre"
          subtitle="All fields are required except email."
          onClose={() => setShowAddModal(false)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setShowAddModal(false)} disabled={saving} className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm disabled:opacity-50">Close</ModalActionButton>
              <ModalActionButton type="submit" form="add-centre-form" disabled={saving} className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer text-sm disabled:opacity-50">
                {saving ? "Adding..." : "Add Centre"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="add-centre-form" onSubmit={handleAddCentre} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField label="Centre Name" name="name" value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} required />
              <InputField label="Coordinator Name" name="coordinatorName" value={addForm.coordinatorName} onChange={e => setAddForm(f => ({ ...f, coordinatorName: e.target.value }))} transform={toPersonNameInput} maxLength={60} required />
              <InputField label="Email" name="email" type="email" value={addForm.email} onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} autoComplete="email" />
              <InputField label="Phone" name="phone" value={addForm.phone} onChange={e => setAddForm(f => ({ ...f, phone: e.target.value }))} type="tel" transform={toMobileInput} inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits, without +91 or spaces." hint="10 digits, numbers only (no +91)." required />
              <InputField label="Location/City" name="location" value={addForm.location} onChange={e => setAddForm(f => ({ ...f, location: e.target.value }))} required />
              <InputField label="Total Students (Centre)" name="totalStudents" value={addForm.totalStudents} onChange={e => setAddForm(f => ({ ...f, totalStudents: e.target.value }))} inputMode="numeric" maxLength={6} transform={digitsOnly} hint="Full centre strength, including students outside Aman Foundation." required />
              <InputField label="Total Teachers" name="totalTeachers" value={addForm.totalTeachers} onChange={e => setAddForm(f => ({ ...f, totalTeachers: e.target.value }))} inputMode="numeric" maxLength={5} transform={digitsOnly} required />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Address
                <span className="text-error ml-0.5">*</span>
              </label>
              <textarea value={addForm.address} onChange={e => setAddForm(f => ({ ...f, address: e.target.value }))} rows="2" required
                className="px-3 py-2 border border-outline-variant rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary resize-none" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
                Google Maps Embed URL or iframe code
                <span className="text-error ml-0.5">*</span>
              </label>
              <input value={addForm.mapUrl} onChange={e => setAddForm(f => ({ ...f, mapUrl: extractMapEmbedUrl(e.target.value) }))}
                required
                placeholder='Paste the embed URL, or the full <iframe src="..."> code'
                className={`px-3 py-2 border rounded-lg bg-surface text-on-surface text-sm focus:outline-none focus:border-primary ${addForm.mapUrl && !isValidMapEmbedUrl(addForm.mapUrl) ? "border-error" : "border-outline-variant"}`} />
              <p className="text-[11px] text-on-surface-variant">In Google Maps, click Share &rarr; Embed a map, copy the iframe, and paste it here. The URL is extracted automatically.</p>
              {addForm.mapUrl && !isValidMapEmbedUrl(addForm.mapUrl) && (
                <p className="text-[11px] font-medium text-error">Only valid Google Maps embed URLs will be shown on the centre page.</p>
              )}
            </div>
          </form>
        </Modal>
      )}

    </div>
  );
}
