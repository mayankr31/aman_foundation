"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { useRouter } from "next/navigation";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";
import { formatDate } from "@/lib/date";
import DateInput from "@/components/ui/DateInput";
import FilePreviewLink from "@/components/files/FilePreviewLink";
import Modal from "@/components/ui/Modal";
import { validateAmount, validateDateOrder, firstError } from "@/lib/validation";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "travelDate", label: "Travel date" },
  { value: "destination", label: "Destination A–Z" },
];

export default function TravelPage() {
  const { token, user, isInitializing, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [requests, setRequests] = useState([]);
  const [sortBy, setSortBy] = useState("newest");
  const sortedRequests = useMemo(() => {
    const list = [...requests];
    switch (sortBy) {
      case "oldest":
        return list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      case "travelDate":
        return list.sort((a, b) => new Date(a.startDate || 0) - new Date(b.startDate || 0));
      case "destination":
        return list.sort((a, b) => (a.destination || "").localeCompare(b.destination || ""));
      default:
        return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
  }, [requests, sortBy]);
  const { pageItems: pagedRequests, currentPage, setCurrentPage } = usePagination(sortedRequests, 10);
  const [loading, setLoading] = useState(true);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newDestination, setNewDestination] = useState("");
  const [newPurpose, setNewPurpose] = useState("");
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [newExpectedExpenses, setNewExpectedExpenses] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [showExpenseModal, setShowExpenseModal] = useState(null);
  const [expenseDetails, setExpenseDetails] = useState([{ category: "", amount: "", description: "" }]);
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseFiles, setExpenseFiles] = useState([]);
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const [resubmitRequest, setResubmitRequest] = useState(null);
  const [resubmitForm, setResubmitForm] = useState({
    destination: "",
    purpose: "",
    startDate: "",
    endDate: "",
    expectedExpenses: "",
  });
  const [resubmitting, setResubmitting] = useState(false);

  const triggerToast = (msg, type = "success") => toast[type](msg);

  const isAllowed = user?.roleName !== "ADMIN" && can("travel");

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/travel-requests?scope=mine", {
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
    if (!isInitializing && !isAllowed) {
      router.replace("/");
      return;
    }
    if (!token || !isAllowed) return;

    // Defer so the effect itself stays free of synchronous state updates.
    const timer = setTimeout(fetchRequests, 0);
    return () => clearTimeout(timer);
  }, [token, user, isInitializing, isAllowed, fetchRequests, router]);

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!newDestination || !newPurpose || !newStartDate || !newEndDate) {
      triggerToast("Destination, Purpose, Start Date and End Date are required.", "error");
      return;
    }
    const validationMessage = firstError([
      validateDateOrder(newStartDate, newEndDate),
      validateAmount(newExpectedExpenses, { min: 0 }),
    ]);
    if (validationMessage) {
      triggerToast(validationMessage, "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/travel-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          destination: newDestination,
          purpose: newPurpose,
          startDate: newStartDate,
          endDate: newEndDate,
          expectedExpenses: parseFloat(newExpectedExpenses) || 0
        })
      });
      const json = await res.json();
      if (json.success) {
        setRequests(prev => [json.data, ...prev]);
        setShowNewModal(false);
        setNewDestination("");
        setNewPurpose("");
        setNewStartDate("");
        setNewEndDate("");
        setNewExpectedExpenses("");
        triggerToast("Travel request submitted!");
      } else {
        triggerToast(json.error || "Failed to submit", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    if (!showExpenseModal) return;
    const validDetails = expenseDetails.filter(d => d.category && d.amount);
    if (validDetails.length === 0) {
      triggerToast("Add at least one expense line with a category and amount.", "error");
      return;
    }
    const expenseError = firstError(
      validDetails.map((item) => validateAmount(item.amount, { required: true, min: 0.01 }))
    );
    if (expenseError) {
      triggerToast(expenseError, "error");
      return;
    }
    setSubmittingExpense(true);
    try {
      const validDetails = expenseDetails.filter(d => d.category && d.amount);
      const totalAmount = validDetails.reduce((sum, d) => sum + (parseFloat(d.amount) || 0), 0);

      const formData = new FormData();
      formData.append("actualExpense", totalAmount);
      formData.append("expenseDetails", JSON.stringify(validDetails));
      formData.append("notes", expenseNotes);
      expenseFiles.forEach((file, idx) => {
        formData.append(`receipt_${idx}`, file);
      });

      const res = await fetch(`/api/travel-requests/${showExpenseModal.id}/expenses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const json = await res.json();
      if (json.success) {
        setShowExpenseModal(null);
        setExpenseDetails([{ category: "", amount: "", description: "" }]);
        setExpenseNotes("");
        setExpenseFiles([]);
        triggerToast("Expense submitted!");
        fetchRequests();
      } else {
        triggerToast(json.error || "Failed to submit expense", "error");
      }
    } catch (e) {
      triggerToast("An error occurred", "error");
    } finally {
      setSubmittingExpense(false);
    }
  };

  const removeExpenseLine = async (idx) => {
    const line = expenseDetails[idx];
    const hasContent = Boolean(line?.category || line?.amount || line?.description);
    if (hasContent) {
      const confirmed = await confirm({
        title: "Remove Expense Item",
        message: "Remove this expense line from the claim?",
        confirmText: "Remove",
        variant: "danger",
      });
      if (!confirmed) return;
    }
    setExpenseDetails(expenseDetails.filter((_, i) => i !== idx));
  };

  const openResubmit = (req) => {
    setResubmitRequest(req);
    setResubmitForm({
      destination: req.destination || "",
      purpose: req.purpose || "",
      startDate: req.startDate ? String(req.startDate).slice(0, 10) : "",
      endDate: req.endDate ? String(req.endDate).slice(0, 10) : "",
      expectedExpenses: req.expectedExpenses ?? "",
    });
  };

  const handleResubmit = async (e) => {
    e.preventDefault();
    if (!resubmitRequest) return;
    const validationMessage = firstError([
      validateDateOrder(resubmitForm.startDate, resubmitForm.endDate),
      validateAmount(resubmitForm.expectedExpenses, { min: 0 }),
    ]);
    if (validationMessage) {
      triggerToast(validationMessage, "error");
      return;
    }
    setResubmitting(true);
    try {
      const res = await fetch(`/api/travel-requests/${resubmitRequest.id}/resubmit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(resubmitForm),
      });
      const json = await res.json();
      if (json.success) {
        setResubmitRequest(null);
        triggerToast("Request resubmitted for approval");
        fetchRequests();
      } else {
        triggerToast(json.error || "Failed to resubmit request", "error");
      }
    } catch {
      triggerToast("An error occurred", "error");
    } finally {
      setResubmitting(false);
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

  return (
    <div className={pageContainerClass({ className: "font-sans" })}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5">
        <div>
          <h2 className="page-title text-on-surface">Travel Requests</h2>
          <p className="text-sm text-on-surface-variant mt-1">Submit and manage your travel requests.</p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-md cursor-pointer shrink-0 w-fit"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          New Travel Request
        </button>
      </div>

      <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-ambient overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/10 px-4 py-3">
          <p className="text-xs font-semibold text-on-surface-variant">
            {requests.length} request{requests.length === 1 ? "" : "s"}
          </p>
          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            Sort
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 pr-8 rounded-lg border border-outline-variant bg-transparent text-xs font-semibold text-on-surface outline-none focus:border-primary cursor-pointer"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="divide-y divide-outline-variant/10">
        {requests.length === 0 ? (
          <div className="p-10 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300 mb-3 block">flight</span>
            <p className="text-on-surface-variant font-medium">No travel requests yet.</p>
            <p className="text-xs text-slate-400 mt-1">Submit a new travel request to get started.</p>
          </div>
        ) : (
          pagedRequests.map(req => (
            <div key={req.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex justify-between items-start flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-bold text-lg text-on-surface">{req.destination}</h3>
                    {statusBadge(req.status)}
                  </div>
                  <p className="text-sm text-on-surface-variant">{req.purpose}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="text-xs text-slate-500 uppercase font-semibold">
                    {formatDate(req.startDate)} - {formatDate(req.endDate)}
                  </p>
                  <p className="font-bold text-on-surface mt-1">
                    Estimated: {req.expectedExpenses?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' }) || "N/A"}
                  </p>
                </div>
              </div>

              {req.status === "REVERTED" && req.revertReason && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg space-y-2">
                  <div>
                    <p className="text-xs font-bold text-amber-700 uppercase mb-1">Changes Requested</p>
                    <p className="text-sm text-amber-900">{req.revertReason}</p>
                    {req.reverter && (
                      <p className="text-xs text-amber-700 mt-1">
                        Requested by {req.reverter.name}
                        {req.revertedAt ? ` on ${formatDate(req.revertedAt)}` : ""}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openResubmit(req)}
                    className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Fix & Resubmit
                  </button>
                </div>
              )}

              {req.status === "REJECTED" && req.rejectionReason && (
                <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg">
                  <p className="text-xs font-bold text-rose-700 uppercase mb-1">Rejection Reason</p>
                  <p className="text-sm text-rose-800">{req.rejectionReason}</p>
                </div>
              )}

              {req.status === "APPROVED" && (
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <span className="text-xs text-emerald-600 font-semibold">
                    Approved by {req.approver?.name || "Manager"} on {formatDate(req.approvedAt)}
                  </span>
                  <button
                    onClick={() => setShowExpenseModal(req)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Submit Actual Expenses
                  </button>
                </div>
              )}

              {req.status === "COMPLETED" && req.expenses && req.expenses.length > 0 && (
                <div className="bg-slate-50 p-4 rounded-lg">
                  <p className="text-xs font-bold text-slate-600 uppercase mb-2">Actual Expense Report</p>
                  <p className="font-bold text-lg text-on-surface">
                    Total: {req.expenses[0].actualExpense?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
                  </p>
                  {req.expenses[0].expenseDetails && Array.isArray(req.expenses[0].expenseDetails) && (
                    <div className="mt-2 space-y-1">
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
                </div>
              )}
            </div>
          ))
        )}
        </div>
        <Pagination currentPage={currentPage} totalItems={sortedRequests.length} itemsPerPage={10} onPageChange={setCurrentPage} />
      </section>

      {/* New Travel Request Modal */}
      {showNewModal && (
        <Modal
          title="New Travel Request"
          subtitle="Submit a trip for approval."
          icon={<span className="material-symbols-outlined text-[20px]">flight</span>}
          onClose={() => setShowNewModal(false)}
          size="sm"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setShowNewModal(false)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer">
                Cancel
              </ModalActionButton>
              <ModalActionButton type="submit" form="travel-new-form" disabled={submitting}
                className="px-4 py-2 rounded-full bg-primary text-white text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50">
                {submitting ? "Submitting..." : "Submit Request"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="travel-new-form" onSubmit={handleCreateRequest} className="space-y-3 text-sm">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Destination</label>
              <input type="text" required placeholder="e.g. Guwahati, Assam"
                value={newDestination} onChange={e => setNewDestination(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Purpose</label>
              <input type="text" required placeholder="e.g. Teacher training workshop"
                value={newPurpose} onChange={e => setNewPurpose(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Start Date</label>
                <DateInput required value={newStartDate} onChange={e => setNewStartDate(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">End Date</label>
                <DateInput required min={newStartDate || undefined} value={newEndDate} onChange={e => setNewEndDate(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Expected Expenses (INR)</label>
              <input type="number" min="0" step="0.01" placeholder="e.g. 5000"
                value={newExpectedExpenses} onChange={e => setNewExpectedExpenses(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
          </form>
        </Modal>
      )}

      {/* Resubmit Travel Request Modal */}
      {resubmitRequest && (
        <Modal
          title="Fix & Resubmit Request"
          subtitle={`Travel request to ${resubmitRequest.destination || "destination"}`}
          icon={<span className="material-symbols-outlined text-[20px]">edit_note</span>}
          onClose={() => setResubmitRequest(null)}
          size="sm"
          footer={
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <ModalActionButton type="button" onClick={() => setResubmitRequest(null)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer">
                Cancel
              </ModalActionButton>
              <ModalActionButton type="submit" form="travel-resubmit-form" disabled={resubmitting}
                className="px-4 py-2 rounded-full bg-primary text-white text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50">
                {resubmitting ? "Resubmitting..." : "Resubmit Request"}
              </ModalActionButton>
            </div>
          }
        >
          {resubmitRequest.revertReason && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <span className="font-bold uppercase tracking-wider text-[11px] block mb-1">Requested changes</span>
              {resubmitRequest.revertReason}
            </div>
          )}
          <form id="travel-resubmit-form" onSubmit={handleResubmit} className="space-y-3 text-sm">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Destination</label>
              <input type="text" required
                value={resubmitForm.destination}
                onChange={e => setResubmitForm({ ...resubmitForm, destination: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Purpose</label>
              <input type="text" required
                value={resubmitForm.purpose}
                onChange={e => setResubmitForm({ ...resubmitForm, purpose: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Start Date</label>
                <DateInput required
                  value={resubmitForm.startDate}
                  onChange={e => setResubmitForm({ ...resubmitForm, startDate: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">End Date</label>
                <DateInput required min={resubmitForm.startDate || undefined}
                  value={resubmitForm.endDate}
                  onChange={e => setResubmitForm({ ...resubmitForm, endDate: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Expected Expenses (INR)</label>
              <input type="number" min="0" step="0.01"
                value={resubmitForm.expectedExpenses}
                onChange={e => setResubmitForm({ ...resubmitForm, expectedExpenses: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
            </div>
          </form>
        </Modal>
      )}

      {/* Submit Expenses Modal */}
      {showExpenseModal && (
        <Modal
          title="Submit Actual Expenses"
          subtitle={`Trip to ${showExpenseModal.destination || "destination"}`}
          icon={<span className="material-symbols-outlined text-[20px]">receipt_long</span>}
          onClose={() => setShowExpenseModal(null)}
          size="md"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton type="button" onClick={() => setShowExpenseModal(null)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors cursor-pointer">
                Cancel
              </ModalActionButton>
              <ModalActionButton type="submit" form="travel-expense-form" disabled={submittingExpense}
                className="px-4 py-2 rounded-full bg-primary text-white text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50">
                {submittingExpense ? "Submitting..." : "Submit Expenses"}
              </ModalActionButton>
            </div>
          }
        >
          <form id="travel-expense-form" onSubmit={handleSubmitExpense} className="space-y-3 text-sm">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Expense Items</label>
                  <button type="button" onClick={() => setExpenseDetails([...expenseDetails, { category: "", amount: "", description: "" }])}
                    className="text-xs text-primary font-semibold hover:underline cursor-pointer">
                    + Add Item
                  </button>
                </div>
                {expenseDetails.map((item, idx) => (
                  <div key={idx} className="flex gap-2 mb-2 items-start">
                    <div className="flex-1 flex flex-col gap-1">
                      <input type="text" placeholder="Category" value={item.category}
                        onChange={e => {
                          const updated = [...expenseDetails];
                          updated[idx] = { ...updated[idx], category: e.target.value };
                          setExpenseDetails(updated);
                        }}
                        className="px-3 py-2 border rounded-lg text-xs focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
                      <div className="flex gap-2">
                        <input type="number" min="0.01" step="0.01" placeholder="Amount" value={item.amount}
                          onChange={e => {
                            const updated = [...expenseDetails];
                            updated[idx] = { ...updated[idx], amount: e.target.value };
                            setExpenseDetails(updated);
                          }}
                          className="flex-1 px-3 py-2 border rounded-lg text-xs focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
                        <input type="text" placeholder="Description" value={item.description}
                          onChange={e => {
                            const updated = [...expenseDetails];
                            updated[idx] = { ...updated[idx], description: e.target.value };
                            setExpenseDetails(updated);
                          }}
                          className="flex-1 px-3 py-2 border rounded-lg text-xs focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
                      </div>
                    </div>
                    {expenseDetails.length > 1 && (
                      <button type="button" onClick={() => removeExpenseLine(idx)}
                        className="text-red-500 hover:text-red-700 mt-1.5 cursor-pointer" title="Remove expense item">
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Notes (optional)</label>
                <textarea rows={2} value={expenseNotes} onChange={e => setExpenseNotes(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Upload Receipts</label>
                <input type="file" multiple onChange={e => setExpenseFiles([...expenseFiles, ...Array.from(e.target.files)])}
                  className="px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-xs" />
                {expenseFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {expenseFiles.map((f, idx) => (
                      <span key={idx} className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded flex items-center gap-1">
                        {f.name}
                        <button type="button" onClick={() => setExpenseFiles(expenseFiles.filter((_, i) => i !== idx))} className="text-red-500 cursor-pointer">
                          <span className="material-symbols-outlined text-[12px]">close</span>
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </form>
        </Modal>
      )}

    </div>
  );
}
