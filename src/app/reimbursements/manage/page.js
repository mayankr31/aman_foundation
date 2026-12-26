"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { formatDate } from "@/lib/date";
import DateInput from "@/components/ui/DateInput";
import { formatINR, PAYMENT_MODES, REIMBURSEMENT_STATUSES, formatRoleLabel } from "@/lib/reimbursementCategories";
import usePagination from "@/lib/usePagination";
import Pagination from "@/components/ui/Pagination";
import ReimbursementStatusBadge from "@/components/reimbursements/ReimbursementStatusBadge";
import ReimbursementSummary from "@/components/reimbursements/ReimbursementSummary";
import Modal from "@/components/ui/Modal";
import SearchableSelect from "@/components/ui/SearchableSelect";

const FILTERS = ["ALL", ...REIMBURSEMENT_STATUSES];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount", label: "Highest amount" },
  { value: "title", label: "Title A–Z" },
];

function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function ReimbursementManagementPage() {
  const { token, user, isInitializing, can } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();

  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [selected, setSelected] = useState(null);
  const [actionMode, setActionMode] = useState(null);
  const [lineAmounts, setLineAmounts] = useState({});
  const [verificationNotes, setVerificationNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [paymentForm, setPaymentForm] = useState({
    reimbursedAmount: "",
    paymentMode: "Bank Transfer",
    reimbursedAt: todayInput(),
    paymentReference: "",
    paymentNotes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const canAct = can("reimbursement-management", "WRITE");
  const isAdmin = user?.roleName === "ADMIN";
  const isAccountant = user?.roleName === "ACCOUNTANT";

  useEffect(() => {
    if (isInitializing) return;

    if (!user) {
      router.replace("/");
      return;
    }
    if (!can("reimbursement-management")) {
      router.replace("/");
      return;
    }
    if (!token) return;

    let cancelled = false;
    const loadClaims = async () => {
      try {
        const res = await fetch("/api/reimbursements?scope=manage", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (cancelled) return;
        if (json.success) {
          setClaims(json.data || []);
        } else {
          toast.error(json.error || "Failed to load reimbursement claims.");
        }
      } catch (error) {
        if (cancelled) return;
        console.error("Fetch reimbursement management error:", error);
        toast.error("Failed to load reimbursement claims.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadClaims();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user, isInitializing]);

  const staffOptions = useMemo(
    () => Array.from(new Set(claims.map((claim) => claim.user?.name).filter(Boolean))).sort(),
    [claims]
  );

  const filteredClaims = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = claims.filter((claim) => {
      const matchesStatus = statusFilter === "ALL" || claim.status === statusFilter;
      const matchesStaff = staffFilter === "All" || claim.user?.name === staffFilter;
      const matchesSearch =
        !query ||
        (claim.title || "").toLowerCase().includes(query) ||
        (claim.purpose || "").toLowerCase().includes(query) ||
        (claim.user?.name || "").toLowerCase().includes(query);
      return matchesStatus && matchesStaff && matchesSearch;
    });
    switch (sortBy) {
      case "oldest":
        return filtered.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      case "amount":
        return filtered.sort((a, b) => Number(b.totalClaimed || 0) - Number(a.totalClaimed || 0));
      case "title":
        return filtered.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
      default:
        return filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
  }, [claims, statusFilter, staffFilter, searchQuery, sortBy]);

  const { pageItems, currentPage, setCurrentPage } = usePagination(filteredClaims, 10);

  const totals = useMemo(() => {
    return claims.reduce(
      (accumulator, claim) => {
        const claimed = Number(claim.totalClaimed || 0);
        if (claim.status === "PENDING") {
          accumulator.pending += claimed;
          accumulator.pendingCount += 1;
        }
        if (claim.status === "VERIFIED") {
          accumulator.verified += Number(claim.totalApproved ?? claimed);
          accumulator.verifiedCount += 1;
        }
        if (claim.status === "APPROVED") {
          accumulator.approved += Number(claim.totalApproved ?? claimed);
          accumulator.approvedCount += 1;
        }
        if (claim.status === "REIMBURSED") {
          accumulator.reimbursed += Number(claim.totalReimbursed ?? claim.totalApproved ?? claimed);
        }
        return accumulator;
      },
      {
        pending: 0,
        pendingCount: 0,
        verified: 0,
        verifiedCount: 0,
        approved: 0,
        approvedCount: 0,
        reimbursed: 0,
      }
    );
  }, [claims]);

  const openClaim = (claim) => {
    const amounts = {};
    (claim.items || []).forEach((item) => {
      amounts[item.id] = item.approvedAmount ?? item.amount;
    });

    setSelected(claim);
    setActionMode(null);
    setLineAmounts(amounts);
    setVerificationNotes("");
    setRejectionReason("");
    setPaymentForm({
      reimbursedAmount: claim.totalApproved ?? claim.totalClaimed ?? "",
      paymentMode: "Bank Transfer",
      reimbursedAt: todayInput(),
      paymentReference: "",
      paymentNotes: "",
    });
  };

  const closeClaim = () => {
    setSelected(null);
    setActionMode(null);
  };

  const submitAction = async (payload, successMessage) => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/reimbursements/${selected.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed.");
      }

      setClaims((previous) => previous.map((claim) => (
        claim.id === json.data.id ? json.data : claim
      )));
      setSelected(json.data);
      setActionMode(null);
      toast.success(successMessage);
    } catch (error) {
      console.error("Reimbursement action error:", error);
      toast.error(error.message || "Action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const collectLineAmounts = () => {
    if (!selected) return null;
    const items = [];
    for (const item of selected.items || []) {
      const amount = Number.parseFloat(lineAmounts[item.id]);
      if (!Number.isFinite(amount) || amount < 0) {
        toast.error(`Enter a valid amount for "${item.description}".`);
        return null;
      }
      if (amount > Number(item.amount)) {
        toast.error(`Amount for "${item.description}" cannot exceed the claimed amount.`);
        return null;
      }
      items.push({ id: item.id, approvedAmount: amount });
    }

    const total = items.reduce((sum, item) => sum + item.approvedAmount, 0);
    if (total <= 0) {
      toast.error("The total amount must be greater than zero.");
      return null;
    }

    return items;
  };

  const handleVerify = () => {
    const items = collectLineAmounts();
    if (!items) return;
    submitAction(
      { action: "VERIFY", items, verificationNotes },
      "Claim verified and sent to the Executive Director."
    );
  };

  const handleApprove = () => {
    const items = collectLineAmounts();
    if (!items) return;
    submitAction({ action: "APPROVE", items }, "Reimbursement claim approved.");
  };

  const handleReject = () => {
    if (!rejectionReason.trim()) {
      toast.error("Enter a reason for rejecting this claim.");
      return;
    }
    submitAction({ action: "REJECT", rejectionReason }, "Reimbursement claim rejected.");
  };

  const handleReimburse = () => {
    if (!selected) return;
    const amount = Number.parseFloat(paymentForm.reimbursedAmount);
    const maximum = Number(selected.totalApproved ?? selected.totalClaimed);
    if (!Number.isFinite(amount) || amount <= 0 || amount > maximum) {
      toast.error(`Enter an amount between ₹1 and ${formatINR(maximum)}.`);
      return;
    }
    if (!paymentForm.paymentMode) {
      toast.error("Select a payment mode.");
      return;
    }
    if (paymentForm.paymentMode !== "Cash" && !paymentForm.paymentReference.trim()) {
      toast.error("Enter a payment reference for non-cash payments.");
      return;
    }
    if (!paymentForm.reimbursedAt) {
      toast.error("Select the payment date.");
      return;
    }

    submitAction(
      {
        action: "REIMBURSE",
        reimbursedAmount: amount,
        paymentMode: paymentForm.paymentMode,
        reimbursedAt: paymentForm.reimbursedAt,
        paymentReference: paymentForm.paymentReference,
        paymentNotes: paymentForm.paymentNotes,
      },
      "Claim marked as reimbursed."
    );
  };

  const handleDelete = async (claim) => {
    if (!claim) return;
    const confirmed = await confirm({
      title: "Delete reimbursement claim?",
      message: `This will permanently delete "${claim.title || "this claim"}". This action cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/reimbursements/${claim.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete claim.");
      }
      setClaims((previous) => previous.filter((item) => item.id !== claim.id));
      if (selected?.id === claim.id) setSelected(null);
      toast.success("Reimbursement claim deleted.");
    } catch (error) {
      console.error("Delete reimbursement error:", error);
      toast.error(error.message || "Failed to delete claim.");
    }
  };

  const lineTotal = selected
    ? (selected.items || []).reduce((sum, item) => sum + (Number.parseFloat(lineAmounts[item.id]) || 0), 0)
    : 0;

  // The Executive Director (ADMIN) approves claims directly, so the separate
  // "Verify & Send to ED" step is only shown to other reviewers.
  const canVerifySelected =
    Boolean(selected) &&
    canAct &&
    !isAdmin &&
    selected.status === "PENDING" &&
    selected.userId !== user?.id;
  const canApproveSelected =
    Boolean(selected) &&
    isAdmin &&
    (selected.status === "PENDING" || selected.status === "VERIFIED");
  const canReimburseSelected =
    Boolean(selected) &&
    canAct &&
    (isAdmin || isAccountant) &&
    selected.status === "APPROVED";

  const claimActionMeta = (claim) => {
    if (claim.status === "PENDING" && isAdmin) {
      return { label: "Approve Claim", icon: "approval" };
    }
    if (claim.status === "PENDING" && canAct && claim.userId !== user?.id) {
      return { label: "Verify Claim", icon: "rate_review" };
    }
    if (claim.status === "VERIFIED" && isAdmin) {
      return { label: "Approve Claim", icon: "approval" };
    }
    if (claim.status === "APPROVED" && canAct && (isAdmin || isAccountant)) {
      return { label: "Record Payment", icon: "payments" };
    }
    return { label: "View Details", icon: "visibility" };
  };

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className={pageContainerClass({ className: "font-sans" })}>
      <div className="mb-5">
        <h1 className="page-title text-on-surface">Reimbursement Management</h1>
        <p className="text-sm text-on-surface-variant mt-1">
          {isAdmin
            ? "Approve pending claims directly, track approvals, and record payments."
            : "Verify claims and send them to the Executive Director, track approval, and record payments."}
        </p>
        <p className="mt-2 rounded-lg border border-outline-variant/40 bg-surface-container-low/30 px-3 py-2 text-xs text-on-surface-variant">
          {isAdmin
            ? "As the Executive Director you can approve a pending claim directly, or wait for a manager to verify it first. Approved claims are then paid by you or the Accountant."
            : "Claims move from Pending → Verified → Approved → Reimbursed. A manager or accountant verifies the details, the Executive Director approves, and the Executive Director or Accountant records the payment."}
        </p>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 mb-5">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-amber-700">Pending Review</p>
          <p className="text-base sm:text-xl font-bold text-amber-900 mt-1.5 break-words">{formatINR(totals.pending)}</p>
          <p className="text-[11px] sm:text-xs text-amber-700 mt-1">{totals.pendingCount} claim{totals.pendingCount === 1 ? "" : "s"} awaiting verification</p>
        </div>
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-violet-700">Verified · Awaiting ED</p>
          <p className="text-base sm:text-xl font-bold text-violet-900 mt-1.5 break-words">{formatINR(totals.verified)}</p>
          <p className="text-[11px] sm:text-xs text-violet-700 mt-1">{totals.verifiedCount} claim{totals.verifiedCount === 1 ? "" : "s"} with Executive Director</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-emerald-700">Approved · Awaiting Payment</p>
          <p className="text-base sm:text-xl font-bold text-emerald-900 mt-1.5 break-words">{formatINR(totals.approved)}</p>
          <p className="text-[11px] sm:text-xs text-emerald-700 mt-1">{totals.approvedCount} claim{totals.approvedCount === 1 ? "" : "s"}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-blue-700">Reimbursed</p>
          <p className="text-base sm:text-xl font-bold text-blue-900 mt-1.5 break-words">{formatINR(totals.reimbursed)}</p>
          <p className="text-[11px] sm:text-xs text-blue-700 mt-1">Total paid out</p>
        </div>
      </div>

      <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-ambient overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-outline-variant/10 px-4 py-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((status) => {
              const count = status === "ALL" ? claims.length : claims.filter((claim) => claim.status === status).length;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    statusFilter === status
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
                  }`}
                >
                  {status === "ALL" ? "All" : status.toLowerCase()} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <SearchableSelect
              value={staffFilter}
              onChange={setStaffFilter}
              options={[{ value: "All", label: "All staff" }, ...staffOptions.map((name) => ({ value: name, label: name }))]}
              placeholder="All staff"
              searchPlaceholder="Search staff..."
              ariaLabel="Filter by staff member"
              className="w-full sm:w-56"
            />
            <div className="relative flex-1 sm:max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">search</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search claims..."
                aria-label="Search reimbursement claims"
                className="w-full pl-9 pr-3 py-2 rounded-full border border-outline-variant bg-transparent text-sm text-on-surface outline-none focus:border-primary"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant sm:ml-auto">
              Sort
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                className="px-3 py-2 pr-8 rounded-lg border border-outline-variant bg-transparent text-xs font-semibold text-on-surface outline-none focus:border-primary cursor-pointer"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="divide-y divide-outline-variant/10">
        {filteredClaims.length === 0 ? (
          <div className="p-10 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300 mb-3 block">approval</span>
            <p className="text-on-surface-variant font-medium">
              {claims.length === 0 ? "No reimbursement claims to review." : "No claims match this filter."}
            </p>
          </div>
        ) : (
          pageItems.map((claim) => (
            <div key={claim.id} className="p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-on-surface truncate">{claim.title}</h3>
                    <ReimbursementStatusBadge status={claim.status} />
                  </div>
                  <p className="text-sm text-on-surface-variant mt-1">
                    {claim.user?.name || "Staff member"}
                    {claim.user?.department ? ` · ${claim.user.department}` : ""}
                    {claim.user?.role?.name ? ` · ${formatRoleLabel(claim.user.role)}` : ""}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Submitted {formatDate(claim.createdAt)} · {claim.items?.length || 0} expense line{(claim.items?.length || 0) === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Claimed</p>
                  <p className="text-lg font-bold text-on-surface">{formatINR(claim.totalClaimed)}</p>
                  {claim.status === "VERIFIED" && (
                    <p className="text-[11px] font-semibold text-violet-700 mt-1">
                      {formatINR(claim.totalApproved)} verified
                    </p>
                  )}
                  {claim.status === "APPROVED" && (
                    <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                      {formatINR(claim.totalApproved)} approved
                    </p>
                  )}
                  {claim.status === "REIMBURSED" && (
                    <p className="text-[11px] font-semibold text-blue-700 mt-1">
                      {formatINR(claim.totalReimbursed)} reimbursed
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 mt-3 pt-3 border-t border-surface-container-high">
                <button
                  type="button"
                  onClick={() => openClaim(claim)}
                  className="px-3 py-1.5 rounded-full bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {claimActionMeta(claim).icon}
                  </span>
                  {claimActionMeta(claim).label}
                </button>
              </div>
            </div>
          ))
        )}
        </div>
        <Pagination currentPage={currentPage} totalItems={filteredClaims.length} itemsPerPage={10} onPageChange={setCurrentPage} />
      </section>

      {selected && (
        <Modal
          title="Review Reimbursement"
          subtitle={`Submitted by ${selected.user?.name || "staff member"}`}
          icon={<span className="material-symbols-outlined text-[20px]">receipt_long</span>}
          onClose={closeClaim}
          size="lg"
          footer={
            <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:justify-between">
              {isAdmin ? (
                <ModalActionButton
                  type="button"
                  onClick={() => handleDelete(selected)}
                  className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full border border-rose-200 text-rose-700 text-[11px] sm:text-xs font-bold uppercase tracking-wider hover:bg-rose-50 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                  Delete Claim
                </ModalActionButton>
              ) : (
                <span className="hidden sm:block" />
              )}
              <ModalActionButton
                type="button"
                onClick={closeClaim}
                className="w-full sm:w-auto px-3 sm:px-4 py-2 rounded-full border border-outline-variant text-on-surface text-[11px] sm:text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
            <div className="space-y-5">
              <ReimbursementSummary reimbursement={selected} />

              {selected.status === "PENDING" && !isAdmin && !canVerifySelected && (
                <div className="rounded-lg border border-outline-variant bg-surface-container-low/20 p-3 text-xs text-on-surface-variant">
                  {selected.userId === user?.id
                    ? "You cannot verify your own claim. A manager or accountant will review it."
                    : "You have view-only access to this claim. A manager or accountant with write access can verify it."}
                </div>
              )}

              {canVerifySelected && selected.status === "PENDING" && (
                <div className="border-t border-surface-container-high pt-5">
                  {!actionMode && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActionMode("reject")}
                        className="px-4 py-2 rounded-full border border-rose-200 text-rose-700 text-xs font-bold uppercase tracking-wider hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionMode("verify");
                          const amounts = {};
                          (selected.items || []).forEach((item) => {
                            amounts[item.id] = item.amount;
                          });
                          setLineAmounts(amounts);
                          setVerificationNotes("");
                        }}
                        className="px-4 py-2 rounded-full bg-violet-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-violet-700 transition-colors cursor-pointer"
                      >
                        Verify &amp; Send to ED
                      </button>
                    </div>
                  )}

                  {actionMode === "verify" && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                        <h4 className="text-sm font-bold text-on-surface">Verified Amounts</h4>
                        <p className="text-xs text-on-surface-variant">Confirm each expense line before sending it to the Executive Director.</p>
                      </div>

                      <div className="space-y-2">
                        {(selected.items || []).map((item) => (
                          <div key={item.id} className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2 items-center rounded-lg border border-surface-container-highest bg-surface-container-low/20 p-3">
                            <div>
                              <p className="text-xs font-semibold text-on-surface">{item.description}</p>
                              <p className="text-[11px] text-on-surface-variant mt-0.5">
                                {item.category} · claimed {formatINR(item.amount)}
                              </p>
                            </div>
                            <input
                              type="number"
                              min="0"
                              max={item.amount}
                              step="0.01"
                              value={lineAmounts[item.id] ?? ""}
                              onChange={(event) => setLineAmounts((previous) => ({
                                ...previous,
                                [item.id]: event.target.value,
                              }))}
                              className="px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-surface-container-low/30 p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Total Verified</p>
                        <p className="text-lg font-bold text-violet-700">{formatINR(lineTotal)}</p>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Verification Notes (optional)</label>
                        <textarea
                          rows={2}
                          value={verificationNotes}
                          onChange={(event) => setVerificationNotes(event.target.value)}
                          placeholder="Add context for the Executive Director..."
                          className="w-full px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary resize-none"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleVerify}
                          className="px-4 py-2 rounded-full bg-violet-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-violet-700 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Sending..." : "Verify & Send to ED"}
                        </button>
                      </div>
                    </div>
                  )}

                  {actionMode === "reject" && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-on-surface">Rejection Reason</h4>
                      <textarea
                        rows={3}
                        value={rejectionReason}
                        onChange={(event) => setRejectionReason(event.target.value)}
                        placeholder="Explain why this claim is being rejected..."
                        className="w-full px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary resize-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleReject}
                          className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-rose-700 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Rejecting..." : "Confirm Rejection"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selected.status === "VERIFIED" && !canApproveSelected && (
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-800">
                  This claim is verified and waiting for Executive Director approval.
                </div>
              )}

              {canApproveSelected && (
                <div className="border-t border-surface-container-high pt-5">
                  {!actionMode && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActionMode("reject")}
                        className="px-4 py-2 rounded-full border border-rose-200 text-rose-700 text-xs font-bold uppercase tracking-wider hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionMode("approve");
                          const amounts = {};
                          (selected.items || []).forEach((item) => {
                            amounts[item.id] = item.approvedAmount ?? item.amount;
                          });
                          setLineAmounts(amounts);
                        }}
                        className="px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 transition-colors cursor-pointer"
                      >
                        Approve
                      </button>
                    </div>
                  )}

                  {actionMode === "approve" && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                        <h4 className="text-sm font-bold text-on-surface">Approved Amounts</h4>
                        <p className="text-xs text-on-surface-variant">
                          {selected.status === "PENDING"
                            ? "Enter the approved amount for each line. Approving directly skips the verification step."
                            : "Verified amounts are prefilled. Adjust if needed — this becomes the final approved amount."}
                        </p>
                      </div>

                      <div className="space-y-2">
                        {(selected.items || []).map((item) => (
                          <div key={item.id} className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-2 items-center rounded-lg border border-surface-container-highest bg-surface-container-low/20 p-3">
                            <div>
                              <p className="text-xs font-semibold text-on-surface">{item.description}</p>
                              <p className="text-[11px] text-on-surface-variant mt-0.5">
                                {item.category} · claimed {formatINR(item.amount)}
                              </p>
                            </div>
                            <input
                              type="number"
                              min="0"
                              max={item.amount}
                              step="0.01"
                              value={lineAmounts[item.id] ?? ""}
                              onChange={(event) => setLineAmounts((previous) => ({
                                ...previous,
                                [item.id]: event.target.value,
                              }))}
                              className="px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-surface-container-low/30 p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Total Approved</p>
                        <p className="text-lg font-bold text-emerald-700">{formatINR(lineTotal)}</p>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleApprove}
                          className="px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Approving..." : "Confirm Approval"}
                        </button>
                      </div>
                    </div>
                  )}

                  {actionMode === "reject" && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-on-surface">Rejection Reason</h4>
                      <textarea
                        rows={3}
                        value={rejectionReason}
                        onChange={(event) => setRejectionReason(event.target.value)}
                        placeholder="Explain why this claim is being rejected..."
                        className="w-full px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary resize-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleReject}
                          className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-rose-700 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Rejecting..." : "Confirm Rejection"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selected.status === "APPROVED" && !canReimburseSelected && (
                <div className="rounded-lg border border-outline-variant bg-surface-container-low/20 p-3 text-xs text-on-surface-variant">
                  This claim is approved. Payment is recorded by the Executive Director or Accountant.
                </div>
              )}

              {canReimburseSelected && (
                <div className="border-t border-surface-container-high pt-5">
                  {!actionMode && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActionMode("reimburse")}
                        className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Mark as Reimbursed
                      </button>
                    </div>
                  )}

                  {actionMode === "reimburse" && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-on-surface">Payment Details</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Reimbursed Amount (₹)</label>
                          <input
                            type="number"
                            min="0"
                            max={selected.totalApproved ?? selected.totalClaimed}
                            step="0.01"
                            value={paymentForm.reimbursedAmount}
                            onChange={(event) => setPaymentForm((previous) => ({ ...previous, reimbursedAmount: event.target.value }))}
                            className="px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Payment Date</label>
                          <DateInput
                            value={paymentForm.reimbursedAt}
                            onChange={(event) => setPaymentForm((previous) => ({ ...previous, reimbursedAt: event.target.value }))}
                            className="w-full px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Payment Mode</label>
                          <select
                            value={paymentForm.paymentMode}
                            onChange={(event) => setPaymentForm((previous) => ({ ...previous, paymentMode: event.target.value }))}
                            className="px-3 py-2 pr-8 border rounded-lg bg-transparent dark:bg-slate-900 border-outline-variant text-on-surface text-sm outline-none focus:border-primary cursor-pointer"
                          >
                            {PAYMENT_MODES.map((mode) => (
                              <option key={mode} value={mode}>{mode}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Payment Reference</label>
                          <input
                            type="text"
                            value={paymentForm.paymentReference}
                            onChange={(event) => setPaymentForm((previous) => ({ ...previous, paymentReference: event.target.value }))}
                            placeholder={paymentForm.paymentMode === "Cash" ? "Optional for cash" : "UPI / UTR / cheque number"}
                            className="px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary"
                          />
                        </div>
                        <div className="flex flex-col gap-1 sm:col-span-2">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Payment Notes</label>
                          <textarea
                            rows={2}
                            value={paymentForm.paymentNotes}
                            onChange={(event) => setPaymentForm((previous) => ({ ...previous, paymentNotes: event.target.value }))}
                            placeholder="Optional notes about this payment..."
                            className="px-3 py-2 border rounded-lg bg-transparent border-outline-variant text-on-surface text-sm outline-none focus:border-primary resize-none"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActionMode(null)}
                          className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleReimburse}
                          className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                        >
                          {submitting ? "Saving..." : "Confirm Reimbursement"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
        </Modal>
      )}
    </div>
  );
}
