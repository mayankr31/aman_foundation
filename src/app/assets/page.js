"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useConfirm } from "@/context/ConfirmContext";
import { formatDate } from "@/lib/date";
import { formatRoleLabel, isProgramStaffRole } from "@/lib/roles";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import {
  ASSET_STATUSES,
  ASSET_STATUS_CLASSES,
  formatAssetStatus,
  getActiveAssetAssignment,
  getAssetStatus,
  getLatestAssetAssignment,
} from "@/lib/assetConstants";
import {
  AssetAssignModal,
  AssetFormModal,
  AssetHistoryModal,
  AssetReturnModal,
} from "@/components/assets/AssetModals";

const SORT_ACCESSORS = {
  assetCode: (asset) => (asset.assetCode || "").toLowerCase(),
  name: (asset) => (asset.name || "").toLowerCase(),
  assignedTo: (asset) =>
    ((getActiveAssetAssignment(asset) || getLatestAssetAssignment(asset))?.user?.name || "").toLowerCase(),
  assignedBy: (asset) =>
    ((getActiveAssetAssignment(asset) || getLatestAssetAssignment(asset))?.assignedBy?.name || "").toLowerCase(),
  assignedOn: (asset) => {
    const assignment = getActiveAssetAssignment(asset) || getLatestAssetAssignment(asset);
    const time = assignment?.assignedAt ? new Date(assignment.assignedAt).getTime() : 0;
    return Number.isNaN(time) ? 0 : time;
  },
  status: (asset) => formatAssetStatus(getAssetStatus(asset)).toLowerCase(),
};

