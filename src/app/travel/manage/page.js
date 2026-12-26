"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { useRouter } from "next/navigation";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import { formatDate } from "@/lib/date";
import FilePreviewLink from "@/components/files/FilePreviewLink";
import Modal from "@/components/ui/Modal";
import SearchableSelect from "@/components/ui/SearchableSelect";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "travelDate", label: "Travel date" },
  { value: "destination", label: "Destination A–Z" },
];

export default function TravelManagePage() {
  const { token, user, isInitializing, can, canDeleteRecords } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showRejectModal, setShowRejectModal] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRevertModal, setShowRevertModal] = useState(null);
  const [revertReason, setRevertReason] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");

  const staffOptions = useMemo(
    () => Array.from(new Set(requests.map(r => r.user?.name).filter(Boolean))).sort(),
    [requests]
  );
  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = requests.filter(r => {
      const matchesSearch =
        !q ||
        (r.destination || "").toLowerCase().includes(q) ||
        (r.purpose || "").toLowerCase().includes(q) ||
        (r.user?.name || "").toLowerCase().includes(q);
      const matchesStaff = staffFilter === "All" || r.user?.name === staffFilter;
      return matchesSearch && matchesStaff;
    });
    switch (sortBy) {
      case "oldest":
        return filtered.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      case "travelDate":
        return filtered.sort((a, b) => new Date(a.startDate || 0) - new Date(b.startDate || 0));
      case "destination":
        return filtered.sort((a, b) => (a.destination || "").localeCompare(b.destination || ""));
      default:
        return filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
  }, [requests, searchQuery, staffFilter, sortBy]);
  const { pageItems: pagedRequests, currentPage, setCurrentPage } = usePagination(filteredRequests, 10);

  const triggerToast = (msg, type = "success") => toast[type](msg);

  const isAllowed = user?.roleName === "ADMIN" || can("travel-management");

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/travel-requests?scope=manage", {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        setRequests(json.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isInitializing && user && !isAllowed) {
      router.replace("/");
      return;
    }
    if (!token || !user || !isAllowed) return;

    // Defer so the effect itself stays free of synchronous state updates.
    const timer = setTimeout(fetchRequests, 0);
    return () => clearTimeout(timer);
  }, [token, user, isInitializing, isAllowed, fetchRequests, router]);

  const handleApprove = async (id) => {
    try {
      const res = await fetch(`/api/travel-requests/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: "APPROVED" })
      });
      const json = await res.json();
      if (json.success) {
        setRequests(prev => prev.map(r => r.id === id ? json.data : r));
        triggerToast("Request approved!");
      } else {
        triggerToast(json.error || "Failed to approve", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!showRejectModal || !rejectionReason.trim()) return;
    try {
      const res = await fetch(`/api/travel-requests/${showRejectModal}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: "REJECTED", rejectionReason })
      });
      const json = await res.json();
      if (json.success) {
        setRequests(prev => prev.map(r => r.id === showRejectModal ? json.data : r));
        triggerToast("Request rejected");
        setShowRejectModal(null);
        setRejectionReason("");
      } else {
        triggerToast(json.error || "Failed to reject", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    }
  };

  const handleRevert = async (e) => {
    e.preventDefault();
    if (!showRevertModal || !revertReason.trim()) return;
    try {
      const res = await fetch(`/api/travel-requests/${showRevertModal}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: "REVERTED", revertReason })
      });
      const json = await res.json();
      if (json.success) {
        setRequests(prev => prev.map(r => r.id === showRevertModal ? json.data : r));
        triggerToast("Request sent back for changes");
        setShowRevertModal(null);
        setRevertReason("");
      } else {
        triggerToast(json.error || "Failed to send request back", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    }
  };

  const handleMarkCompleted = async (id) => {
    try {
      const res = await fetch(`/api/travel-requests/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: "COMPLETED" })
      });
      const json = await res.json();
      if (json.success) {
        setRequests(prev => prev.map(r => r.id === id ? json.data : r));
        triggerToast("Marked as completed");
      } else {
        triggerToast(json.error || "Failed", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    }
  };

  const handleDeleteRequest = async (req) => {
    const confirmed = await confirm({
      title: "Delete Travel Request",
      message: `Delete the travel request to ${req.destination}? This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/travel-requests/${req.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to delete request");
      setRequests((prev) => prev.filter((item) => item.id !== req.id));
      triggerToast("Travel request deleted");
    } catch (error) {
      triggerToast(error.message || "Failed to delete request", "error");
    }
  };

  const statusBadge = (status) => {
    const colors = {
      PENDING: "bg-yellow-100 text-yellow-800",
      APPROVED: "bg-emerald-100 text-emerald-800",
      REJECTED: "bg-rose-100 text-rose-800",
      REVERTED: "bg-amber-100 text-amber-800",
      COMPLETED: "bg-blue-100 text-blue-800"
    };
    return (
      <span className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${colors[status] || "bg-gray-100 text-gray-800"}`}>
        {status}
      </span>
    );
  };

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  const pendingCount = requests.filter(r => r.status === "PENDING").length;

  return (
    <div className={pageContainerClass({ className: "font-sans" })}>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="page-title text-on-surface">Travel Management</h2>
          <p className="text-sm text-on-surface-variant mt-1">
            {user?.roleName === "ADMIN"
              ? "Review and approve travel requests across the organisation."
              : "Review travel requests from your reporting team."}
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="bg-yellow-100 text-yellow-800 text-xs font-bold px-3 py-1 rounded-full w-fit">
            {pendingCount} Pending
          </span>
        )}
      </div>

      <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-ambient overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-outline-variant/10 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 min-w-[200px]">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by destination, purpose or staff..."
              aria-label="Search travel requests"
              className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm"
            />
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto">
            <SearchableSelect
              value={staffFilter}
              onChange={setStaffFilter}
              options={[{ value: "All", label: "All staff" }, ...staffOptions.map((name) => ({ value: name, label: name }))]}
              placeholder="All staff"
              searchPlaceholder="Search staff..."
              ariaLabel="Filter by staff member"
              className="w-full sm:w-56"
            />
            <label className="flex w-full flex-col gap-1 text-xs font-semibold text-on-surface-variant sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              <span className="shrink-0">Sort</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 pr-8 rounded-lg border border-outline-variant bg-transparent text-xs font-semibold text-on-surface outline-none focus:border-primary cursor-pointer"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            {(searchQuery || staffFilter !== "All") && (
              <button
                onClick={() => { setSearchQuery(""); setStaffFilter("All"); }}
                className="w-full sm:w-auto px-4 py-2 rounded-full border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors text-xs font-semibold cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-outline-variant/10">
        {filteredRequests.length === 0 ? (
          <div className="p-10 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300 mb-3 block">flight</span>
            <p className="text-on-surface-variant font-medium">
              {user?.roleName === "ADMIN"
                ? "No travel requests found."
                : "No travel requests from your team yet."}
            </p>
          </div>
        ) : (
          pagedRequests.map(req => (
            <div key={req.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-1">
                    <h3 className="font-bold text-lg text-on-surface break-words min-w-0">{req.destination}</h3>
                    {statusBadge(req.status)}
                  </div>
                  <p className="text-sm text-on-surface-variant break-words">{req.purpose}</p>
                  <p className="text-xs text-slate-500 mt-1 break-words">
                    Requested by: <span className="font-semibold text-on-surface">{req.user?.name}</span>
                    {req.user?.department && <span> • {req.user.department}</span>}
                  </p>
                </div>
                <div className="w-full sm:w-auto text-left sm:text-right text-sm shrink-0">
                  <p className="text-xs text-slate-500 uppercase font-semibold">
                    {formatDate(req.startDate)} - {formatDate(req.endDate)}
                  </p>
                  <p className="font-bold text-on-surface mt-1 break-words">
                    Est: {req.expectedExpenses?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' }) || "N/A"}
                  </p>
                  {canDeleteRecords && (
                    <button
                      onClick={() => handleDeleteRequest(req)}
                      className="mt-2 text-[11px] font-bold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">delete</span>
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {req.status === "PENDING" && (
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end sm:gap-3">
                  <button
                    onClick={() => { setShowRevertModal(req.id); setRevertReason(""); }}
                    className="col-span-2 sm:col-span-1 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Revert for Changes
                  </button>
                  <button
                    onClick={() => { setShowRejectModal(req.id); setRejectionReason(""); }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => handleApprove(req.id)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Approve
                  </button>
                </div>
              )}

              {req.status === "REVERTED" && req.revertReason && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
                  <p className="text-xs font-bold text-amber-700 uppercase mb-1">Sent Back for Changes</p>
                  <p className="text-sm text-amber-900 break-words">{req.revertReason}</p>
                  {req.reverter && (
                    <p className="text-xs text-amber-700 mt-1 break-words">
                      By {req.reverter.name} on {formatDate(req.revertedAt)}
                    </p>
                  )}
                </div>
              )}

              {req.status === "REJECTED" && req.rejectionReason && (
                <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg">
                  <p className="text-xs font-bold text-rose-700 uppercase mb-1">Rejection Reason</p>
                  <p className="text-sm text-rose-800 break-words">{req.rejectionReason}</p>
                  {req.approver && (
                    <p className="text-xs text-rose-600 mt-1 break-words">
                      Rejected by {req.approver.name} on {formatDate(req.approvedAt)}
                    </p>
                  )}
                </div>
              )}

              {req.status === "APPROVED" && (
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                  <span className="text-xs text-emerald-600 font-semibold break-words">
                    Approved by {req.approver?.name || "Manager"} on {formatDate(req.approvedAt)}
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <button
                      onClick={() => { setShowRevertModal(req.id); setRevertReason(""); }}
                      className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Revert for Changes
                    </button>
                    <button
                      onClick={() => handleMarkCompleted(req.id)}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Mark as Completed
                    </button>
                  </div>
                </div>
              )}

              {req.status === "COMPLETED" && req.expenses && req.expenses.length > 0 && (
                <div className="bg-slate-50 p-3 sm:p-4 rounded-lg">
                  <p className="text-xs font-bold text-slate-600 uppercase mb-2">Actual Expense Report</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="min-w-0">
                      <p className="text-lg sm:text-2xl font-bold text-on-surface break-words">
                        {req.expenses[0].actualExpense?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
                      </p>
                      <p className="text-xs text-slate-500">Total Actual Expense</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-lg sm:text-2xl font-bold text-on-surface break-words">
                        {req.expectedExpenses?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' }) || "N/A"}
                      </p>
                      <p className="text-xs text-slate-500">Expected Expense</p>
                    </div>
                  </div>
                  {req.expenses[0].expenseDetails && Array.isArray(req.expenses[0].expenseDetails) && (
                    <div className="mt-3 space-y-1">
                      {req.expenses[0].expenseDetails.map((d, idx) => (
                        <div key={idx} className="flex justify-between gap-3 text-sm text-slate-600">
                          <span className="min-w-0 break-words">{d.category} - {d.description}</span>
                          <span className="font-semibold shrink-0">{parseFloat(d.amount)?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {Array.isArray(req.expenses[0].receiptFiles) && req.expenses[0].receiptFiles.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {req.expenses[0].receiptFiles.map((file, idx) => (
                        <FilePreviewLink key={idx} href={file} name={`Receipt ${idx + 1}`}
                          className="text-xs text-blue-600 hover:underline bg-white px-2 py-1 rounded border border-gray-200">
                          Receipt {idx + 1}
                        </FilePreviewLink>
                      ))}
                    </div>
                  )}
                  {req.expenses[0].notes && (
                    <p className="text-xs text-slate-500 mt-2">Notes: {req.expenses[0].notes}</p>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        <Pagination currentPage={currentPage} totalItems={filteredRequests.length} itemsPerPage={10} onPageChange={setCurrentPage} />
        </div>
      </section>

      {/* Rejection Modal */}
      {showRejectModal && (
        <Modal
          title="Reject Travel Request"
          subtitle="The requester will see your reason."
          icon={<span className="material-symbols-outlined text-[20px]">cancel</span>}
          onClose={() => setShowRejectModal(null)}
          size="sm"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setShowRejectModal(null)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer">
                Cancel
              </ModalActionButton>
              <ModalActionButton type="submit" form="travel-reject-form"
                className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-rose-700 transition-colors cursor-pointer">
                Confirm Rejection
              </ModalActionButton>
            </div>
          }
        >
          <form id="travel-reject-form" onSubmit={handleReject} className="space-y-3 text-sm">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Rejection Reason</label>
              <textarea
                required
                rows={4}
                placeholder="Provide a reason for rejection..."
                value={rejectionReason}
                onChange={e => setRejectionReason(e.target.value)}
                className="px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface"
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Revert for Changes Modal */}
      {showRevertModal && (
        <Modal
          title="Send Back for Changes"
          subtitle="The requester can edit the details and resubmit."
          icon={<span className="material-symbols-outlined text-[20px]">undo</span>}
          onClose={() => setShowRevertModal(null)}
          size="sm"
          footer={
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <ModalActionButton type="button" onClick={() => setShowRevertModal(null)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer">
                Cancel
              </ModalActionButton>
              <ModalActionButton type="submit" form="travel-revert-form"
                className="px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-amber-700 transition-colors cursor-pointer">
                Send Back
              </ModalActionButton>
            </div>
          }
        >
          <form id="travel-revert-form" onSubmit={handleRevert} className="space-y-3 text-sm">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">What needs to change?</label>
              <textarea
                required
                rows={4}
                placeholder="e.g. Please reduce the expected expenses and attach the invitation letter."
                value={revertReason}
                onChange={e => setRevertReason(e.target.value)}
                className="px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface"
              />
            </div>
          </form>
        </Modal>
      )}

    </div>
  );
}
