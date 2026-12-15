"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { formatDate } from "@/lib/date";
import Avatar from "@/components/ui/Avatar";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";

function addressOf(fellow) {
  return (fellow.address || "").trim();
}

function districtOf(fellow) {
  return (fellow.district || "").trim();
}

function SortHeader({ label, column, sort, onSort, className = "" }) {
  const active = sort.key === column;
  return (
    <th
      scope="col"
      className={`px-4 py-3 font-semibold ${className}`}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 uppercase tracking-[0.05em] transition-colors cursor-pointer hover:text-primary ${
          active ? "text-primary" : ""
        }`}
      >
        <span>{label}</span>
        <span className="material-symbols-outlined text-[14px]">
          {active ? (sort.dir === "asc" ? "arrow_upward" : "arrow_downward") : "unfold_more"}
        </span>
      </button>
    </th>
  );
}

export default function FellowsModule() {
  const { token, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user?.roleName === "FELLOW") {
      router.replace("/profile");
    }
  }, [user, router]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("All");
  const [sort, setSort] = useState({ key: "name", dir: "asc" });
  const [fellows, setFellows] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchFellowsData = useCallback(async () => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const fellowRes = await fetch("/api/fellows", { headers });
    const fellowJson = await fellowRes.json();
    return {
      fellows: fellowJson.success ? fellowJson.data : null,
    };
  }, [token]);

  useEffect(() => {
    let active = true;
    fetchFellowsData()
      .then(({ fellows: f }) => {
        if (!active) return;
        if (f) setFellows(f);
      })
      .catch((err) => console.error("Failed to load fellows:", err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchFellowsData]);

  const districts = useMemo(() => {
    const values = [...new Set(fellows.map(districtOf).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
    return ["All", ...values];
  }, [fellows]);

  const filteredFellows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return fellows.filter((f) => {
      const matchesSearch =
        !query ||
        (f.name || "").toLowerCase().includes(query) ||
        addressOf(f).toLowerCase().includes(query) ||
        districtOf(f).toLowerCase().includes(query) ||
        (f.email || "").toLowerCase().includes(query);
      const matchesDistrict = selectedDistrict === "All" || districtOf(f) === selectedDistrict;
      return matchesSearch && matchesDistrict;
    });
  }, [fellows, searchQuery, selectedDistrict]);

  const sortedFellows = useMemo(() => {
    const direction = sort.dir === "asc" ? 1 : -1;
    const sortValue = (fellow) => {
      switch (sort.key) {
        case "address":
          return addressOf(fellow).toLowerCase();
        case "district":
          return districtOf(fellow).toLowerCase();
        case "name":
        default:
          return (fellow.name || "").toLowerCase();
      }
    };
    return [...filteredFellows].sort((a, b) => {
      const left = sortValue(a);
      const right = sortValue(b);
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return String(left).localeCompare(String(right), undefined, { sensitivity: "base" }) * direction;
    });
  }, [filteredFellows, sort]);

  const {
    pageItems: paginatedFellows,
    currentPage,
    setCurrentPage,
  } = usePagination(sortedFellows, 10, { pageParam: "page" });

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
    setCurrentPage(1);
  };

  const handleExport = async () => {
    const rows = sortedFellows.map((f) => ({
      "Name": f.name,
      "Email": f.email || "",
      "Phone": f.phone || "",
      "Address": addressOf(f),
      "District": f.district || "",
      "Assigned Schools": (f.schools || []).map((s) => s.name).join(", "),
      "Assigned Students": f.studentCount ?? 0,
      "LDJC": f.ldjcCount ?? 0,
      "Joined Date": formatDate(f.createdAt, ""),
    }));

    const imported = await import("xlsx");
    const XLSX = imported.default || imported;
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Fellows");
    XLSX.writeFile(workbook, `fellows_export_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  return (
    <div className={pageContainerClass({ className: "overflow-x-hidden" })}>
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

      <div className="mb-4">
        <h2 className="page-title text-on-surface mb-1">
          Fellows
        </h2>
        <p className="page-description">
          Monitor fellows across all active educational districts near Kalgachia, Assam.
        </p>
      </div>

      <div
        className="bg-surface-container-lowest rounded-xl ambient-shadow border border-surface-container-highest overflow-hidden"
        data-list-page-param="page"
        data-list-detail-prefix="/education/fellows/"
      >
        {/* Search, filter and export toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 border-b border-surface-container-low">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]">
                search
              </span>
              <input
                className="w-full pl-10 pr-4 py-2 bg-surface-container rounded-full border-none focus:ring-2 focus:ring-primary text-sm placeholder-on-surface-variant/70 transition-shadow"
                placeholder="Search fellows..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                type="text"
              />
            </div>

            <div className="relative w-full sm:w-auto">
              <select
                value={selectedDistrict}
                onChange={(e) => { setSelectedDistrict(e.target.value); setCurrentPage(1); }}
                aria-label="Filter by district"
                className="w-full sm:w-auto pl-4 pr-10 py-2 bg-surface-container rounded-full border-none focus:ring-2 focus:ring-primary text-sm transition-shadow appearance-none cursor-pointer text-on-surface font-sans font-medium"
              >
                {districts.map((d) => (
                  <option key={d} value={d} className="bg-surface-container text-on-surface">
                    {d === "All" ? "All Districts" : d}
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]">
                expand_more
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs font-semibold text-on-surface-variant whitespace-nowrap">
              {sortedFellows.length} {sortedFellows.length === 1 ? "fellow" : "fellows"}
            </span>
            <button
              type="button"
              onClick={handleExport}
              className="bg-surface-container text-on-surface px-4 py-2 rounded-full text-sm font-semibold hover:bg-surface-container-high transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="mobile-card-table w-full min-w-[720px] table-fixed text-left border-collapse font-sans">
            <thead>
              <tr className="bg-surface-container-low/60 border-b border-surface-container-highest text-on-surface-variant text-[11px] uppercase tracking-[0.05em] font-semibold">
                <SortHeader label="Name" column="name" sort={sort} onSort={toggleSort} className="w-[35%] pl-4 sm:pl-6" />
                <SortHeader label="Address" column="address" sort={sort} onSort={toggleSort} className="w-[40%]" />
                <th scope="col" className="w-[25%] px-4 pr-6 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {paginatedFellows.map((f, i) => {
                const profileHref = `/education/fellows/${encodeURIComponent(f.name.replace(/\s+/g, "-"))}`;
                return (
                  <tr
                    key={f.id || f.name || i}
                    data-list-item-key={f.id || f.name}
                    onClick={() => router.push(profileHref)}
                    className="border-b border-surface-container-low last:border-none hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                  >
                    <td data-label="" className="px-4 py-3 pl-4 sm:pl-6 font-semibold text-on-surface">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-bold">
                          <Avatar src={f.avatar} name={f.name} />
                        </div>
                        <div className="min-w-0">
                          <span className="break-words">{f.name}</span>
                          {f.email && (
                            <p className="text-[11px] font-normal text-on-surface-variant truncate">{f.email}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Address" className="px-4 py-3 text-sm text-on-surface-variant break-words">
                      {addressOf(f) || "—"}
                    </td>
                    <td data-label="Actions" className="px-4 py-3 pr-6 text-right">
                      <div className="flex items-center justify-end gap-4">
                        <Link
                          href={profileHref}
                          onClick={(e) => e.stopPropagation()}
                          className="text-primary hover:text-primary-container text-sm font-semibold transition-colors cursor-pointer"
                        >
                          View Profile
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && sortedFellows.length === 0 && (
                <tr>
                  <td colSpan="3" className="text-center py-10 text-sm text-on-surface-variant">
                    No fellows match your search.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan="3" className="text-center py-10 text-sm text-on-surface-variant">
                    Loading fellows...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={sortedFellows.length}
          itemsPerPage={10}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
