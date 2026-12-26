"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import usePagination from "@/lib/usePagination";
import { formatDate } from "@/lib/date";
import { formatRoleLabel, isLeaveReviewer } from "@/lib/roles";
import OnLeaveToday from "@/components/OnLeaveToday";
import LeaveDetailsModal from "@/components/LeaveDetailsModal";
import HolidayManagerModal from "@/components/holidays/HolidayManagerModal";
import LeaveSelfServiceView from "@/components/leaves/LeaveSelfServiceView";
import {
  CALENDAR_QUARTERS,
  QUOTA_PERIODS,
  QUOTA_PERIOD_OPTIONS,
  getCalendarYearStart,
} from "@/lib/leavePolicy";

const POLICY_ADMIN_ROLES = ["ADMIN", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"];
const NO_SELF_APPLY_ROLES = ["ADMIN", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"];
const PERIOD_LOCKED_KEYS = ["COMP_OFF", "MATERNITY", "PATERNITY", "BEREAVEMENT", "LWP"];

function formatStoredDates(value) {
  return String(value || "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (match) => formatDate(match));
}

function emptyPolicyType() {
  return {
    name: "",
    code: "",
    quotaPeriod: QUOTA_PERIODS.CALENDAR_YEAR,
    annualQuota: "",
    quarterlyQuota: "",
    maxConsecutiveDays: "",
    maxConsecutiveMonths: "",
    minServiceDays: "",
    medicalCertificateAfterDays: "",
    validityDays: "",
    softMaxConsecutive: false,
    paid: true,
    holidayNameRequired: false,
    policyNote: "",
    active: true,
  };
}

function toNullableNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toQuotaNumber(value) {
  const number = toNullableNumber(value);
  return number == null ? 0 : number;
}

function getBalanceTypeValues(type, balanceQuarter) {
  const available = type?.available;
  const quarterData = balanceQuarter ? type?.quarters?.[balanceQuarter - 1] : null;
  const used = quarterData ? quarterData.used : type?.used || 0;
  const pending = quarterData ? quarterData.pending : type?.pending || 0;
  return { available, used, pending, quarters: type?.quarters };
}

function configPayload(config) {
  return {
    key: config.key,
    name: config.name,
    code: config.code || "",
    policyNote: config.policyNote || "",
    annualQuota: toQuotaNumber(config.annualQuota),
    quarterlyQuota: toNullableNumber(config.quarterlyQuota),
    quotaPeriod: config.quotaPeriod,
    maxConsecutiveDays: toNullableNumber(config.maxConsecutiveDays),
    maxConsecutiveMonths: toNullableNumber(config.maxConsecutiveMonths),
    softMaxConsecutive: !!config.softMaxConsecutive,
    minServiceDays: toNullableNumber(config.minServiceDays),
    medicalCertificateAfterDays: toNullableNumber(config.medicalCertificateAfterDays),
    validityDays: toNullableNumber(config.validityDays),
    paid: config.paid !== false,
    holidayNameRequired: !!config.holidayNameRequired,
    active: config.active !== false,
  };
}

export default function LeaveWorkflow() {
  const { token, user: currentUser, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const canWrite = can("leaves", "WRITE");
  const [leaves, setLeaves] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [rejectingLeaveId, setRejectingLeaveId] = useState(null);
  const [rejectionReasonText, setRejectionReasonText] = useState("");
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);
  const [viewingLeave, setViewingLeave] = useState(null);

  const [showPolicy, setShowPolicy] = useState(false);
  const [policyConfigs, setPolicyConfigs] = useState([]);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState("");
  const [showAddType, setShowAddType] = useState(false);
  const [newPolicyType, setNewPolicyType] = useState(emptyPolicyType());
  const [creatingType, setCreatingType] = useState(false);
  const [showHolidays, setShowHolidays] = useState(false);
  const [showBalances, setShowBalances] = useState(false);

  const currentYear = getCalendarYearStart();
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2];
  const [balanceYear, setBalanceYear] = useState(currentYear);
  const [balanceQuarter, setBalanceQuarter] = useState(0);
  const [balances, setBalances] = useState(null);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [balancesError, setBalancesError] = useState("");
  const [balanceSearch, setBalanceSearch] = useState("");

  const [leaveSearch, setLeaveSearch] = useState("");
  const [leaveSort, setLeaveSort] = useState({ key: "created", dir: "desc" });

  const triggerToast = (msg, type = "success") => toast[type](msg);

  const canReview = isLeaveReviewer(currentUser?.roleName || currentUser?.role);
  const canManagePolicy = POLICY_ADMIN_ROLES.includes(currentUser?.roleName);
  const canManageHolidays = ["ADMIN", "HR", "EXECUTIVE_DIRECTOR", "SUPER_ADMIN"].includes(
    currentUser?.roleName
  );

  const balanceColumns = balances?.columns || [];
  const balanceQuery = balanceSearch.trim().toLowerCase();
  const balanceRows = (balances?.rows || []).filter(({ user }) => {
    if (!balanceQuery) return true;
    return `${user.name || ""} ${formatRoleLabel(user.role)} ${user.department || ""}`
      .toLowerCase()
      .includes(balanceQuery);
  });
  const {
    pageItems: pagedBalanceRows,
    currentPage: balancePage,
    setCurrentPage: setBalancePage,
  } = usePagination(balanceRows, 8, { pageParam: "balancePage" });

  const toggleLeaveSort = (key) => {
    setLeaveSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "created" ? "desc" : "asc" }
    );
  };

  const sortedLeaveRows = useMemo(() => {
    const query = leaveSearch.trim().toLowerCase();
    const filtered = leaves.filter((leave) => {
      if (!query) return true;
      return [leave.user?.name, formatRoleLabel(leave.user?.role), leave.type, leave.status, leave.reason]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });

    return [...filtered].sort((a, b) => {
      let aValue;
      let bValue;
      switch (leaveSort.key) {
        case "applicant":
          aValue = a.user?.name || "";
          bValue = b.user?.name || "";
          break;
        case "role":
          aValue = formatRoleLabel(a.user?.role);
          bValue = formatRoleLabel(b.user?.role);
          break;
        case "type":
          aValue = a.type || "";
          bValue = b.type || "";
          break;
        case "dates":
          aValue = new Date(a.startDate || a.createdAt || 0).getTime();
          bValue = new Date(b.startDate || b.createdAt || 0).getTime();
          break;
        case "status":
          aValue = a.status || "";
          bValue = b.status || "";
          break;
        default:
          aValue = new Date(a.createdAt || 0).getTime();
          bValue = new Date(b.createdAt || 0).getTime();
      }
      const comparison =
        typeof aValue === "number" && typeof bValue === "number"
          ? aValue - bValue
          : String(aValue).localeCompare(String(bValue), undefined, { sensitivity: "base" });
      return leaveSort.dir === "asc" ? comparison : -comparison;
    });
  }, [leaves, leaveSearch, leaveSort]);

  const { pageItems: pagedLeaves, currentPage, setCurrentPage } = usePagination(sortedLeaveRows, 10);

  const sortIndicator = (key) => {
    if (leaveSort.key !== key) return "↕";
    return leaveSort.dir === "asc" ? "▲" : "▼";
  };

  const renderLeaveSortHeader = (label, key, className = "") => (
    <th className={`py-3 px-4 ${className}`}>
      <button
        type="button"
        onClick={() => toggleLeaveSort(key)}
        className="inline-flex items-center gap-1.5 text-inherit font-semibold uppercase tracking-wide transition-colors hover:text-primary cursor-pointer"
        aria-label={`Sort by ${label}`}
      >
        {label}
        <span className={`text-[10px] ${leaveSort.key === key ? "text-primary" : "text-on-surface-variant/50"}`}>
          {sortIndicator(key)}
        </span>
      </button>
    </th>
  );

  const fetchLeaves = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/leaves", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setLeaves(data.data || []);
      }
    } catch (err) {
      triggerToast("Error fetching leaves", "error");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchLeaves();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const fetchBalances = async (year) => {
    setBalancesLoading(true);
    setBalancesError("");
    try {
      const res = await fetch(`/api/leaves/balances?year=${year}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to load leave balances");
      setBalances(data.data || null);
    } catch (err) {
      setBalancesError(err.message || "Unable to load leave balances");
    } finally {
      setBalancesLoading(false);
    }
  };

  useEffect(() => {
    if (token && canReview && showBalances) {
      fetchBalances(balanceYear);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, canReview, showBalances, balanceYear]);

  const fetchPolicy = async () => {
    try {
      const res = await fetch("/api/leaves/config", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setPolicyConfigs(data.data || []);
      else triggerToast(data.error || "Failed to load leave policy", "error");
    } catch (err) {
      triggerToast(err.message || "Failed to load leave policy", "error");
    }
  };

  const openPolicy = () => {
    setPolicyError("");
    setShowAddType(false);
    setNewPolicyType(emptyPolicyType());
    fetchPolicy();
    setShowPolicy(true);
  };

  const updatePolicyConfig = (index, patch) => {
    setPolicyConfigs((prev) =>
      prev.map((config, configIndex) => (configIndex === index ? { ...config, ...patch } : config))
    );
    setPolicyError("");
  };

  const policyHasErrors = policyConfigs.some((config) => {
    if (!String(config.name || "").trim()) return true;
    const nonNegativeFields = [
      config.annualQuota,
      config.quarterlyQuota,
      config.minServiceDays,
      config.medicalCertificateAfterDays,
    ];
    if (
      nonNegativeFields.some((value) => {
        if (value === "" || value === null || value === undefined) return false;
        const number = Number(value);
        return !Number.isFinite(number) || number < 0;
      })
    ) {
      return true;
    }
    const positiveFields = [config.maxConsecutiveDays, config.maxConsecutiveMonths, config.validityDays];
    if (
      positiveFields.some((value) => {
        if (value === "" || value === null || value === undefined) return false;
        const number = Number(value);
        return !Number.isFinite(number) || number < 1;
      })
    ) {
      return true;
    }
    return (
      config.maxConsecutiveMonths !== "" &&
      config.maxConsecutiveMonths !== null &&
      config.maxConsecutiveMonths !== undefined &&
      Number(config.maxConsecutiveMonths) > 12
    );
  });

  const savePolicy = async () => {
    if (policyHasErrors) {
      triggerToast("Please correct the highlighted policy values.", "error");
      return;
    }
    setSavingPolicy(true);
    setPolicyError("");
    try {
      const res = await fetch("/api/leaves/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ configs: policyConfigs.map(configPayload) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save policy");
      setPolicyConfigs(data.data || []);
      triggerToast("Leave policy updated");
      setShowPolicy(false);
    } catch (err) {
      setPolicyError(err.message || "Failed to save policy");
      triggerToast(err.message || "Failed to save policy", "error");
    } finally {
      setSavingPolicy(false);
    }
  };

  const createLeaveType = async () => {
    if (!String(newPolicyType.name || "").trim()) {
      setPolicyError("Leave type name is required.");
      return;
    }
    setCreatingType(true);
    setPolicyError("");
    try {
      const res = await fetch("/api/leaves/config", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(configPayload(newPolicyType)),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create leave type");
      await fetchPolicy();
      setNewPolicyType(emptyPolicyType());
      setShowAddType(false);
      triggerToast("Leave type added");
    } catch (err) {
      setPolicyError(err.message || "Failed to create leave type");
      triggerToast(err.message || "Failed to create leave type", "error");
    } finally {
      setCreatingType(false);
    }
  };

  const deleteLeaveType = async (config) => {
    if (config.isSystem) return;
    const confirmed = await confirm({
      title: "Delete Leave Type",
      message: `Delete "${config.name}"? Types with existing requests can only be deactivated.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/leaves/config?key=${encodeURIComponent(config.key)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete leave type");
      setPolicyConfigs((prev) => prev.filter((item) => item.key !== config.key));
      triggerToast("Leave type deleted");
    } catch (err) {
      triggerToast(err.message || "Failed to delete leave type", "error");
    }
  };

  const handleUpdateStatus = async (leaveId, newStatus, rejectionReason = null) => {
    try {
      const res = await fetch(`/api/leaves/${leaveId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          ...(rejectionReason && { rejectionReason }),
        }),
      });
      if (res.ok) {
        triggerToast(`Leave ${newStatus.toLowerCase()} successfully`);
        fetchLeaves();
      } else {
        const errorData = await res.json();
        triggerToast(errorData.error || "Failed to update leave", "error");
      }
    } catch (err) {
      triggerToast("Error updating leave", "error");
    }
  };

  const handleRejectClick = (leaveId) => {
    setRejectingLeaveId(leaveId);
    setRejectionReasonText("");
  };

  const submitRejection = async () => {
    if (!rejectionReasonText.trim()) {
      triggerToast("Rejection reason is required.", "error");
      return;
    }
    setIsSubmittingRejection(true);
    await handleUpdateStatus(rejectingLeaveId, "REJECTED", rejectionReasonText);
    setIsSubmittingRejection(false);
    setRejectingLeaveId(null);
    setRejectionReasonText("");
  };

  const renderNumberInput = (config, index, field, label, { min = 0, placeholder = "" } = {}) => (
    <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
      {label}
      <input
        type="number"
        min={min}
        step="1"
        value={config[field] ?? ""}
        placeholder={placeholder}
        onChange={(event) => updatePolicyConfig(index, { [field]: event.target.value })}
        className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
      />
    </label>
  );

  const renderCheckbox = (config, index, field, label) => (
    <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
      <input
        type="checkbox"
        checked={config[field] === true}
        onChange={(event) => updatePolicyConfig(index, { [field]: event.target.checked })}
        className="accent-primary w-4 h-4"
      />
      {label}
    </label>
  );

  return (
    <div className={pageContainerClass({ className: "flex-grow flex flex-col overflow-y-auto" })}>
      <Link href="/" className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit">
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">arrow_back</span>
        <span className="text-[10px] font-bold uppercase tracking-widest font-sans">Back to Dashboard</span>
      </Link>

      {!canReview ? (
        <LeaveSelfServiceView />
      ) : (
      <>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-primary text-xs uppercase tracking-[0.05em] font-bold mb-2 block font-sans">
            {canReview ? "Administration Module" : "Self Service"}
          </p>
          <h2 className="page-title text-on-surface">
            {canReview ? "Leave Management" : "My Leaves"}
          </h2>
        </div>
      </div>

      {canReview && <OnLeaveToday className="mb-6" />}

      {canReview && showBalances && (
        <Modal
          title="Staff Leave Balances"
          subtitle="Approved requests count as taken. Pending requests reduce the available balance."
          onClose={() => setShowBalances(false)}
          size="xl"
          footer={
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-semibold text-on-surface-variant">
                {balanceRows.length} employee{balanceRows.length === 1 ? "" : "s"}
              </span>
              <ModalActionButton
                type="button"
                onClick={() => setShowBalances(false)}
                className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                type="search"
                value={balanceSearch}
                onChange={(event) => setBalanceSearch(event.target.value)}
                placeholder="Search employee, role or department"
                className="w-full sm:max-w-xs px-3 py-2 text-sm rounded-full border border-outline-variant bg-transparent focus:outline-none focus:border-primary"
                aria-label="Search staff leave balances"
              />
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:items-center">
                <select
                  value={balanceYear}
                  onChange={(event) => setBalanceYear(Number(event.target.value))}
                  className="w-full sm:w-auto px-3 py-2 pr-9 text-sm font-bold rounded-full border border-outline-variant bg-transparent focus:outline-none focus:border-primary"
                  aria-label="Leave balance year"
                >
                  {yearOptions.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
                <select
                  value={balanceQuarter}
                  onChange={(event) => setBalanceQuarter(Number(event.target.value))}
                  className="w-full sm:w-auto px-3 py-2 pr-9 text-sm font-bold rounded-full border border-outline-variant bg-transparent focus:outline-none focus:border-primary"
                  aria-label="Leave balance quarter"
                >
                  <option value={0}>Full year</option>
                  {CALENDAR_QUARTERS.map((quarter) => (
                    <option key={quarter.quarter} value={quarter.quarter}>
                      {quarter.label} ({quarter.months})
                    </option>
                  ))}
                </select>
              </div>
              {balanceQuarter > 0 && (
                <p className="text-xs text-on-surface-variant sm:ml-auto">
                  Showing Q{balanceQuarter} usage. “Left” is the full-year balance.
                </p>
              )}
            </div>

            {balancesError && (
              <div className="flex items-center justify-between gap-3 bg-rose-50 text-rose-700 text-sm px-3 py-2 rounded-lg">
                <span>{balancesError}</span>
                <button
                  type="button"
                  onClick={() => fetchBalances(balanceYear)}
                  className="font-bold underline"
                >
                  Retry
                </button>
              </div>
            )}

            {balancesLoading && !balances ? (
              <p className="text-sm text-on-surface-variant py-6 text-center">Loading leave balances…</p>
            ) : balanceRows.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-6 text-center">
                {balances
                  ? balanceQuery
                    ? "No employees match this search."
                    : "No team members report to you."
                  : "No leave balance data available."}
              </p>
            ) : (
              <>
                <div className="hidden w-full overflow-x-auto rounded-xl border border-outline-variant/20 md:block">
                  <table className="w-full min-w-[760px] table-auto border-collapse text-left font-sans text-sm">
                    <thead>
                      <tr className="bg-surface-container-low/60 text-on-surface-variant text-xs uppercase tracking-wide font-semibold">
                        <th className="min-w-[180px] px-3 py-3 align-bottom">Employee</th>
                        <th className="min-w-[130px] px-3 py-3 align-bottom">Role</th>
                        {balanceColumns.map((column) => (
                          <th key={column.key} className="min-w-[150px] px-3 py-3 align-bottom whitespace-normal break-words">
                            {column.name}
                          </th>
                        ))}
                        <th className="min-w-[130px] px-3 py-3 align-bottom whitespace-normal break-words">Comp Off</th>
                        <th className="min-w-[150px] px-3 py-3 align-bottom whitespace-normal break-words">Paid Leave Available</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedBalanceRows.map((row, rowIndex) => (
                        <tr
                          key={row.user.id}
                          className={`border-t border-surface-container/70 transition-colors hover:bg-surface-container-low/50 ${
                            rowIndex % 2 === 1 ? "bg-surface-container-low/40" : ""
                          }`}
                        >
                          <td className="px-3 py-3.5 align-top">
                            <div className="font-semibold text-sm text-on-surface break-words">{row.user.name}</div>
                            <div className="text-xs text-on-surface-variant break-words">{row.user.department || "—"}</div>
                          </td>
                          <td className="px-3 py-3.5 align-top text-xs text-on-surface-variant break-words">
                            {formatRoleLabel(row.user.role)}
                          </td>
                          {balanceColumns.map((column) => {
                            const values = getBalanceTypeValues(row.types[column.key], balanceQuarter);
                            return (
                              <td key={column.key} className="px-3 py-3.5 align-top tabular-nums">
                                {values.available == null ? (
                                  <span className="text-xs text-on-surface-variant">
                                    {values.used ? `${values.used} taken` : "—"}
                                  </span>
                                ) : (
                                  <div className="flex flex-col gap-0.5">
                                    <span className="text-sm font-bold text-on-surface">{values.available} left</span>
                                    <span className="text-xs text-on-surface-variant">
                                      {values.used} taken{values.pending > 0 ? ` · ${values.pending} pending` : ""}
                                    </span>
                                  </div>
                                )}
                                {Array.isArray(values.quarters) && values.quarters.length > 0 && (
                                  <div className="mt-1.5 grid grid-cols-2 gap-1">
                                    {values.quarters.map((quarter) => (
                                      <span
                                        key={quarter.quarter}
                                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded text-center tabular-nums ${
                                          balanceQuarter === quarter.quarter
                                            ? "bg-primary/10 text-primary"
                                            : "bg-surface-container text-on-surface-variant"
                                        }`}
                                        title={
                                          quarter.quota != null
                                            ? `${quarter.available} of ${quarter.quota} day(s) left in ${quarter.label}`
                                            : undefined
                                        }
                                      >
                                        {quarter.label} {quarter.used}
                                        {quarter.quota != null ? `/${quarter.quota}` : ""}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-3.5 align-top tabular-nums">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-bold text-on-surface">
                                {row.compOff.available} available
                              </span>
                              {row.compOff.used > 0 && (
                                <span className="text-xs text-on-surface-variant">
                                  {row.compOff.used} used
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 align-top tabular-nums">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-bold text-primary">{row.totals.paidAvailable} left</span>
                              <span className="text-xs text-on-surface-variant">{row.totals.paidUsed} taken</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 md:hidden">
                  {pagedBalanceRows.map((row) => (
                    <div
                      key={row.user.id}
                      className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-3.5 shadow-ambient"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-on-surface break-words">{row.user.name}</p>
                          <p className="text-xs text-on-surface-variant break-words">{row.user.department || "—"}</p>
                        </div>
                        <span className="shrink-0 max-w-[45%] rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant text-right break-words">
                          {formatRoleLabel(row.user.role)}
                        </span>
                      </div>

                      <div className="mt-3 divide-y divide-outline-variant/10">
                        {balanceColumns.map((column) => {
                          const values = getBalanceTypeValues(row.types[column.key], balanceQuarter);
                          return (
                            <div key={column.key} className="py-2.5 first:pt-0">
                              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                                <span className="text-xs font-semibold text-on-surface-variant break-words">
                                  {column.name}
                                </span>
                                <div className="text-right tabular-nums">
                                  {values.available == null ? (
                                    <span className="text-xs text-on-surface-variant">
                                      {values.used ? `${values.used} taken` : "—"}
                                    </span>
                                  ) : (
                                    <>
                                      <p className="text-sm font-bold text-on-surface">{values.available} left</p>
                                      <p className="text-[11px] text-on-surface-variant">
                                        {values.used} taken{values.pending > 0 ? ` · ${values.pending} pending` : ""}
                                      </p>
                                    </>
                                  )}
                                </div>
                              </div>
                              {Array.isArray(values.quarters) && values.quarters.length > 0 && (
                                <div className="mt-1.5 grid grid-cols-4 gap-1">
                                  {values.quarters.map((quarter) => (
                                    <span
                                      key={quarter.quarter}
                                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded text-center tabular-nums ${
                                        balanceQuarter === quarter.quarter
                                          ? "bg-primary/10 text-primary"
                                          : "bg-surface-container text-on-surface-variant"
                                      }`}
                                      title={
                                        quarter.quota != null
                                          ? `${quarter.available} of ${quarter.quota} day(s) left in ${quarter.label}`
                                          : undefined
                                      }
                                    >
                                      {quarter.label} {quarter.used}
                                      {quarter.quota != null ? `/${quarter.quota}` : ""}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        <div className="py-2.5">
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                            <span className="text-xs font-semibold text-on-surface-variant">Comp Off</span>
                            <div className="text-right tabular-nums">
                              <p className="text-sm font-bold text-on-surface">{row.compOff.available} available</p>
                              {row.compOff.used > 0 && (
                                <p className="text-[11px] text-on-surface-variant">{row.compOff.used} used</p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="py-2.5 last:pb-0">
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                            <span className="text-xs font-semibold text-on-surface-variant">Paid Leave Available</span>
                            <div className="text-right tabular-nums">
                              <p className="text-sm font-bold text-primary">{row.totals.paidAvailable} left</p>
                              <p className="text-[11px] text-on-surface-variant">{row.totals.paidUsed} taken</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <Pagination
              currentPage={balancePage}
              totalItems={balanceRows.length}
              itemsPerPage={8}
              onPageChange={setBalancePage}
              className="px-0 border-t-0"
            />
          </div>
        </Modal>
      )}

      <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-ambient border border-outline-variant/10 min-h-[450px]">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <h3 className="font-headline font-bold text-xl text-on-surface">Leave Requests</h3>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            {canWrite && !NO_SELF_APPLY_ROLES.includes(currentUser?.roleName) && (
              <Link
                href="/hr/leaves/apply"
                className="text-center text-xs font-bold bg-primary text-white border border-primary px-3 py-1.5 rounded-full hover:bg-primary-container transition-colors"
              >
                Apply for Leave
              </Link>
            )}
            {canReview && (
              <button
                type="button"
                onClick={() => setShowBalances(true)}
                className="text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-full hover:bg-indigo-100 transition-colors"
              >
                Staff Leave Balances
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHolidays(true)}
              className="text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 px-3 py-1.5 rounded-full hover:bg-sky-100 transition-colors"
            >
              {canManageHolidays ? "Manage Holidays" : "Holiday Calendar"}
            </button>
            {canManagePolicy && (
              <button
                onClick={openPolicy}
                className="text-xs font-bold bg-primary/10 text-primary border border-primary/20 px-3 py-1.5 rounded-full hover:bg-primary/20 transition-colors"
              >
                Leave Policy
              </button>
            )}
            <span className="col-span-2 sm:col-span-1 text-center text-xs text-on-surface-variant bg-surface-container px-2.5 py-1 rounded-full font-semibold">
              {sortedLeaveRows.length} Request{sortedLeaveRows.length !== 1 && "s"}
            </span>
          </div>
        </div>

        <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="search"
            value={leaveSearch}
            onChange={(event) => setLeaveSearch(event.target.value)}
            placeholder="Search by employee, type, status or reason..."
            className="w-full sm:max-w-sm px-4 py-2 rounded-full border border-outline-variant bg-transparent text-xs text-on-surface focus:outline-none focus:border-primary"
            aria-label="Search leave requests"
          />
          <span className="text-xs text-on-surface-variant">{sortedLeaveRows.length} record(s)</span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="mobile-card-table w-full min-w-[900px] table-fixed text-left border-collapse font-sans text-sm">
            <thead>
              <tr className="border-b border-surface-container text-on-surface-variant font-semibold">
                {renderLeaveSortHeader("Applicant", "applicant", "w-[15%]")}
                {renderLeaveSortHeader("Role", "role", "w-[11%]")}
                {renderLeaveSortHeader("Type", "type", "w-[16%]")}
                {renderLeaveSortHeader("Dates", "dates", "w-[14%]")}
                <th className="w-[20%] py-3 px-4">Reason</th>
                {renderLeaveSortHeader("Status", "status", "w-[12%]")}
                <th className="w-[12%] py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedLeaves.map((leave) => {
                return (
                  <tr
                    key={leave.id}
                    onClick={() => setViewingLeave(leave)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setViewingLeave(leave);
                      }
                    }}
                    tabIndex={0}
                    className="border-b border-surface-container last:border-none hover:bg-surface-container-low/50 focus:bg-surface-container-low/50 focus:outline-none cursor-pointer transition-colors"
                  >
                    <td data-label="" className="py-4 px-4 font-bold text-on-surface break-words align-top">{leave.user?.name || "Unknown"}</td>
                    <td data-label="Role" className="py-4 px-4 text-xs font-semibold text-slate-500 break-words align-top">{formatRoleLabel(leave.user?.role)}</td>
                    <td data-label="Type" className="py-4 px-4 text-xs text-on-surface-variant break-words align-top">
                      <div>{leave.type}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {leave.compOffWorkedDate && (
                          <span className="text-[9px] text-amber-700 font-semibold bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded">
                            Worked: {formatDate(leave.compOffWorkedDate)}
                          </span>
                        )}
                        {leave.holidayName && (
                          <span className="text-[9px] text-sky-700 font-semibold bg-sky-50 border border-sky-100 px-1.5 py-0.5 rounded">
                            Holiday: {leave.holidayName}
                          </span>
                        )}
                        {leave.medicalCertificateRequired && (
                          <span className="text-[9px] text-rose-700 font-semibold bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded">
                            Medical certificate at office
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Dates" className="py-4 px-4 font-mono text-xs break-words align-top">{formatStoredDates(leave.dates)}</td>
                    <td data-label="Reason" className="py-4 px-4 align-top">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setViewingLeave(leave);
                        }}
                        title={leave.reason || "No reason provided"}
                        className="block w-full max-w-full truncate text-left text-xs text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                      >
                        {leave.reason || "—"}
                      </button>
                    </td>
                    <td data-label="Status" className="py-4 px-4">
                      <div className="flex flex-col gap-1.5 items-start">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                          leave.status === "APPROVED" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" :
                          leave.status === "REJECTED" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400" :
                          "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        }`}>
                          {leave.status}
                        </span>
                        {leave.status === "REJECTED" && leave.rejectionReason && (
                          <span
                            className="text-[10px] text-rose-600 dark:text-rose-400 font-medium bg-rose-50 dark:bg-rose-900/10 px-2 py-1 rounded-lg border border-rose-100 dark:border-rose-900/30 max-w-[150px] line-clamp-2 overflow-hidden"
                            title={leave.rejectionReason}
                          >
                            <span className="font-bold">Reason:</span> {leave.rejectionReason}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Actions" className="py-4 px-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            setViewingLeave(leave);
                          }}
                          className="px-3 py-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                          title="View leave details"
                        >
                          View
                        </button>
                        {canWrite && leave.status === "PENDING" && leave.userId !== currentUser?.id && (
                          <>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleUpdateStatus(leave.id, "APPROVED");
                              }}
                              className="px-3 py-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400 dark:hover:bg-emerald-900/40 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              title="Approve"
                            >
                              Approve
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleRejectClick(leave.id);
                              }}
                              className="px-3 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/40 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              title="Reject"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sortedLeaveRows.length === 0 && !isLoading && (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-on-surface-variant">
                    {leaveSearch ? "No leave requests match this search." : "No leave requests found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={currentPage} totalItems={sortedLeaveRows.length} itemsPerPage={10} onPageChange={setCurrentPage} />
      </div>

      {showPolicy && (
        <Modal
          title="Leave Policy"
          subtitle="Configure entitlements and limits. Built-in types keep their core behaviour; custom types can be added for future needs."
          onClose={() => setShowPolicy(false)}
          size="lg"
          footer={
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <ModalActionButton onClick={() => setShowPolicy(false)} className="px-4 py-2 rounded-full text-sm font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer">Cancel</ModalActionButton>
              <ModalActionButton onClick={savePolicy} disabled={savingPolicy || policyHasErrors} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold hover:bg-primary-container transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer">
                {savingPolicy ? "Saving..." : "Save Policy"}
              </ModalActionButton>
            </div>
          }
        >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                {policyConfigs.length} leave type(s)
              </p>
              <button
                onClick={() => {
                  setShowAddType((prev) => !prev);
                  setPolicyError("");
                }}
                className="text-xs font-bold bg-primary text-white px-3 py-1.5 rounded-full hover:bg-primary-container transition-colors"
              >
                {showAddType ? "Close Add Form" : "+ Add Leave Type"}
              </button>
            </div>

            {policyError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                {policyError}
              </div>
            )}

            {showAddType && (
              <div className="mb-5 rounded-xl border border-primary/20 bg-primary/5 p-3 sm:p-4">
                <p className="text-sm font-bold text-on-surface mb-3">New Leave Type</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant sm:col-span-2">
                    Name
                    <input
                      type="text"
                      value={newPolicyType.name}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder="e.g. Study Leave"
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Short code
                    <input
                      type="text"
                      value={newPolicyType.code}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, code: event.target.value }))}
                      placeholder="e.g. STL"
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Period
                    <select
                      value={newPolicyType.quotaPeriod}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, quotaPeriod: event.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    >
                      {QUOTA_PERIOD_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Entitlement (days / year)
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newPolicyType.annualQuota}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, annualQuota: event.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  {newPolicyType.quotaPeriod === QUOTA_PERIODS.CALENDAR_YEAR && (
                    <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      Quarterly quota (days)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={newPolicyType.quarterlyQuota}
                        onChange={(event) => setNewPolicyType((prev) => ({ ...prev, quarterlyQuota: event.target.value }))}
                        placeholder="Optional per-quarter cap"
                        className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                      />
                    </label>
                  )}
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Max consecutive days
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={newPolicyType.maxConsecutiveDays}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, maxConsecutiveDays: event.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Min service days
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newPolicyType.minServiceDays}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, minServiceDays: event.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Certificate after (days)
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newPolicyType.medicalCertificateAfterDays}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, medicalCertificateAfterDays: event.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface"
                    />
                  </label>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant sm:col-span-2 lg:col-span-4">
                    Policy note
                    <textarea
                      rows="2"
                      value={newPolicyType.policyNote}
                      onChange={(event) => setNewPolicyType((prev) => ({ ...prev, policyNote: event.target.value }))}
                      placeholder="Shown to employees when applying"
                      className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface resize-none"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
                    <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      <input
                        type="checkbox"
                        checked={newPolicyType.paid}
                        onChange={(event) => setNewPolicyType((prev) => ({ ...prev, paid: event.target.checked }))}
                        className="accent-primary w-4 h-4"
                      />
                      Paid leave
                    </label>
                    <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      <input
                        type="checkbox"
                        checked={newPolicyType.softMaxConsecutive}
                        onChange={(event) => setNewPolicyType((prev) => ({ ...prev, softMaxConsecutive: event.target.checked }))}
                        className="accent-primary w-4 h-4"
                      />
                      Consecutive limit is a warning
                    </label>
                    <button
                      onClick={createLeaveType}
                      disabled={creatingType}
                      className="ml-auto px-4 py-2 rounded-full bg-primary text-white text-xs font-bold hover:bg-primary-container transition-colors disabled:opacity-60"
                    >
                      {creatingType ? "Adding..." : "Add Leave Type"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3 mb-6">
              {policyConfigs.map((config, index) => (
                <div key={config.key} className="rounded-xl border border-outline-variant/20 p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={config.name}
                        onChange={(event) => updatePolicyConfig(index, { name: event.target.value })}
                        className="min-w-[180px] flex-1 sm:flex-none px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-bold text-on-surface"
                      />
                      <input
                        type="text"
                        value={config.code || ""}
                        onChange={(event) => updatePolicyConfig(index, { code: event.target.value })}
                        placeholder="Code"
                        className="w-20 px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-xs font-bold uppercase text-on-surface"
                      />
                      <span className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant bg-surface-container px-2 py-1 rounded-full">
                        {config.isSystem ? "Built-in" : "Custom"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {renderCheckbox(config, index, "active", "Active")}
                      {!config.isSystem && (
                        <button
                          onClick={() => deleteLeaveType(config)}
                          className="text-[10px] font-bold text-rose-600 hover:text-rose-700"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      Period
                      {config.quotaPeriod === QUOTA_PERIODS.CREDIT ? (
                        <input
                          type="text"
                          value="Compensatory credit"
                          disabled
                          className="mt-1 w-full px-3 py-2 border border-outline-variant/20 rounded-lg bg-surface-container/50 text-sm font-normal normal-case tracking-normal text-on-surface-variant"
                        />
                      ) : (
                        <select
                          value={config.quotaPeriod}
                          disabled={PERIOD_LOCKED_KEYS.includes(config.key)}
                          onChange={(event) => updatePolicyConfig(index, { quotaPeriod: event.target.value })}
                          className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface disabled:opacity-70"
                        >
                          {QUOTA_PERIOD_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      )}
                    </label>
                    {renderNumberInput(config, index, "annualQuota", "Entitlement (days / year)")}
                    {config.quotaPeriod === QUOTA_PERIODS.CALENDAR_YEAR &&
                      renderNumberInput(config, index, "quarterlyQuota", "Quarterly quota (days)")}
                    {renderNumberInput(config, index, "maxConsecutiveDays", "Max consecutive days", { min: 1 })}
                    {renderNumberInput(config, index, "maxConsecutiveMonths", "Max consecutive months", { min: 1 })}
                    {renderNumberInput(config, index, "minServiceDays", "Min service days")}
                    {renderNumberInput(config, index, "medicalCertificateAfterDays", "Certificate after (days)")}
                    {renderNumberInput(config, index, "validityDays", "Validity days")}
                    <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4 pt-1">
                      {renderCheckbox(config, index, "paid", "Paid leave")}
                      {renderCheckbox(config, index, "softMaxConsecutive", "Consecutive limit is a warning")}
                      {renderCheckbox(config, index, "holidayNameRequired", "Holiday name required")}
                    </div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant sm:col-span-2 lg:col-span-4">
                      Policy note
                      <textarea
                        rows="2"
                        value={config.policyNote || ""}
                        onChange={(event) => updatePolicyConfig(index, { policyNote: event.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-outline-variant/40 rounded-lg bg-transparent text-sm font-normal normal-case tracking-normal text-on-surface resize-none"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {policyHasErrors && (
              <p className="text-[11px] font-semibold text-rose-600 mb-2">
                Check leave type names and numeric policy values before saving.
              </p>
            )}
        </Modal>
      )}

      {viewingLeave && (
        <LeaveDetailsModal
          leave={viewingLeave}
          onClose={() => setViewingLeave(null)}
          canReview={canReview && viewingLeave.userId !== currentUser?.id}
          onApprove={async (leave) => {
            await handleUpdateStatus(leave.id, "APPROVED");
            setViewingLeave(null);
          }}
          onReject={(leave) => {
            setViewingLeave(null);
            handleRejectClick(leave.id);
          }}
        />
      )}

      {rejectingLeaveId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-2xl sm:rounded-[2rem] shadow-2xl w-full max-w-lg p-4 sm:p-8 relative max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6 border-b border-outline-variant/10 pb-4">
              <h3 className="text-xl font-headline font-bold text-on-surface">Provide Rejection Reason</h3>
              <button onClick={() => setRejectingLeaveId(null)} className="p-2 rounded-full hover:bg-surface-container transition-colors cursor-pointer text-on-surface-variant hover:text-on-surface">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="space-y-4 mb-6 font-sans">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Reason</label>
              <textarea
                rows="4"
                value={rejectionReasonText}
                onChange={(event) => setRejectionReasonText(event.target.value)}
                placeholder="Why is this leave being rejected?"
                className="w-full px-4 py-3 border border-outline-variant rounded-xl focus:outline-none focus:border-rose-500 bg-transparent text-sm text-on-surface resize-none"
              ></textarea>
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-3 sm:gap-4 sm:justify-end pt-4 border-t border-outline-variant/10">
              <button onClick={() => setRejectingLeaveId(null)} className="px-4 py-2 rounded-full text-sm font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer">Cancel</button>
              <button
                onClick={submitRejection}
                disabled={isSubmittingRejection}
                className="px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 transition-transform flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {isSubmittingRejection ? "Rejecting..." : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}

      <HolidayManagerModal
        open={showHolidays}
        onClose={() => setShowHolidays(false)}
        canManage={canManageHolidays}
        token={token}
      />
      </>
      )}
    </div>
  );
}
