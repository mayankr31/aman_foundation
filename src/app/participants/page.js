"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import Pagination from "@/components/ui/Pagination";
import SearchableSelect from "@/components/ui/SearchableSelect";
import usePagination from "@/lib/usePagination";
import Avatar from "@/components/ui/Avatar";
import AddBeneficiaryModal from "@/components/AddBeneficiaryModal";

const TIER_LABELS = {
  "Tier 1": "Tier 1 (Critical)",
  "Tier 2": "Tier 2 (Progressing)",
  "Tier 3": "Tier 3 (Stable)",
};

function SortButton({ label, sortKey, sort, onSort, className = "" }) {
  const active = sort.key === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer bg-transparent border-none ${
        active ? "text-primary" : "text-on-surface-variant hover:text-on-surface"
      } ${className}`}
      title={`Sort by ${label}`}
    >
      {label}
      <span
        className={`material-symbols-outlined text-[14px] leading-none ${
          active ? "opacity-100" : "opacity-40"
        }`}
      >
        {active && sort.dir === "desc" ? "arrow_downward" : "arrow_upward"}
      </span>
    </button>
  );
}

function sortValue(item, key) {
  if (key === "resilienceScore") return item.resilienceScore;
  if (key === "tier") return item.tier || "";
  if (key === "district") return item.district || "";
  if (key === "location") return item.location || "";
  return item.name || "";
}

export default function BeneficiaryMasterDirectory() {
  const router = useRouter();
  const { token, user, can } = useAuth();
  const permissionsReady = Boolean(user?.permissions);
  const canAddParticipant = permissionsReady && can("livelihood", "WRITE");
  const [searchQuery, setSearchQuery] = useState("");
  const [tierFilter, setTierFilter] = useState("All Tiers");
  const [programFilter, setProgramFilter] = useState("All Programs");
  const [locationFilter, setLocationFilter] = useState("All Locations");
  const [districtFilter, setDistrictFilter] = useState("All Districts");
  const [migratedFilter, setMigratedFilter] = useState("All");
  const [sort, setSort] = useState({ key: "name", dir: "asc" });

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);

  const [beneficiaries, setBeneficiaries] = useState([]);
  const [livelihoodPrograms, setLivelihoodPrograms] = useState([]);

  const mapBeneficiaries = (data) =>
    data.map((b) => {
      // One program can have several enrolment rows (one per activity/component).
      // Dedupe by program id so the list shows each program only once.
      const programNames = [
        ...new Map(
          (b.livelihoodDetails || [])
            .filter((d) => d.program?.id || d.program?.name)
            .map((d) => [d.program?.id || d.program?.name, d.program?.name])
        ).values(),
      ].filter(Boolean);
      const schemeNames = (b.schemeEnrollments || [])
        .map((se) => se.scheme?.name)
        .filter(Boolean);

      // District is shown as its own column; location is the village/block or,
      // when those are missing, the free-text address.
      const district = (b.district || "").trim() || "—";
      const locationParts = [b.village, b.block]
        .map((value) => (value || "").trim())
        .filter(Boolean);
      const location =
        locationParts.join(", ") || (b.address || "").trim() || "—";

      return {
        id: b.id,
        enrolmentId: b.enrolmentId,
        name: b.name,
        photoUrl: b.photoUrl || null,
        district,
        location,
        householdSize: b.householdSize || 4,
        income: b.primaryIncomeType || "—",
        tier: b.tier,
        programs: programNames.length > 0 ? programNames : schemeNames,
        resilienceScore: b.resilienceIndex ?? null,
        isMigrated: b.isMigrated,
      };
    });

  const refreshBeneficiaries = async () => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch("/api/beneficiaries", { headers });
    const json = await res.json();
    if (json.success) {
      setBeneficiaries(mapBeneficiaries(json.data));
    }
  };

  useEffect(() => {
    async function loadData() {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const [res, progRes] = await Promise.all([
          fetch("/api/beneficiaries", { headers }),
          fetch("/api/livelihood/programs", { headers }),
        ]);
        const json = await res.json();
        const progJson = await progRes.json();

        if (progJson.success) {
          setLivelihoodPrograms(progJson.data.programs || []);
        }

        if (json.success) {
          setBeneficiaries(mapBeneficiaries(json.data));
        }
      } catch (err) {
        console.error("Failed to load data:", err);
      }
    }
    loadData();
  }, [token]);

  const clearFilters = () => {
    setSearchQuery("");
    setTierFilter("All Tiers");
    setProgramFilter("All Programs");
    setLocationFilter("All Locations");
    setDistrictFilter("All Districts");
    setMigratedFilter("All");
    setSort({ key: "name", dir: "asc" });
    setCurrentPage(1);
  };

  const locationOptions = useMemo(() => {
    const values = beneficiaries
      .map((b) => (b.location || "").split(",")[0].trim())
      .filter((value) => value && value !== "—");
    const unique = [...new Set(values)].sort((a, b) => a.localeCompare(b));
    return [
      { value: "All Locations", label: "All Locations" },
      ...unique.map((value) => ({ value, label: value })),
    ];
  }, [beneficiaries]);

  const districtOptions = useMemo(() => {
    const values = beneficiaries
      .map((b) => b.district)
      .filter((value) => value && value !== "—");
    const unique = [...new Set(values)].sort((a, b) => a.localeCompare(b));
    return [
      { value: "All Districts", label: "All Districts" },
      ...unique.map((value) => ({ value, label: value })),
    ];
  }, [beneficiaries]);

  const tierOptions = useMemo(() => {
    const values = [...new Set(beneficiaries.map((b) => b.tier).filter(Boolean))];
    const list =
      values.length > 0
        ? values.sort((a, b) => a.localeCompare(b))
        : Object.keys(TIER_LABELS);
    return [
      { value: "All Tiers", label: "All Tiers" },
      ...list.map((tier) => ({ value: tier, label: TIER_LABELS[tier] || tier })),
    ];
  }, [beneficiaries]);

  const programOptions = useMemo(
    () => [
      { value: "All Programs", label: "All Programs" },
      ...livelihoodPrograms.map((program) => ({
        value: program.name,
        label: program.name,
      })),
    ],
    [livelihoodPrograms]
  );

  const migratedOptions = [
    { value: "All", label: "All Status" },
    { value: "Not Migrated", label: "Not Migrated" },
    { value: "Migrated", label: "Migrated" },
  ];

  const filteredBeneficiaries = beneficiaries.filter((b) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      b.name.toLowerCase().includes(query) ||
      b.location.toLowerCase().includes(query) ||
      b.district.toLowerCase().includes(query) ||
      (b.enrolmentId && b.enrolmentId.toLowerCase().includes(query)) ||
      (b.id && b.id.toLowerCase().includes(query));

    const matchesTier = tierFilter === "All Tiers" || b.tier === tierFilter;

    const matchesProgram =
      programFilter === "All Programs" || b.programs.includes(programFilter);

    const matchesLocation =
      locationFilter === "All Locations" ||
      b.location.toLowerCase().includes(locationFilter.toLowerCase()) ||
      b.district.toLowerCase() === locationFilter.toLowerCase();

    const matchesDistrict =
      districtFilter === "All Districts" || b.district === districtFilter;

    const matchesMigrated =
      migratedFilter === "All" ||
      (migratedFilter === "Migrated" && b.isMigrated === true) ||
      (migratedFilter === "Not Migrated" && !b.isMigrated);

    return matchesSearch && matchesTier && matchesProgram && matchesLocation && matchesDistrict && matchesMigrated;
  });

  const sortedBeneficiaries = useMemo(() => {
    const direction = sort.dir === "asc" ? 1 : -1;
    return [...filteredBeneficiaries].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (left === null || left === undefined) return 1;
      if (right === null || right === undefined) return -1;
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return String(left).localeCompare(String(right), undefined, {
        numeric: true,
        sensitivity: "base",
      }) * direction;
    });
  }, [filteredBeneficiaries, sort]);

  const handleSort = (key) => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );
    setCurrentPage(1);
  };

  const {
    pageItems: paginatedBeneficiaries,
    currentPage,
    setCurrentPage,
  } = usePagination(sortedBeneficiaries, 10, { pageParam: "page" });

  const activeFilterCount = [
    searchQuery.trim() !== "",
    locationFilter !== "All Locations",
    districtFilter !== "All Districts",
    tierFilter !== "All Tiers",
    programFilter !== "All Programs",
    migratedFilter !== "All",
  ].filter(Boolean).length;

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
      {/* Back Link */}
      <Link
        href="/livelihood"
        className="flex items-center gap-2 text-on-surface-variant hover:text-teal-600 transition-colors mb-3 group w-fit"
      >
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
          arrow_back
        </span>
        <span className="text-[11px] font-bold uppercase tracking-widest font-sans">
          Back to Livelihood Hub
        </span>
      </Link>

      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-5 gap-3">
        <div className="min-w-0">
          <span className="text-primary text-[11px] uppercase tracking-[0.05em] font-bold mb-1 block font-sans">
            Livelihood Database
          </span>
          <h2 className="page-title text-on-surface">
            Participants Master Registry
          </h2>
          <p className="text-on-surface-variant mt-1 max-w-2xl text-sm">
            District, location, programs and resilience indexes for every household in Kalgachia, Assam.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0 font-sans">
          <div className="relative w-full md:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]">
              search
            </span>
            <input
              className="w-full pl-9 pr-4 py-2 bg-surface-container rounded-full border-none focus:ring-2 focus:ring-primary text-sm placeholder-on-surface-variant/70 focus:outline-none text-on-surface"
              placeholder="Search participants..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              type="search"
            />
          </div>

          <Link
            href="/participants/village-assessments"
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-primary/30 bg-surface-container-lowest text-primary hover:bg-primary/5 transition-colors font-semibold text-sm"
          >
            <span className="material-symbols-outlined text-sm">assignment</span>
            Village Assessments
          </Link>

          {canAddParticipant && (
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-primary text-on-primary rounded-full hover:shadow-[0_8px_24px_rgba(0,104,87,0.2)] transition-all font-semibold text-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">person_add</span>
              Add Participant
            </button>
          )}
        </div>
      </div>

      {/* Directory Table with filters */}
      <div
        className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-[0_8px_24px_rgba(25,28,29,0.04)] border border-outline-variant/10"
        data-list-page-param="page"
        data-list-detail-prefix="/participants/"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-outline-variant/10 font-sans">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="text-sm font-bold text-on-surface">Participant Registry</h3>
              <span className="text-[11px] font-semibold text-on-surface-variant">
                {filteredBeneficiaries.length} of {beneficiaries.length}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {activeFilterCount > 0 && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active
                </span>
              )}
              <button
                onClick={clearFilters}
                className="text-primary text-[11px] font-bold uppercase tracking-wider hover:underline cursor-pointer font-sans bg-transparent border-none"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
            <SearchableSelect
              value={locationFilter}
              onChange={(value) => { setLocationFilter(value || "All Locations"); setCurrentPage(1); }}
              options={locationOptions}
              placeholder="All Locations"
              searchPlaceholder="Search locations..."
              emptyText="No locations found"
              className="w-full [&>button]:rounded-full [&>button]:py-1.5 [&>button]:text-xs"
            />
            <SearchableSelect
              value={districtFilter}
              onChange={(value) => { setDistrictFilter(value || "All Districts"); setCurrentPage(1); }}
              options={districtOptions}
              placeholder="All Districts"
              searchPlaceholder="Search districts..."
              emptyText="No districts found"
              className="w-full [&>button]:rounded-full [&>button]:py-1.5 [&>button]:text-xs"
            />
            <SearchableSelect
              value={tierFilter}
              onChange={(value) => { setTierFilter(value || "All Tiers"); setCurrentPage(1); }}
              options={tierOptions}
              placeholder="All Tiers"
              searchPlaceholder="Search tiers..."
              className="w-full [&>button]:rounded-full [&>button]:py-1.5 [&>button]:text-xs"
            />
            <SearchableSelect
              value={programFilter}
              onChange={(value) => { setProgramFilter(value || "All Programs"); setCurrentPage(1); }}
              options={programOptions}
              placeholder="All Programs"
              searchPlaceholder="Search programs..."
              emptyText="No programs found"
              className="w-full [&>button]:rounded-full [&>button]:py-1.5 [&>button]:text-xs"
            />
            <SearchableSelect
              value={migratedFilter}
              onChange={(value) => { setMigratedFilter(value || "All"); setCurrentPage(1); }}
              options={migratedOptions}
              placeholder="All Status"
              searchPlaceholder="Search status..."
              className="w-full [&>button]:rounded-full [&>button]:py-1.5 [&>button]:text-xs"
            />
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="mobile-card-table w-full text-left border-collapse min-w-[960px] table-fixed font-sans">
            <thead>
              <tr className="text-[11px] uppercase tracking-widest text-on-surface-variant font-bold border-b border-surface-container">
                <th className="w-[20%] px-4 py-3">
                  <SortButton label="Participant" sortKey="name" sort={sort} onSort={handleSort} />
                </th>
                <th className="w-[14%] px-4 py-3">
                  <SortButton label="District" sortKey="district" sort={sort} onSort={handleSort} />
                </th>
                <th className="w-[16%] px-4 py-3">
                  <SortButton label="Location" sortKey="location" sort={sort} onSort={handleSort} />
                </th>
                <th className="w-[13%] px-4 py-3">
                  <SortButton label="Tier" sortKey="tier" sort={sort} onSort={handleSort} />
                </th>
                <th className="w-[18%] px-4 py-3">Program Linkage</th>
                <th className="w-[12%] px-4 py-3">
                  <SortButton label="KYR Index" sortKey="resilienceScore" sort={sort} onSort={handleSort} />
                </th>
                <th className="w-[7%] px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="text-sm font-medium">
              {paginatedBeneficiaries.map((b, index) => (
                <tr
                  key={b.id}
                  data-list-item-key={b.id}
                  onClick={() => router.push(`/participants/${encodeURIComponent(b.id)}`)}
                  className={`hover:bg-surface-container-low/50 transition-colors cursor-pointer ${
                    index > 0 ? "border-t border-surface-container-low" : ""
                  }`}
                >
                  <td data-label="" className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                        <Avatar src={b.photoUrl} name={b.name} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-on-surface truncate" title={b.name}>{b.name}</div>
                        <div className="text-[11px] text-on-surface-variant mt-0.5 truncate">ID: {b.enrolmentId}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="District" className="px-4 py-3.5">
                    <div className="text-on-surface font-semibold break-words">{b.district}</div>
                  </td>
                  <td data-label="Location" className="px-4 py-3.5">
                    <div className="text-on-surface font-semibold break-words" title={b.location}>{b.location}</div>
                    <div className="text-[11px] text-on-surface-variant mt-0.5 break-words">{b.income}</div>
                  </td>
                  <td data-label="Tier" className="px-4 py-3.5">
                    <span className="text-xs text-on-surface font-bold whitespace-nowrap">{b.tier}</span>
                  </td>
                  <td data-label="Program Linkage" className="px-4 py-3.5">
                    {b.programs.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {b.programs.slice(0, 2).map((p, i) => (
                          <span key={i} className="inline-block max-w-[150px] truncate align-bottom bg-primary-fixed/20 text-on-primary-fixed text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded" title={p}>
                            {p}
                          </span>
                        ))}
                        {b.programs.length > 2 && (
                          <span
                            className="bg-surface-container-high text-on-surface-variant text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                            title={b.programs.slice(2).join(", ")}
                          >
                            +{b.programs.length - 2}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-on-surface-variant">—</span>
                    )}
                  </td>
                  <td data-label="KYR Index" className="px-4 py-3.5">
                    {b.resilienceScore != null ? (
                      <div
                        className="flex items-center gap-1.5 font-bold"
                        title="Composite of the latest Adaptive, Absorptive and Transformative capacity surveys"
                      >
                        <span className="material-symbols-outlined text-sm text-primary">trending_up</span>
                        <span>{b.resilienceScore} / 100</span>
                      </div>
                    ) : (
                      <div
                        className="flex items-center gap-1.5 text-on-surface-variant"
                        title="Requires Adaptive, Absorptive and Transformative capacity surveys"
                      >
                        <span className="material-symbols-outlined text-sm">pending</span>
                        <span className="text-[11px] font-semibold">Not calculated</span>
                      </div>
                    )}
                  </td>
                  <td data-label="Actions" className="px-4 py-3.5 text-right">
                    <Link
                      href={`/participants/${encodeURIComponent(b.id)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-primary hover:bg-primary/5 px-2.5 py-1.5 rounded-full text-xs font-bold transition-all inline-block hover:underline cursor-pointer"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
              {filteredBeneficiaries.length === 0 && (
                <tr>
                  <td colSpan="7" className="text-center py-12 text-on-surface-variant text-sm font-sans">
                    {beneficiaries.length === 0
                      ? "No participants registered yet."
                      : "No participant records match the selected filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={currentPage} totalItems={sortedBeneficiaries.length} itemsPerPage={10} onPageChange={setCurrentPage} />
      </div>

      {/* Add Participant Modal */}
      {showAddModal && (
        <AddBeneficiaryModal
          onClose={() => setShowAddModal(false)}
          onCreated={refreshBeneficiaries}
        />
      )}
    </div>
  );
}
