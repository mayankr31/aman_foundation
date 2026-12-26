"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { pageContainerClass } from "@/components/ui/PageContainer";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { formatDate } from "@/lib/date";
import { formatINR, REIMBURSEMENT_STATUSES } from "@/lib/reimbursementCategories";
import ReimbursementStatusBadge from "@/components/reimbursements/ReimbursementStatusBadge";
import ReimbursementSummary from "@/components/reimbursements/ReimbursementSummary";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import usePagination from "@/lib/usePagination";

const FILTERS = ["ALL", ...REIMBURSEMENT_STATUSES];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount", label: "Highest amount" },
  { value: "title", label: "Title A–Z" },
];

function claimYear(claim) {
  const date = new Date(claim?.createdAt || Date.now());
  return Number.isNaN(date.getTime()) ? "" : String(date.getFullYear());
}

export default function ReimbursementsPage() {
  const { token, user, isInitializing, can } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [selected, setSelected] = useState(null);
  const canWrite = can("reimbursements", "WRITE");

  useEffect(() => {
    if (isInitializing) return;

    if (!user) {
      router.replace("/");
      return;
    }
    if (user.roleName === "ADMIN") {
      router.replace("/reimbursements/manage");
      return;
    }
    if (!can("reimbursements")) {
      router.replace("/");
      return;
    }
    if (!token) return;

    let cancelled = false;
    const loadClaims = async () => {
      try {
        const res = await fetch("/api/reimbursements", {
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
        console.error("Fetch reimbursements error:", error);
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

  const filteredClaims = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return claims.filter((claim) => {
      const matchesStatus = statusFilter === "ALL" || claim.status === statusFilter;
      const matchesSearch =
        !query ||
        (claim.title || "").toLowerCase().includes(query) ||
        (claim.purpose || "").toLowerCase().includes(query) ||
        claimYear(claim).includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [claims, statusFilter, searchQuery]);

  const sortedClaims = useMemo(() => {
    const list = [...filteredClaims];
    switch (sortBy) {
      case "oldest":
        return list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      case "amount":
        return list.sort((a, b) => Number(b.totalClaimed || 0) - Number(a.totalClaimed || 0));
      case "title":
        return list.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
      default:
        return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
  }, [filteredClaims, sortBy]);

  const { pageItems: pagedClaims, currentPage, setCurrentPage } = usePagination(sortedClaims, 10);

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

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className={pageContainerClass({ className: "font-sans" })}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="page-title text-on-surface">Reimbursements</h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Submit expense claims and track their verification, approval and payment.
          </p>
        </div>
        {canWrite && (
          <Link
            href="/reimbursements/new"
            className="w-full sm:w-auto justify-center gradient-primary bg-primary text-on-primary px-4 py-2 rounded-full text-sm font-semibold hover:opacity-90 transition-opacity flex items-center gap-2 shadow-glow shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            New Claim
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 mb-5">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-amber-700">Pending Claims</p>
          <p className="text-base sm:text-xl font-bold text-amber-900 mt-1.5 break-words">{formatINR(totals.pending)}</p>
          <p className="text-[11px] sm:text-xs text-amber-700 mt-1">{totals.pendingCount} awaiting verification</p>
        </div>
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-violet-700">Verified</p>
          <p className="text-base sm:text-xl font-bold text-violet-900 mt-1.5 break-words">{formatINR(totals.verified)}</p>
          <p className="text-[11px] sm:text-xs text-violet-700 mt-1">{totals.verifiedCount} awaiting Executive Director approval</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-emerald-700">Approved</p>
          <p className="text-base sm:text-xl font-bold text-emerald-900 mt-1.5 break-words">{formatINR(totals.approved)}</p>
          <p className="text-[11px] sm:text-xs text-emerald-700 mt-1">{totals.approvedCount} awaiting payment</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-blue-700">Reimbursed</p>
          <p className="text-base sm:text-xl font-bold text-blue-900 mt-1.5 break-words">{formatINR(totals.reimbursed)}</p>
          <p className="text-[11px] sm:text-xs text-blue-700 mt-1">Total paid out to you</p>
        </div>
      </div>

      <section
        className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-ambient overflow-hidden"
        data-list-page-param="page"
        data-list-detail-prefix="/reimbursements/new/"
      >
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative w-full sm:max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">search</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search claims..."
                aria-label="Search claims"
                className="w-full pl-9 pr-3 py-2 rounded-full border border-outline-variant bg-transparent text-sm text-on-surface outline-none focus:border-primary"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
              Sort
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                className="px-3 py-1.5 pr-8 rounded-lg border border-outline-variant bg-transparent text-xs font-semibold text-on-surface outline-none focus:border-primary cursor-pointer"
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
            <span className="material-symbols-outlined text-4xl text-slate-300 mb-3 block">receipt_long</span>
            <p className="text-on-surface-variant font-medium">
              {claims.length === 0 ? "No reimbursement claims yet." : "No claims match this filter."}
            </p>
            {claims.length === 0 && canWrite && (
              <Link href="/reimbursements/new" className="text-primary text-sm font-semibold hover:underline mt-2 inline-block">
                Submit your first claim
              </Link>
            )}
          </div>
        ) : (
          pagedClaims.map((claim) => (
            <div key={claim.id} className="p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-on-surface truncate">{claim.title}</h3>
                    <ReimbursementStatusBadge status={claim.status} />
                  </div>
                  {claim.purpose && (
                    <p className="text-sm text-on-surface-variant mt-1 line-clamp-2">{claim.purpose}</p>
                  )}
                  <p className="text-xs text-on-surface-variant mt-1.5">
                    Submitted {formatDate(claim.createdAt)} · {claim.items?.length || 0} expense line{(claim.items?.length || 0) === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Claimed</p>
                  <p className="text-lg font-bold text-on-surface">{formatINR(claim.totalClaimed)}</p>
                  {claim.status === "REIMBURSED" && (
                    <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                      {formatINR(claim.totalReimbursed ?? claim.totalApproved)} reimbursed
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 mt-3 pt-3 border-t border-surface-container-high">
                <button
                  type="button"
                  onClick={() => setSelected(claim)}
                  className="px-3 py-1.5 rounded-full bg-surface-container-low text-on-surface text-xs font-semibold hover:bg-surface-container-high transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">visibility</span>
                  View Details
                </button>
                {canWrite && claim.status === "PENDING" && (
                  <Link
                    href={`/reimbursements/new?id=${claim.id}`}
                    data-list-item-key={claim.id}
                    className="px-3 py-1.5 rounded-full border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container-low transition-colors flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Edit
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
        </div>
        <Pagination currentPage={currentPage} totalItems={sortedClaims.length} itemsPerPage={10} onPageChange={setCurrentPage} />
      </section>

      {selected && (
        <Modal
          title="Reimbursement Details"
          subtitle={selected.title}
          icon={<span className="material-symbols-outlined text-[20px]">receipt_long</span>}
          onClose={() => setSelected(null)}
          size="lg"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              {canWrite && selected.status === "PENDING" && (
                <Link
                  href={`/reimbursements/new?id=${selected.id}`}
                  className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-xs font-bold uppercase tracking-wider hover:bg-surface-container-low transition-colors"
                >
                  Edit Claim
                </Link>
              )}
              <ModalActionButton
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
              >
                Close
              </ModalActionButton>
            </div>
          }
        >
          <ReimbursementSummary reimbursement={selected} />
        </Modal>
      )}
    </div>
  );
}
