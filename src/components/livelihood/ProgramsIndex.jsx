"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useLivelihoodTypes } from "@/lib/useLivelihoodTypes";
import LivelihoodTypesModal from "@/components/LivelihoodTypesModal";
import EditProgramModal from "@/components/EditProgramModal";
import AddProgramModal from "@/components/livelihood/AddProgramModal";
import Pagination from "@/components/ui/Pagination";
import { pageContainerClass } from "@/components/ui/PageContainer";
import SearchableSelect from "@/components/ui/SearchableSelect";
import usePagination from "@/lib/usePagination";

const TONE = {
  FARM: {
    tag: "bg-emerald-100 text-emerald-700",
    stat: "text-emerald-600",
  },
  NON_FARM: {
    tag: "bg-amber-100 text-amber-700",
    stat: "text-amber-600",
  },
  MIXED: {
    tag: "bg-primary/10 text-primary",
    stat: "text-primary",
  },
};

const ALL_TYPES = "__all__";

function ComponentChips({ components, getTypeConfig }) {
  if (!components || components.length === 0) return null;
  const shown = components.slice(0, 3);
  const extra = components.length - shown.length;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((component) => {
        const config = getTypeConfig(component.typeKey);
        return (
          <span
            key={component.typeKey}
            className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface-variant"
          >
            {config?.label || component.typeKey}
          </span>
        );
      })}
      {extra > 0 && (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface-variant">
          +{extra}
        </span>
      )}
    </div>
  );
}

