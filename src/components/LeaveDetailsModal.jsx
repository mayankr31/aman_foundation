"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import Modal from "@/components/ui/Modal";
import { formatDate } from "@/lib/date";
import { formatRoleLabel } from "@/lib/roles";
import { POLICY_FLAGS, getPolicyFlagLabel } from "@/lib/leavePolicy";

function formatStoredDates(value) {
  return String(value || "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (match) => formatDate(match));
}

function DetailRow({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
        {label}
      </p>
      <div className="text-sm text-on-surface mt-1 break-words">{children}</div>
    </div>
  );
}

export default function LeaveDetailsModal({ leave, onClose, canReview = false, onApprove, onReject }) {
  if (!leave) return null;

  const flags = (leave.policyFlags || []).filter(
    (flag) => flag !== POLICY_FLAGS.MEDICAL_CERTIFICATE_REQUIRED
  );
  const statusClass =
    leave.status === "APPROVED"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
      : leave.status === "REJECTED"
        ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";

  return (
    <Modal
      title="Leave Details"
      subtitle={leave.user?.name || "Unknown applicant"}
      onClose={onClose}
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <ModalActionButton
            type="button"
            onClick={onClose}
            className="w-full rounded-full border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container sm:w-auto cursor-pointer"
          >
            Close
          </ModalActionButton>
          {canReview && leave.status === "PENDING" && (
            <>
              <ModalActionButton
                type="button"
                onClick={() => onReject?.(leave)}
                className="w-full rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 sm:w-auto cursor-pointer"
              >
                Reject
              </ModalActionButton>
              <ModalActionButton
                type="button"
                onClick={() => onApprove?.(leave)}
                className="w-full rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 sm:w-auto cursor-pointer"
              >
                Approve
              </ModalActionButton>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-widest ${statusClass}`}>
            {leave.status}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-on-surface-variant">
            {leave.days ? `${leave.days} day${Number(leave.days) === 1 ? "" : "s"}` : "Duration not recorded"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <DetailRow label="Applicant">{leave.user?.name || "—"}</DetailRow>
          <DetailRow label="Role">{formatRoleLabel(leave.user?.role)}</DetailRow>
          <DetailRow label="Leave Type">{leave.type || "—"}</DetailRow>
          <DetailRow label="Dates">{formatStoredDates(leave.dates) || "—"}</DetailRow>
          <DetailRow label="Submitted">{formatDate(leave.createdAt)}</DetailRow>
        </div>

        {(leave.compOffWorkedDate ||
          leave.holidayName ||
          leave.medicalCertificateRequired ||
          flags.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {leave.compOffWorkedDate && (
              <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 border border-amber-100 px-2 py-1 rounded">
                Comp-off worked: {formatDate(leave.compOffWorkedDate)}
              </span>
            )}
            {leave.holidayName && (
              <span className="text-[11px] text-sky-700 font-semibold bg-sky-50 border border-sky-100 px-2 py-1 rounded">
                Holiday: {leave.holidayName}
              </span>
            )}
            {leave.medicalCertificateRequired && (
              <span className="text-[11px] text-rose-700 font-semibold bg-rose-50 border border-rose-100 px-2 py-1 rounded">
                Medical certificate required at office
              </span>
            )}
            {flags.map((flag) => (
              <span
                key={flag}
                className="text-[11px] text-amber-700 font-semibold bg-amber-50 border border-amber-100 px-2 py-1 rounded"
              >
                {getPolicyFlagLabel(flag)}
              </span>
            ))}
          </div>
        )}

        <DetailRow label="Reason">
          <p className="whitespace-pre-wrap break-words text-sm text-on-surface leading-relaxed">
            {leave.reason || "No reason provided."}
          </p>
        </DetailRow>

        {leave.status === "REJECTED" && leave.rejectionReason && (
          <DetailRow label="Rejection Reason">
            <p className="whitespace-pre-wrap break-words text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/10 border border-rose-100 dark:border-rose-900/30 rounded-lg px-3 py-2 leading-relaxed">
              {leave.rejectionReason}
            </p>
          </DetailRow>
        )}
      </div>
    </Modal>
  );
}