function SortHeader({ label, sortKey, sort, onSort, className = "" }) {
  const active = sort.key === sortKey;
  const ariaSort = active ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
  return (
    <th className={`py-2.5 text-[11px] uppercase tracking-wider ${className}`} aria-sort={ariaSort}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 font-bold transition-colors cursor-pointer ${
          active ? "text-on-surface" : "text-slate-500 hover:text-on-surface"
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

export default function AssetsPage() {
  const { token, user, can, canDeleteRecords } = useAuth();
  const confirm = useConfirm();
  const canWrite = can("assets", "WRITE");
  const isUnrestricted = user?.roleName === "ADMIN" || user?.roleName === "HR";
  const canSeeTeam = canWrite || isProgramStaffRole(user?.roleName);

  const [scope, setScope] = useState("mine");
  const [assets, setAssets] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState({ key: "assetCode", dir: "asc" });
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [assignAsset, setAssignAsset] = useState(null);
  const [returnAsset, setReturnAsset] = useState(null);
  const [historyAsset, setHistoryAsset] = useState(null);
  const initialScopeSet = useRef(false);

  useEffect(() => {
    if (!user || initialScopeSet.current) return;
    initialScopeSet.current = true;
    setScope(isUnrestricted ? "all" : canWrite ? "team" : "mine");
  }, [user, isUnrestricted, canWrite]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ scope });
        if (search.trim()) params.set("search", search.trim());
        if (statusFilter) params.set("status", statusFilter);
        const res = await fetch(`/api/assets?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load assets");
        if (!cancelled) setAssets(data.data || []);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, scope, search, statusFilter]);

  useEffect(() => {
    if (!token || !canWrite) return;
    let cancelled = false;
    fetch("/api/assets/assignable", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) setAssignableUsers(json.data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, canWrite]);

  const stats = useMemo(() => {
    const assigned = assets.filter((asset) => getActiveAssetAssignment(asset)).length;
    const returned = assets.length - assigned;
    const employees = new Set(
      assets
        .map((asset) => getActiveAssetAssignment(asset)?.userId)
        .filter(Boolean)
    ).size;
    return { total: assets.length, assigned, returned, employees };
  }, [assets]);

  const sortedAssets = useMemo(() => {
    const accessor = SORT_ACCESSORS[sort.key] || SORT_ACCESSORS.assetCode;
    const direction = sort.dir === "desc" ? -1 : 1;
    return [...assets].sort((a, b) => {
      const aValue = accessor(a);
      const bValue = accessor(b);
      if (aValue < bValue) return -1 * direction;
      if (aValue > bValue) return 1 * direction;
      return 0;
    });
  }, [assets, sort]);

  const { pageItems, currentPage, setCurrentPage } = usePagination(sortedAssets, 10);

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  };

  const refresh = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ scope });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/assets?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load assets");
      setAssets(data.data || []);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaved = () => refresh();

  const handleDeleteAsset = async (asset) => {
    const confirmed = await confirm({
      title: "Delete Asset",
      message: `Delete ${asset.name} (${asset.assetCode})? This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/assets/${asset.id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete asset");
      }
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
      if (historyAsset?.id === asset.id) setHistoryAsset(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const openCreate = () => {
    setEditingAsset(null);
    setFormOpen(true);
  };

  const openEdit = (asset) => {
    setEditingAsset(asset);
    setFormOpen(true);
  };

  const tabs = [
    { key: "mine", label: "My Assets" },
    ...(canSeeTeam && !isUnrestricted ? [{ key: "team", label: "Team Assets" }] : []),
    ...(isUnrestricted ? [{ key: "all", label: "All Assets" }] : []),
  ];

  const statCards = [
    { label: scope === "mine" ? "My Assets" : "Total Logged", value: stats.total, icon: "inventory_2", tone: "text-slate-700 bg-slate-100 dark:text-slate-300 dark:bg-slate-800" },
    { label: "Currently Assigned", value: stats.assigned, icon: "assignment_ind", tone: "text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-900/30" },
    { label: "Returned", value: stats.returned, icon: "assignment_return", tone: "text-slate-700 bg-slate-100 dark:text-slate-300 dark:bg-slate-800" },
    { label: "Employees Covered", value: stats.employees, icon: "group", tone: "text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-900/30" },
  ];

  return (
    <div className={pageContainerClass({ className: "space-y-5" })}>
      <Link
        href="/"
        className="group flex w-fit items-center gap-2 text-slate-500 transition-colors hover:text-teal-600"
      >
        <span className="material-symbols-outlined text-sm font-bold tracking-normal transition-transform group-hover:-translate-x-1">
          arrow_back
        </span>
        <span className="font-sans text-[11px] font-bold uppercase tracking-widest">Back to Dashboard</span>
      </Link>

      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-1.5 font-sans text-xs font-bold uppercase tracking-[0.05em] text-primary">
            Company Property
          </p>
          <h1 className="page-title text-on-surface">Asset Management</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-on-surface-variant">
            Company assets assigned to employees, with reporting-line controls and full history.
          </p>
        </div>
        {canWrite && (
          <button
            onClick={openCreate}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-container sm:w-auto"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Assign Asset
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 lg:flex lg:items-center lg:justify-between lg:gap-x-6 lg:gap-y-2.5">
        {statCards.map((card) => (
          <div key={card.label} className="flex min-w-0 items-center gap-2">
            <span className={`material-symbols-outlined rounded-lg p-1.5 text-[18px] ${card.tone}`}>
              {card.icon}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">{card.label}</p>
              <p className="text-lg font-bold leading-tight text-slate-900 dark:text-white">{card.value}</p>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-3 dark:border-slate-800 sm:p-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => {
                  setScope(tab.key);
                  setStatusFilter("");
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  scope === tab.key
                    ? "bg-primary text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row lg:ml-auto">
            <label className="relative flex-1 lg:w-64">
              <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">
                search
              </span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search asset ID, name, serial..."
                className="w-full rounded-full border border-slate-200 bg-white py-2 pl-9 pr-3 text-[13px] font-medium text-on-surface focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-full border border-slate-200 bg-white py-2 pl-3 pr-8 text-[13px] font-semibold text-on-surface dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">All statuses</option>
              {ASSET_STATUSES.filter((status) => scope !== "mine" || status === "ASSIGNED").map((status) => (
                <option key={status} value={status}>{formatAssetStatus(status)}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-14 text-center text-sm text-slate-500">Loading assets...</div>
        ) : assets.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300">inventory_2</span>
            <p className="mt-2 text-sm text-slate-500">
              {scope === "mine" ? "No assets are currently assigned to you." : "No assets found for this view."}
            </p>
            {canWrite && (
              <button onClick={openCreate} className="mt-4 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white">
                Assign the first asset
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="mobile-card-table w-full min-w-[980px] table-fixed border-collapse text-left font-sans text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <SortHeader label="Asset ID" sortKey="assetCode" sort={sort} onSort={toggleSort} className="w-[14%] px-3.5" />
                  <SortHeader label="Asset" sortKey="name" sort={sort} onSort={toggleSort} className="w-[19%] px-3.5" />
                  <SortHeader label="Assigned To" sortKey="assignedTo" sort={sort} onSort={toggleSort} className="w-[18%] px-3.5" />
                  <SortHeader label="Assigned By" sortKey="assignedBy" sort={sort} onSort={toggleSort} className="w-[14%] px-3.5" />
                  <SortHeader label="Assigned On" sortKey="assignedOn" sort={sort} onSort={toggleSort} className="w-[11%] px-3.5" />
                  <SortHeader label="Status" sortKey="status" sort={sort} onSort={toggleSort} className="w-[10%] px-3.5" />
                  <th className="w-[14%] px-3.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((asset) => {
                  const current = getActiveAssetAssignment(asset);
                  const latest = getLatestAssetAssignment(asset);
                  const display = current || latest;
                  const status = getAssetStatus(asset);
                  return (
                    <tr key={asset.id} className="border-b border-slate-100 align-top transition-colors last:border-none hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30">
                      <td data-label="Asset ID" className="py-3 px-3.5 font-mono text-xs font-bold text-on-surface break-words">
                        {asset.assetCode}
                      </td>
                      <td data-label="Asset" className="py-3 px-3.5">
                        <p className="text-[13px] font-bold text-on-surface break-words">{asset.name}</p>
                        <p className="mt-0.5 text-[11px] text-on-surface-variant break-words">
                          {asset.category || "Uncategorised"}
                          {asset.serialNumber ? ` · ${asset.serialNumber}` : ""}
                        </p>
                      </td>
                      <td data-label="Assigned To" className="py-3 px-3.5">
                        {display?.user ? (
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-on-surface break-words">{display.user.name}</p>
                            <p className="text-[11px] text-on-surface-variant break-words">
                              {formatRoleLabel(display.user.role)}
                              {display.user.employeeId ? ` · ${display.user.employeeId}` : ""}
                              {!current ? " · Returned" : ""}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td data-label="Assigned By" className="py-3 px-3.5 text-xs text-on-surface-variant break-words">
                        {display?.assignedBy?.name || "—"}
                      </td>
                      <td data-label="Assigned On" className="py-3 px-3.5 text-xs text-on-surface-variant">
                        {display ? formatDate(display.assignedAt) : "—"}
                      </td>
                      <td data-label="Status" className="py-3 px-3.5">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${ASSET_STATUS_CLASSES[status] || ""}`}>
                          {formatAssetStatus(status)}
                        </span>
                      </td>
                      <td data-label="Actions" className="py-3 px-3.5">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {!canWrite && (
                            <span className="text-[11px] font-semibold text-slate-400">View only</span>
                          )}
                          {canWrite && (
                            <>
                              <button
                                onClick={() => setHistoryAsset(asset)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                              >
                                History
                              </button>
                              <button
                                onClick={() => openEdit(asset)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-[11px] font-bold hover:bg-blue-100"
                              >
                                Edit
                              </button>
                              {current ? (
                                <button
                                  onClick={() => setReturnAsset(asset)}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-bold hover:bg-amber-100"
                                >
                                  Return
                                </button>
                              ) : (
                                <button
                                  onClick={() => setAssignAsset(asset)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100"
                                >
                                  Assign
                                </button>
                              )}
                              {current && (
                                <button
                                  onClick={() => setAssignAsset(asset)}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100"
                                >
                                  Reassign
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && (
          <Pagination
            currentPage={currentPage}
            totalItems={assets.length}
            itemsPerPage={10}
            onPageChange={setCurrentPage}
          />
        )}
      </div>

      <AssetFormModal
        open={formOpen}
        asset={editingAsset}
        assignableUsers={assignableUsers}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
        token={token}
      />
      <AssetAssignModal
        open={Boolean(assignAsset)}
        asset={assignAsset}
        assignableUsers={assignableUsers}
        onClose={() => setAssignAsset(null)}
        onSaved={handleSaved}
        token={token}
      />
      <AssetReturnModal
        open={Boolean(returnAsset)}
        asset={returnAsset}
        onClose={() => setReturnAsset(null)}
        onSaved={handleSaved}
        token={token}
      />
      <AssetHistoryModal
        open={Boolean(historyAsset)}
        asset={historyAsset}
        onClose={() => setHistoryAsset(null)}
        canDelete={canDeleteRecords}
        onDelete={handleDeleteAsset}
      />
    </div>
  );
}