export default function ProgramsIndex({ category, title, description, addLabel, typeCategory }) {
  const { token, canDeleteRecords, can } = useAuth();
  const { types, getTypeConfig, refresh: refreshTypes } = useLivelihoodTypes(token);
  const [programs, setPrograms] = useState([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showTypesModal, setShowTypesModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState(ALL_TYPES);
  const [editProgram, setEditProgram] = useState(null);

  const tone = TONE[category] || TONE.MIXED;
  const canEditPrograms =
    canDeleteRecords || can("livelihood-farm", "WRITE") || can("livelihood-non-farm", "WRITE");

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`/api/livelihood/programs?category=${category}`, { headers });
        const json = await res.json();
        if (json.success) setPrograms(json.data.programs || []);
      } catch (err) {
        console.error("Failed to load programs:", err);
      }
      setLoading(false);
    }
    load();
  }, [token, category, refreshTrigger]);

  const typeOptions = useMemo(() => {
    const sourceTypes = (types || []).filter((type) => {
      if (typeCategory) return type.category === typeCategory;
      if (category === "FARM" || category === "NON_FARM") return type.category === category;
      return true;
    });
    const options = sourceTypes
      .filter((type) => type.active !== false)
      .map((type) => ({
        value: type.key,
        label: type.label || getTypeConfig?.(type.key)?.label || type.key,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return [{ value: ALL_TYPES, label: "All activity types" }, ...options];
  }, [types, typeCategory, category, getTypeConfig]);

  const filteredPrograms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return programs.filter((program) => {
      if (typeFilter !== ALL_TYPES) {
        const hasType = (program.components || []).some(
          (component) => component.typeKey === typeFilter
        );
        if (!hasType) return false;
      }
      if (!query) return true;
      return (
        (program.name || "").toLowerCase().includes(query) ||
        (program.description || "").toLowerCase().includes(query)
      );
    });
  }, [programs, searchQuery, typeFilter]);

  const { pageItems: pagedPrograms, currentPage, setCurrentPage } = usePagination(
    filteredPrograms,
    9,
    { pageParam: "page" }
  );

  let totalParticipants = 0;
  let totalTarget = 0;
  let totalComponents = 0;
  programs.forEach((p) => {
    totalParticipants += p._count?.assignments || 0;
    totalComponents += p.components?.length || 0;
    (p.components || []).forEach((c) => {
      totalTarget += c.target || 0;
    });
  });

  return (
    <div className={pageContainerClass({ className: "flex-1" })}>
      <Link
        href="/livelihood"
        className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors mb-3 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
          arrow_back
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest">Back to Livelihood Hub</span>
      </Link>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="page-title text-on-surface">{title}</h2>
            <p className="page-description mt-1.5">{description}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:shrink-0">
            {typeCategory && (
              <button
                onClick={() => setShowTypesModal(true)}
                className="justify-center text-primary hover:bg-primary/10 px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 sm:gap-2 cursor-pointer border border-primary/20 bg-transparent"
              >
                <span className="material-symbols-outlined text-sm">category</span>Manage Types
              </button>
            )}
            <button
              onClick={() => setShowAddModal(true)}
              className="justify-center bg-primary text-white px-3 sm:px-4 py-2 rounded-full text-xs font-semibold hover:bg-primary-container transition-all flex items-center gap-1.5 sm:gap-2 shadow-lg shadow-primary/30 active:scale-95 cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-sm">add_box</span>
              {addLabel || "Add Program"}
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
          <div className="min-w-0 bg-surface-container-lowest rounded-lg px-3 py-3 sm:px-4 sm:py-3.5 shadow-ambient border border-outline-variant/10">
            <span className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.05em] text-on-surface-variant block font-bold">
              Active Programs
            </span>
            <span className={`block text-lg sm:text-2xl font-bold mt-1 break-words ${tone.stat}`}>{programs.length}</span>
          </div>
          <div className="min-w-0 bg-surface-container-lowest rounded-lg px-3 py-3 sm:px-4 sm:py-3.5 shadow-ambient border border-outline-variant/10">
            <span className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.05em] text-on-surface-variant block font-bold">
              Total Participants
            </span>
            <span className="block text-lg sm:text-2xl font-bold text-on-surface mt-1 break-words">{totalParticipants}</span>
          </div>
          <div className="col-span-2 sm:col-span-1 min-w-0 bg-surface-container-lowest rounded-lg px-3 py-3 sm:px-4 sm:py-3.5 shadow-ambient border border-outline-variant/10">
            <span className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.05em] text-on-surface-variant block font-bold">
              {category === "MIXED" ? "Activities" : "Total Target"}
            </span>
            <span className="block text-lg sm:text-2xl font-bold text-on-surface mt-1 break-words">
              {category === "MIXED"
                ? totalComponents.toLocaleString("en-IN")
                : totalTarget.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        {/* Programs Grid */}
        <div className="bg-surface-container-lowest rounded-lg p-4 sm:p-5 shadow-ambient border border-outline-variant/10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
            <h3 className="text-base font-bold text-on-surface">{title} Overview</h3>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 sm:min-w-[220px]">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search programs..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant/30 bg-transparent text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>
              <SearchableSelect
                value={typeFilter}
                onChange={(value) => {
                  setTypeFilter(value || ALL_TYPES);
                  setCurrentPage(1);
                }}
                options={typeOptions}
                placeholder="All activity types"
                searchPlaceholder="Search activity types..."
                className="sm:w-56"
              />
              <span className="text-[11px] font-semibold text-on-surface-variant whitespace-nowrap">
                {filteredPrograms.length} program{filteredPrograms.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-on-surface-variant text-center py-8">Loading...</p>
          ) : programs.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-8 italic">
              No programs yet. Click &ldquo;{addLabel || "Add Program"}&rdquo; to create one.
            </p>
          ) : filteredPrograms.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-8 italic">
              No programs match your search or filter.
            </p>
          ) : (
            <div
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              data-list-page-param="page"
              data-list-detail-prefix="/livelihood/programs/"
            >
              {pagedPrograms.map((prog) => {
                const components = prog.components || [];
                const single = components.length === 1 ? components[0] : null;
                const singleConfig = single ? getTypeConfig(single.typeKey) : null;
                return (
                  <div
                    key={prog.id}
                    className="p-4 border border-surface-container-high rounded-xl bg-surface-container-low/20 hover:bg-surface-container-low transition-colors relative group flex flex-col"
                  >
                    {canEditPrograms && (
                      <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            setEditProgram(prog);
                          }}
                          className="p-1.5 rounded-full hover:bg-primary/10 text-on-surface-variant hover:text-primary transition-colors cursor-pointer border-none bg-transparent"
                          title="Edit program"
                        >
                          <span className="material-symbols-outlined text-sm">edit</span>
                        </button>
                      </div>
                    )}
                    <Link
                      href={`/livelihood/programs/${prog.id}`}
                      data-list-item-key={prog.id}
                      className="no-underline text-left block flex-1"
                    >
                      <span className={`inline-block pr-14 px-2.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold ${tone.tag}`}>
                        {components.length > 1
                          ? prog.category === "MIXED"
                            ? "Integrated"
                            : "Combined"
                          : singleConfig?.label || prog.type || "Program"}
                      </span>
                      <h4
                        className="font-bold text-sm text-on-surface mt-1.5 line-clamp-1 break-words"
                        title={prog.name}
                      >
                        {prog.name}
                      </h4>
                      <p
                        className="text-xs text-on-surface-variant mt-1 leading-snug line-clamp-2 break-words"
                        title={prog.description || ""}
                      >
                        {prog.description || "—"}
                      </p>
                      <div className="mt-2">
                        <ComponentChips components={components} getTypeConfig={getTypeConfig} />
                      </div>
                      <div className="grid grid-cols-2 gap-3 border-t border-surface-container-high pt-3 mt-3 text-xs font-semibold">
                        <div className="min-w-0">
                          <p className="text-on-surface-variant font-bold uppercase tracking-wider text-[10px]">
                            {components.length > 1 ? "Activities" : "Target"}
                          </p>
                          <p className="text-on-surface font-bold mt-0.5 truncate">
                            {components.length > 1
                              ? `${components.length} types`
                              : single?.target
                                ? `${single.target} ${singleConfig?.programTargetUnit || "units"}`
                                : "—"}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-on-surface-variant font-bold uppercase tracking-wider text-[10px]">
                            Participants
                          </p>
                          <p className="text-primary font-bold mt-0.5 truncate">
                            {prog._count?.assignments || 0} Families
                          </p>
                        </div>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
          <Pagination
            currentPage={currentPage}
            totalItems={filteredPrograms.length}
            itemsPerPage={9}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {showAddModal && (
        <AddProgramModal
          category={category}
          onClose={() => setShowAddModal(false)}
          onCreated={() => setRefreshTrigger((p) => p + 1)}
        />
      )}

      {editProgram && (
        <EditProgramModal
          program={editProgram}
          onClose={() => setEditProgram(null)}
          onSaved={() => setRefreshTrigger((p) => p + 1)}
        />
      )}

      {showTypesModal && typeCategory && (
        <LivelihoodTypesModal
          category={typeCategory}
          token={token}
          onClose={() => setShowTypesModal(false)}
          onChanged={refreshTypes}
        />
      )}
    </div>
  );
}
