"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import PMReflectionForm from "@/components/PMReflectionForm";
import PMReflectionViewer from "@/components/PMReflectionViewer";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import Modal from "@/components/ui/Modal";
import { formatDate } from "@/lib/date";
import {
  COMPETENCY_CATEGORIES,
  CATEGORY_COUNT,
  MATRIX_CELLS,
  MATRIX_COLORS,
} from "@/data/pmReflectionConstants";
import { isProgramStaffRole } from "@/lib/roles";

function SortHeader({ label, sortKey, sort, onSort, className = "", ...rest }) {
  const active = sort.key === sortKey;
  return (
    <th
      className={className}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      {...rest}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 font-semibold uppercase tracking-[0.05em] transition-colors cursor-pointer hover:text-primary ${
          active ? "text-primary" : ""
        }`}
        title={`Sort by ${label}`}
      >
        {label}
        <span className="material-symbols-outlined text-[14px] leading-none">
          {active ? (sort.dir === "asc" ? "arrow_upward" : "arrow_downward") : "unfold_more"}
        </span>
      </button>
    </th>
  );
}


const LEVEL_STYLES = {
  Novice: "bg-red-100 text-red-700",
  Beginner: "bg-amber-100 text-amber-700",
  Proficient: "bg-emerald-100 text-emerald-700",
  Advanced: "bg-blue-100 text-blue-700",
};

const LEVEL_ABBR = {
  Novice: "N",
  Beginner: "B",
  Proficient: "P",
  Advanced: "A",
};

const MATRIX_HEADERS = MATRIX_CELLS.map((cell) => ({
  key: cell.key,
  label: cell.key.replace("_", "/"),
  full: cell.label,
}));

export default function FellowPmReflectionPage() {
  const { token, user, isInitializing, canDeleteRecords } = useAuth();
  const router = useRouter();
  const { success: toastSuccess, error: toastError } = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState({ key: "name", dir: "asc" });

  const [formFellowId, setFormFellowId] = useState(null);
  const [editingReflection, setEditingReflection] = useState(null);

  const [historyFellow, setHistoryFellow] = useState(null);
  const [historyReflections, setHistoryReflections] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [viewingReflection, setViewingReflection] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [exporting, setExporting] = useState(false);

  const canManage = user?.roleName === "ADMIN" || isProgramStaffRole(user?.roleName);

  const filteredRows = rows
    .filter((row) => {
      if (!searchQuery.trim()) return true;
      return (row.name || "").toLowerCase().includes(searchQuery.trim().toLowerCase());
    })
    .sort((a, b) => {
      const direction = sort.dir === "asc" ? 1 : -1;
      if (sort.key === "date") {
        return (new Date(a.latestReflection?.date || 0) - new Date(b.latestReflection?.date || 0)) * direction;
      }
      return (a.name || "").localeCompare(b.name || "") * direction;
    });
  const { pageItems: pagedRows, currentPage, setCurrentPage } = usePagination(filteredRows, 10);

  const toggleSort = (key) => {
    setSort((current) => (
      current.key === key && current.dir === "asc"
        ? { key, dir: "desc" }
        : { key, dir: "asc" }
    ));
    setCurrentPage(1);
  };

  const handleSortSelect = (value) => {
    const [key, dir] = value.split("-");
    setSort({ key, dir });
    setCurrentPage(1);
  };

  const colorName = (hex) => {
    if (!hex) return "Gray";
    const match = MATRIX_COLORS.find((c) => c.hex.toLowerCase() === String(hex).toLowerCase());
    return match ? match.label : "Gray";
  };

  const handleExport = async () => {
    if (!rows.length) {
      toastError("No records to export.");
      return;
    }
    setExporting(true);
    try {
      const competencyCols = COMPETENCY_CATEGORIES.length * CATEGORY_COUNT;
      const matrixCols = MATRIX_HEADERS.length;
      const totalCols = 1 + competencyCols + matrixCols + 1; // Fellow + ratings + matrix + Notes

      const parentRow = new Array(totalCols).fill("");
      const childRow = new Array(totalCols).fill("");

      parentRow[0] = "Fellow";
      COMPETENCY_CATEGORIES.forEach((category, ci) => {
        parentRow[1 + ci * CATEGORY_COUNT] = category.label;
      });
      const matrixStart = 1 + competencyCols;
      parentRow[matrixStart] = "Skill / Will Competency";
      const notesCol = totalCols - 1;
      parentRow[notesCol] = "Notes";

      COMPETENCY_CATEGORIES.forEach((category, ci) => {
        for (let i = 1; i <= CATEGORY_COUNT; i++) {
          childRow[1 + ci * CATEGORY_COUNT + (i - 1)] = `${category.prefix}${i}`;
        }
      });
      MATRIX_HEADERS.forEach((header, i) => {
        childRow[matrixStart + i] = header.label;
      });

      const data = rows.map((row) => {
        const reflection = row.latestReflection;
        const values = [row.name];
        COMPETENCY_CATEGORIES.forEach((category) => {
          for (let i = 1; i <= CATEGORY_COUNT; i++) {
            values.push(reflection?.responses?.[`${category.prefix}${i}`] || "");
          }
        });
        MATRIX_HEADERS.forEach((header) => {
          values.push(colorName(reflection?.matrix?.[header.key]));
        });
        values.push(reflection?.notes || "");
        return values;
      });

      const merges = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        ...COMPETENCY_CATEGORIES.map((category, ci) => ({
          s: { r: 0, c: 1 + ci * CATEGORY_COUNT },
          e: { r: 0, c: 1 + ci * CATEGORY_COUNT + CATEGORY_COUNT - 1 },
        })),
        { s: { r: 0, c: matrixStart }, e: { r: 0, c: matrixStart + matrixCols - 1 } },
        { s: { r: 0, c: notesCol }, e: { r: 1, c: notesCol } },
      ];

      const imported = await import("xlsx");
      const XLSX = imported.default || imported;
      const worksheet = XLSX.utils.aoa_to_sheet([parentRow, childRow, ...data]);
      worksheet["!merges"] = merges;
      worksheet["!cols"] = new Array(totalCols)
        .fill(null)
        .map((_, i) => ({ wch: i === 0 || i === notesCol ? 24 : 10 }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "PM Reflection");
      XLSX.writeFile(workbook, `pm_reflection_${new Date().toISOString().split("T")[0]}.xlsx`);
    } catch (err) {
      console.error("Failed to export PM reflections:", err);
      toastError("Failed to export PM reflections. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (user && !canManage) {
      router.replace("/education/fellows");
    }
  }, [user, canManage, router]);

  const loadRows = useCallback(() => {
    if (!token) return;
    fetch("/api/pm-reflections", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.success) {
          setRows(json.data || []);
        } else {
          toastError(json.error || "Failed to load PM reflections");
        }
      })
      .catch((err) => {
        console.error("Failed to load PM reflections:", err);
        toastError("An error occurred while loading PM reflections");
      })
      .finally(() => setLoading(false));
  }, [token, toastError]);

  useEffect(() => {
    if (!isInitializing && token && canManage) {
      loadRows();
    }
  }, [isInitializing, token, canManage, loadRows]);

  const openAddForm = (fellowId) => {
    setFormFellowId(fellowId);
    setEditingReflection(null);
  };

  const openEditForm = (fellowId, reflection) => {
    setFormFellowId(fellowId);
    setEditingReflection(reflection);
  };

  const closeForm = () => {
    setFormFellowId(null);
    setEditingReflection(null);
  };

  const loadHistory = useCallback(
    async (fellowId) => {
      setHistoryLoading(true);
      try {
        const res = await fetch(`/api/fellows/${fellowId}/pm-reflections`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (json.success) {
          setHistoryReflections(json.data || []);
        } else {
          toastError(json.error || "Failed to load reflection history");
        }
      } catch (err) {
        console.error("Failed to load reflection history:", err);
        toastError("An error occurred while loading history");
      } finally {
        setHistoryLoading(false);
      }
    },
    [token, toastError]
  );

  const handleSaved = async () => {
    closeForm();
    await loadRows();
    if (historyFellow) {
      await loadHistory(historyFellow.id);
    }
  };

  const openHistory = (fellow) => {
    setHistoryFellow(fellow);
    setHistoryReflections([]);
    loadHistory(fellow.id);
  };

  const closeHistory = () => {
    setHistoryFellow(null);
    setHistoryReflections([]);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { fellowId, reflectionId } = deleteTarget;
    try {
      const res = await fetch(`/api/fellows/${fellowId}/pm-reflections/${reflectionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        toastSuccess("PM reflection deleted successfully!");
        setDeleteTarget(null);
        await loadRows();
        if (historyFellow) {
          await loadHistory(historyFellow.id);
        }
      } else {
        toastError(json.error || "Failed to delete PM reflection");
      }
    } catch (err) {
      console.error("Delete PM reflection error:", err);
      toastError("An error occurred while deleting the reflection");
    }
  };

  const renderLevel = (reflection, key) => {
    const level = reflection?.responses?.[key];
    if (!level) {
      return <span className="text-on-surface-variant/40 text-[11px]">—</span>;
    }
    return (
      <span
        title={level}
        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold ${
          LEVEL_STYLES[level] || "bg-surface-container text-on-surface-variant"
        }`}
      >
        {LEVEL_ABBR[level] || level.charAt(0)}
      </span>
    );
  };

  const renderMatrix = (reflection, key) => (
    <span
      title={key.replace("_", ", ")}
      className="inline-block w-6 h-6 rounded-full border border-black/10 shadow-sm"
      style={{ backgroundColor: reflection?.matrix?.[key] || "#d1d5db" }}
    ></span>
  );

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
      <Link
        href="/education/fellows"
        className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-3 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
          arrow_back
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest font-sans">
          Back to Fellows
        </span>
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="page-title text-on-surface">
            PM Reflection
          </h2>
          <p className="text-sm text-on-surface-variant mt-1 max-w-3xl leading-relaxed">
            Latest Leadership Development Journey Conversation reflection for each fellow. Use the
            actions to edit the latest reflection, add a new dated reflection, or review the full
            history.
          </p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          {exporting ? "Exporting..." : "Export"}
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-surface-container-highest bg-surface-container-lowest p-3 shadow-ambient font-sans sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="flex-1 min-w-0 sm:min-w-[200px]">
            <label
              htmlFor="pm-reflection-search"
              className="block text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide mb-1"
            >
              Search by Fellow Name
            </label>
            <div className="relative">
              <span className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                id="pm-reflection-search"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search fellow..."
                className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 sm:w-56">
              <label
                htmlFor="pm-reflection-sort"
                className="block text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide mb-1"
              >
                Sort By
              </label>
              <select
                id="pm-reflection-sort"
                value={`${sort.key}-${sort.dir}`}
                onChange={(e) => handleSortSelect(e.target.value)}
                className="w-full px-3 py-2 pr-9 rounded-lg border border-outline-variant bg-transparent text-sm font-semibold text-on-surface focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="name-asc">Fellow Name (A–Z)</option>
                <option value="name-desc">Fellow Name (Z–A)</option>
                <option value="date-desc">Latest Reflection (Newest)</option>
                <option value="date-asc">Latest Reflection (Oldest)</option>
              </select>
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-full border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors text-xs font-semibold cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant">
          <span className="font-semibold uppercase tracking-wide">Rating legend:</span>
          {Object.entries(LEVEL_ABBR).map(([level, abbr]) => (
            <span key={level} className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${
                  LEVEL_STYLES[level] || ""
                }`}
              >
                {abbr}
              </span>
              {level}
            </span>
          ))}
        </div>
      </div>

      <div className="md:hidden space-y-3">
        {pagedRows.map((row) => {
          const reflection = row.latestReflection;
          return (
            <div key={row.id} className="bg-surface-container-lowest rounded-xl border border-surface-container-highest p-4 shadow-ambient">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-on-surface break-words">{row.name}</h3>
                  <p className="text-xs text-on-surface-variant mt-1">
                    {reflection?.date ? formatDate(reflection.date) : "No reflection yet"}
                  </p>
                </div>
              </div>

              {reflection && (
                <details className="mt-3 rounded-lg border border-surface-container-high bg-surface-container-low/30">
                  <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-primary">
                    View competency ratings
                  </summary>
                  <div className="p-3 pt-1 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {COMPETENCY_CATEGORIES.map((category) => (
                        <div key={category.key} className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                            {category.label}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {Array.from({ length: CATEGORY_COUNT }, (_, i) => {
                              const key = `${category.prefix}${i + 1}`;
                              const level = reflection?.responses?.[key];
                              return (
                                <span key={key} className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${LEVEL_STYLES[level] || "bg-surface-container text-on-surface-variant"}`}>
                                  {category.prefix}{i + 1} {level ? LEVEL_ABBR[level] : "—"}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Skill / Will</p>
                      <div className="grid grid-cols-2 gap-1.5 mt-1">
                        {MATRIX_HEADERS.map((header) => (
                          <span key={header.key} className="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant" title={header.full}>
                            <span
                              className="w-3 h-3 rounded-full border border-black/10 shrink-0"
                              style={{ backgroundColor: reflection?.matrix?.[header.key] || "#d1d5db" }}
                            />
                            {header.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </details>
              )}

              {reflection?.notes && (
                <p className="mt-3 text-xs text-on-surface-variant break-words">{reflection.notes}</p>
              )}

              <div className="mt-3 pt-3 border-t border-surface-container-high flex flex-wrap items-center gap-3">
                <button
                  onClick={() => openEditForm(row.id, reflection)}
                  disabled={!reflection}
                  className="text-xs font-semibold text-primary hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Edit latest
                </button>
                <button
                  onClick={() => openAddForm(row.id)}
                  className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                >
                  Add new
                </button>
                <button
                  onClick={() => openHistory(row)}
                  disabled={!reflection}
                  className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  History
                </button>
              </div>
            </div>
          );
        })}
        {pagedRows.length === 0 && (
          <p className="text-center py-8 text-xs text-on-surface-variant">No fellows found.</p>
        )}
      </div>

      <section className="w-full min-w-0 bg-surface-container-lowest rounded-xl ambient-shadow overflow-hidden border border-surface-container-highest">
        <div className="hidden md:block overflow-x-auto">
          <table className="text-left border-collapse font-sans text-sm min-w-max">
            <thead>
              <tr className="bg-surface-container-low border-b border-surface-container-highest text-on-surface-variant text-[0.7rem] uppercase tracking-[0.05em] font-semibold">
                <SortHeader
                  rowSpan={2}
                  label="Fellow"
                  sortKey="name"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-5 py-3 sticky left-0 z-20 bg-surface-container-low border-r border-surface-container-highest min-w-[180px]"
                />
                {COMPETENCY_CATEGORIES.map((category) => (
                  <th
                    key={category.key}
                    colSpan={CATEGORY_COUNT}
                    className="px-3 py-3 text-center border-r border-surface-container-highest"
                  >
                    {category.label}
                  </th>
                ))}
                <th
                  colSpan={MATRIX_HEADERS.length}
                  className="px-3 py-3 text-center border-r border-surface-container-highest"
                >
                  Skill / Will Competency
                </th>
                <th
                  rowSpan={2}
                  className="px-5 py-3 border-r border-surface-container-highest min-w-[200px]"
                >
                  Notes
                </th>
                <th rowSpan={2} className="px-5 py-3 text-right min-w-[220px]">
                  Actions
                </th>
              </tr>
              <tr className="bg-surface-container-low border-b border-surface-container-highest text-on-surface-variant text-[0.7rem] uppercase tracking-[0.05em] font-semibold">
                {COMPETENCY_CATEGORIES.map((category) =>
                  Array.from({ length: CATEGORY_COUNT }, (_, i) => (
                    <th
                      key={`${category.prefix}${i + 1}`}
                      className="px-2 py-2 text-center w-10 border-r border-surface-container-highest"
                    >
                      {category.prefix}
                      {i + 1}
                    </th>
                  ))
                )}
                {MATRIX_HEADERS.map((header) => (
                  <th
                    key={header.key}
                    title={header.full}
                    className="px-2 py-2 text-center w-12 border-r border-surface-container-highest"
                  >
                    {header.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((row) => {
                const reflection = row.latestReflection;
                return (
                  <tr
                    key={row.id}
                    className="border-b border-surface-container-highest hover:bg-surface-container-low transition-colors"
                  >
                    <td className="px-5 py-3 sticky left-0 z-10 bg-surface-container-lowest font-semibold text-on-surface border-r border-surface-container-highest">
                      <div className="leading-tight">{row.name}</div>
                    </td>
                    {COMPETENCY_CATEGORIES.map((category) =>
                      Array.from({ length: CATEGORY_COUNT }, (_, i) => {
                        const key = `${category.prefix}${i + 1}`;
                        return (
                          <td
                            key={key}
                            className="px-2 py-3 text-center border-r border-surface-container-highest"
                          >
                            {renderLevel(reflection, key)}
                          </td>
                        );
                      })
                    )}
                    {MATRIX_HEADERS.map((header) => (
                      <td
                        key={header.key}
                        className="px-2 py-3 text-center border-r border-surface-container-highest"
                      >
                        {renderMatrix(reflection, header.key)}
                      </td>
                    ))}
                    <td className="px-5 py-3 border-r border-surface-container-highest align-top">
                      {reflection?.notes ? (
                        <p
                          title={reflection.notes}
                          className="text-xs text-on-surface-variant max-w-[240px] whitespace-normal break-words"
                        >
                          {reflection.notes}
                        </p>
                      ) : (
                        <span className="text-on-surface-variant/40 text-[11px]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 align-top">
                      <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                        <button
                          onClick={() => openEditForm(row.id, reflection)}
                          disabled={!reflection}
                          className="text-xs font-semibold text-primary hover:underline disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline cursor-pointer"
                        >
                          Edit latest
                        </button>
                        <button
                          onClick={() => openAddForm(row.id)}
                          className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                        >
                          Add new
                        </button>
                        <button
                          onClick={() => openHistory(row)}
                          disabled={!reflection}
                          className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          History
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={currentPage} totalItems={filteredRows.length} itemsPerPage={10} onPageChange={setCurrentPage} />

        {filteredRows.length === 0 && (
          <p className="hidden md:block text-center py-12 text-sm text-on-surface-variant font-sans">
            {rows.length === 0 ? "No fellows found." : "No fellows match your search."}
          </p>
        )}
      </section>

      {formFellowId && (
        <PMReflectionForm
          fellowId={formFellowId}
          reflection={editingReflection}
          token={token}
          onClose={closeForm}
          onSave={handleSaved}
        />
      )}

      {viewingReflection && (
        <PMReflectionViewer
          reflection={viewingReflection}
          onClose={() => setViewingReflection(null)}
        />
      )}

      {historyFellow && (
        <Modal
          title="Reflection History"
          subtitle={historyFellow.name}
          icon={<span className="material-symbols-outlined text-[20px]">history</span>}
          onClose={closeHistory}
          size="md"
          footer={
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
              <ModalActionButton
                onClick={() => {
                  openAddForm(historyFellow.id);
                }}
                className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                Add new
              </ModalActionButton>
              <ModalActionButton
                onClick={closeHistory}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
            {historyLoading ? (
              <div className="py-10 flex justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : historyReflections.length === 0 ? (
              <p className="py-8 text-center text-sm text-on-surface-variant">
                No reflections recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {historyReflections.map((reflection) => {
                  const matrixColors = reflection.matrix || {};
                  return (
                    <div
                      key={reflection.id}
                      className="bg-surface-container-lowest rounded-xl p-3 border border-outline-variant/10 flex justify-between items-start gap-3"
                    >
                      <button
                        onClick={() => setViewingReflection(reflection)}
                        className="text-left flex-1 cursor-pointer"
                      >
                        <p className="font-semibold text-on-surface text-sm">
                          {formatDate(reflection.date)}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          {MATRIX_HEADERS.map((header) => (
                            <span
                              key={header.key}
                              title={header.full}
                              className="w-5 h-5 rounded-full border border-black/10 shadow-sm"
                              style={{ backgroundColor: matrixColors[header.key] || "#d1d5db" }}
                            ></span>
                          ))}
                        </div>
                        {reflection.author?.name && (
                          <p className="text-xs text-on-surface-variant mt-2">
                            Reviewed by {reflection.author.name}
                          </p>
                        )}
                      </button>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            closeHistory();
                            openEditForm(historyFellow.id, reflection);
                          }}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {canDeleteRecords && (
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                fellowId: historyFellow.id,
                                reflectionId: reflection.id,
                              })
                            }
                            className="text-on-surface-variant hover:text-red-600 transition-colors cursor-pointer"
                            title="Delete reflection"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </Modal>
      )}

      <ConfirmDeleteModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete PM Reflection"
        message="Are you sure you want to delete this PM reflection? This action is permanent and cannot be undone."
      />
    </div>
  );
}
