"use client";

import { formatDate } from "@/lib/date";
import { formatRoleLabel } from "@/lib/roles";

function Row({ label, value, fullWidth = false, wide = false }) {
  const spanClass = fullWidth
    ? "col-span-2 md:col-span-4"
    : wide
      ? "col-span-2 md:col-span-2"
      : "";
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${spanClass}`}>
      <span className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant break-words">{label}</span>
      <span className="text-sm leading-snug text-on-surface break-words">{value || "—"}</span>
    </div>
  );
}

function Section({ title, children, className = "" }) {
  return (
    <section className={`rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-3.5 shadow-ambient sm:p-5 ${className}`}>
      <h3 className="mb-3 font-headline text-base font-bold text-on-surface sm:text-lg">{title}</h3>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4 sm:grid-cols-2 md:grid-cols-4">{children}</div>
    </section>
  );
}

function ReportingSection({ manager, directReports, hideDirectReports = false }) {
  const reports = Array.isArray(directReports) ? directReports : [];

  return (
    <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-3.5 shadow-ambient sm:p-5">
      <h3 className="mb-3 font-headline text-base font-bold text-on-surface sm:text-lg">Reporting Lines</h3>
      <div className={`grid grid-cols-1 gap-3 ${hideDirectReports ? "" : "lg:grid-cols-3"}`}>
        <div className="min-w-0 rounded-lg border border-outline-variant/20 bg-surface-container-low/40 p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Reports To</p>
          {manager ? (
            <div className="mt-1.5 min-w-0">
              <p className="text-sm font-semibold text-on-surface break-words">{manager.name}</p>
              <p className="mt-0.5 text-xs text-on-surface-variant break-words">
                {formatRoleLabel(manager.role)}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-sm italic text-on-surface-variant">No manager / top level</p>
          )}
        </div>

        {!hideDirectReports && (
        <div className="min-w-0 rounded-lg border border-outline-variant/20 bg-surface-container-low/40 p-3.5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">People Reporting to You</p>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
              {reports.length}
            </span>
          </div>
          {reports.length === 0 ? (
            <p className="mt-1.5 text-sm italic text-on-surface-variant">No one reports to you</p>
          ) : (
            <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {reports.map((report) => (
                <li
                  key={report.id}
                  className="flex min-w-0 items-start justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface break-words">{report.name}</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant break-words">
                      {formatRoleLabel(report.role)}
                    </p>
                  </div>
                  {report.status && (
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                        report.status === "ACTIVE"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {report.status}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        )}
      </div>
    </section>
  );
}

export default function BasicDetailsView({ person }) {
  if (!person) return null;

  const roleName = person.role?.name || person.role;
  const isFellow = roleName === "FELLOW";
  const hasEmployment =
    person.employeeId || person.department || person.dateOfJoining || (!isFellow && person.username);
  const hasExit = person.dateOfLeaving || person.resignationReason || person.inactiveSince;

  return (
    <div className="space-y-4 font-sans">
      {hasEmployment && (
        <Section title="Employment">
          {!isFellow && <Row label="Username" value={person.username} />}
          <Row label="Employee ID" value={person.employeeId} />
          <Row label="Department" value={person.department} />
          <Row label="Role" value={formatRoleLabel(person.role)} />
          <Row label="Date of Joining" value={formatDate(person.dateOfJoining)} />
          <Row label="Status" value={person.status} />
          {person.status === "INACTIVE" && (
            <Row label="Inactive Since" value={formatDate(person.inactiveSince || person.dateOfLeaving)} />
          )}
        </Section>
      )}

      {!isFellow && (person.manager !== undefined || person.directReports !== undefined) && (
        <ReportingSection
          manager={person.manager}
          directReports={person.directReports}
        />
      )}

      {hasExit && (
        <Section title="Exit Details">
          <Row label="Date of Leaving" value={formatDate(person.dateOfLeaving)} />
          <Row label="Reason for Leaving" value={person.resignationReason} fullWidth />
        </Section>
      )}

      <Section title="Personal">
        <Row label="Email" value={person.email} wide />
        <Row label="Phone" value={person.mobile || person.phone} />
        <Row
          label="Highest Qualification"
          value={
            person.highestQualification === "Other" && person.highestQualificationDetail
              ? `Other — ${person.highestQualificationDetail}`
              : person.highestQualification
          }
          wide
        />
        <Row label="Gender" value={person.gender} />
        <Row label="Date of Birth" value={formatDate(person.dob)} />
        <Row label="Marital Status" value={person.maritalStatus} />
        <Row label="Blood Group" value={person.bloodGroup} />
        <Row label="State" value={person.state} />
        <Row label="District" value={person.district} />
        <Row label="Block" value={person.block} />
        <Row label="City / Village" value={person.village} />
        <Row label="Nearby Landmark" value={person.landmark} />
        <Row label="Address" value={person.address} fullWidth />
      </Section>

      {!isFellow && (
        <Section title="Emergency Contact">
          <Row label="Contact Name" value={person.emergencyContactName} />
          <Row label="Contact Phone" value={person.emergencyContactPhone} />
        </Section>
      )}

      <Section title="Government IDs">
        <Row label="Aadhaar Number" value={person.aadharNumber} />
        <Row label="PAN Card" value={person.panCard} />
        <Row label="Voter ID" value={person.voterId} />
      </Section>

      <Section title="Bank Details">
        <Row label="Bank Name" value={person.bankName} />
        <Row label="Account Number" value={person.bankAccountNo} />
        <Row label="IFSC Code" value={person.bankIfsc} />
      </Section>
    </div>
  );
}
