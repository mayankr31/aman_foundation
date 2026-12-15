"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import Field from "@/components/ui/Field";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useConfirm } from "@/context/ConfirmContext";
import { formatDate } from "@/lib/date";
import { formatRoleLabel } from "@/lib/roles";
import {
  ASSET_CATEGORIES,
  ASSET_STATUS_CLASSES,
  formatAssetStatus,
  getActiveAssetAssignment,
} from "@/lib/assetConstants";

const footerActions = "flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-3";
const secondaryButton =
  "w-full sm:w-auto px-5 py-2.5 rounded-full border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed";
const primaryButton =
  "w-full sm:w-auto px-5 py-2.5 rounded-full bg-primary text-sm font-semibold text-white hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed";
const successButton =
  "w-full sm:w-auto px-5 py-2.5 rounded-full bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed";

function FieldBlock({ label, hint, error, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <span className="text-[11px] text-on-surface-variant">{hint}</span>
      ) : null}
      {error ? <span className="text-[11px] font-medium text-error">{error}</span> : null}
    </div>
  );
}

function employeeOptions(users = []) {
  return users.map((person) => ({
    value: person.id,
    label: `${person.name} (${formatRoleLabel(person.role)}${
      person.employeeId ? ` · ${person.employeeId}` : ""
    })`,
  }));
}

function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
      {message}
    </p>
  );
}

export function AssetFormModal({ open, asset, assignableUsers = [], onClose, onSaved, token }) {
  const [form, setForm] = useState({
    assetCode: "",
    name: "",
    category: "",
    customCategory: "",
    serialNumber: "",
    description: "",
    condition: "",
    notes: "",
    assignToUserId: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = Boolean(asset);

  useEffect(() => {
    if (!open) return;
    const storedCategory = asset?.category || "";
    const categoryIsKnown = ASSET_CATEGORIES.includes(storedCategory);
    setError("");
    setForm({
      assetCode: asset?.assetCode || "",
      name: asset?.name || "",
      category: storedCategory ? (categoryIsKnown ? storedCategory : "Other") : "",
      customCategory: storedCategory && !categoryIsKnown ? storedCategory : "",
      serialNumber: asset?.serialNumber || "",
      description: asset?.description || "",
      condition: asset?.condition || "",
      notes: asset?.notes || "",
      assignToUserId: "",
    });
  }, [open, asset]);

  if (!open) return null;

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.assetCode.trim()) return setError("Asset ID is required.");
    if (!form.name.trim()) return setError("Asset name is required.");
    if (!isEdit && !form.assignToUserId) return setError("Select the employee this asset is assigned to.");

    setSaving(true);
    try {
      const category =
        form.category === "Other"
          ? form.customCategory.trim() || "Other"
          : form.category.trim();
      const payload = {
        assetCode: form.assetCode,
        name: form.name,
        category: category || null,
        serialNumber: form.serialNumber,
        description: form.description,
        condition: form.condition,
        notes: form.notes,
      };
      if (!isEdit) {
        payload.assignToUserId = form.assignToUserId;
      }

      const res = await fetch(isEdit ? `/api/assets/${asset.id}` : "/api/assets", {
        method: isEdit ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save asset");
      onSaved?.(data.data);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? "Edit Asset" : "Assign New Asset"}
      subtitle={isEdit ? asset.assetCode : "Log a company asset and assign it to an employee."}
      icon={<span className="material-symbols-outlined text-[20px]">inventory_2</span>}
      onClose={onClose}
      size="lg"
      footer={
        <div className={footerActions}>
          <ModalActionButton type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="asset-form"
            disabled={saving || (!isEdit && assignableUsers.length === 0)}
            className={primaryButton}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add & Assign"}
          </ModalActionButton>
        </div>
      }
    >
      <form id="asset-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
          <Field
            label="Asset ID"
            name="assetCode"
            required
            value={form.assetCode}
            onChange={(e) => update("assetCode", e.target.value)}
            placeholder="e.g. AF-LAP-001"
          />
          <Field
            label="Asset Name"
            name="name"
            required
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="e.g. Dell Latitude laptop"
          />
          <Field
            label="Category"
            name="category"
            value={form.category}
            onChange={(e) => update("category", e.target.value)}
            options={ASSET_CATEGORIES}
            placeholder="Select category"
          />
          <Field
            label="Serial Number"
            name="serialNumber"
            value={form.serialNumber}
            onChange={(e) => update("serialNumber", e.target.value)}
            placeholder="Optional"
          />
          {form.category === "Other" && (
            <Field
              label="Custom Category"
              name="customCategory"
              value={form.customCategory}
              onChange={(e) => update("customCategory", e.target.value)}
              placeholder="Enter custom category"
            />
          )}
          <Field
            label="Condition"
            name="condition"
            value={form.condition}
            onChange={(e) => update("condition", e.target.value)}
            placeholder="e.g. Good, working"
          />

          {!isEdit && (
            <div className="sm:col-span-2">
              <FieldBlock
                label="Assign To *"
                hint="You cannot assign an asset to yourself."
                error={
                  assignableUsers.length === 0
                    ? "No employees report to you yet, so an asset cannot be assigned."
                    : ""
                }
              >
                <SearchableSelect
                  value={form.assignToUserId}
                  onChange={(value) => update("assignToUserId", value)}
                  options={employeeOptions(assignableUsers)}
                  placeholder="Select employee"
                  searchPlaceholder="Search employees..."
                  emptyText="No matching employee"
                  disabled={assignableUsers.length === 0}
                  ariaLabel="Assign to employee"
                />
              </FieldBlock>
            </div>
          )}
        </div>

        <Field
          label="Description"
          name="description"
          rows={3}
          value={form.description}
          onChange={(e) => update("description", e.target.value)}
          placeholder="Model, accessories, or other useful details"
        />
        <Field
          label="Notes"
          name="notes"
          rows={2}
          value={form.notes}
          onChange={(e) => update("notes", e.target.value)}
          placeholder="Internal notes about this asset"
        />

        <ErrorBanner message={error} />
      </form>
    </Modal>
  );
}

export function AssetAssignModal({ open, asset, assignableUsers = [], onClose, onSaved, token }) {
  const confirm = useConfirm();
  const [userId, setUserId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = getActiveAssetAssignment(asset);

  useEffect(() => {
    if (!open) return;
    setUserId("");
    setNotes("");
    setError("");
  }, [open, asset]);

  if (!open || !asset) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!userId) return setError("Select an employee.");

    if (current) {
      const confirmed = await confirm({
        title: "Reassign asset",
        message: `Remove ${asset.name} (${asset.assetCode}) from ${
          current.user?.name || "the current holder"
        } and assign it to the selected employee?`,
        confirmText: "Reassign",
        variant: "danger",
      });
      if (!confirmed) return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "assign", userId, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign asset");
      onSaved?.(data.data);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={current ? "Reassign Asset" : "Assign Asset"}
      subtitle={`${asset.name} (${asset.assetCode})`}
      icon={<span className="material-symbols-outlined text-[20px]">assignment_ind</span>}
      onClose={onClose}
      footer={
        <div className={footerActions}>
          <ModalActionButton type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="asset-assign-form"
            disabled={saving || assignableUsers.length === 0}
            className={primaryButton}
          >
            {saving ? "Assigning..." : current ? "Reassign Asset" : "Assign Asset"}
          </ModalActionButton>
        </div>
      }
    >
      <form id="asset-assign-form" onSubmit={submit} className="space-y-4">
        {current && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Currently held by{" "}
            <span className="font-bold">{current.user?.name || "an employee"}</span>. Reassigning will
            mark their assignment as returned.
          </p>
        )}
        <FieldBlock
          label="Assign To *"
          hint="You cannot assign an asset to yourself."
          error={
            assignableUsers.length === 0 ? "No employees report to you yet." : ""
          }
        >
          <SearchableSelect
            value={userId}
            onChange={setUserId}
            options={employeeOptions(assignableUsers)}
            placeholder="Select employee"
            searchPlaceholder="Search employees..."
            emptyText="No matching employee"
            disabled={assignableUsers.length === 0}
            ariaLabel="Assign to employee"
          />
        </FieldBlock>
        <Field
          label="Assignment Notes"
          name="assignNotes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note for this assignment"
        />
        <ErrorBanner message={error} />
      </form>
    </Modal>
  );
}

export function AssetReturnModal({ open, asset, onClose, onSaved, token }) {
  const confirm = useConfirm();
  const [condition, setCondition] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = getActiveAssetAssignment(asset);

  useEffect(() => {
    if (!open) return;
    setCondition("");
    setNotes("");
    setError("");
  }, [open, asset]);

  if (!open || !asset) return null;

  const submit = async (e) => {
    e.preventDefault();
    const confirmed = await confirm({
      title: "Return asset",
      message: `Mark ${asset.name} (${asset.assetCode}) as returned${
        current?.user?.name ? ` from ${current.user.name}` : ""
      }?`,
      confirmText: "Mark as Returned",
      variant: "danger",
    });
    if (!confirmed) return;

    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "return", returnCondition: condition, returnNotes: notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to return asset");
      onSaved?.(data.data);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Return Asset"
      subtitle={`${asset.name} (${asset.assetCode})`}
      icon={<span className="material-symbols-outlined text-[20px]">assignment_return</span>}
      onClose={onClose}
      footer={
        <div className={footerActions}>
          <ModalActionButton type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </ModalActionButton>
          <ModalActionButton type="submit" form="asset-return-form" disabled={saving} className={successButton}>
            {saving ? "Returning..." : "Mark as Returned"}
          </ModalActionButton>
        </div>
      }
    >
      <form id="asset-return-form" onSubmit={submit} className="space-y-4">
        {current && (
          <p className="rounded-lg bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
            Returning from{" "}
            <span className="font-bold text-on-surface">{current.user?.name || "employee"}</span>.
          </p>
        )}
        <Field
          label="Return Condition"
          name="returnCondition"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          placeholder="e.g. Good, minor scratches"
        />
        <Field
          label="Return Notes"
          name="returnNotes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything to note about the returned asset"
        />
        <ErrorBanner message={error} />
      </form>
    </Modal>
  );
}

export function AssetHistoryModal({ open, asset, onClose, canDelete = false, onDelete }) {
  if (!open || !asset) return null;
  const current = getActiveAssetAssignment(asset);
  const status = current ? "ASSIGNED" : "RETURNED";

  return (
    <Modal
      title={asset.name}
      subtitle={`${asset.assetCode}${asset.category ? ` · ${asset.category}` : ""}`}
      icon={<span className="material-symbols-outlined text-[20px]">history</span>}
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {canDelete && onDelete ? (
            <ModalActionButton
              type="button"
              onClick={() => onDelete(asset)}
              className="w-full rounded-full border border-rose-200 px-5 py-2.5 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer sm:w-auto"
            >
              Delete Asset
            </ModalActionButton>
          ) : (
            <span />
          )}
          <ModalActionButton type="button" onClick={onClose} className={primaryButton}>
            Close
          </ModalActionButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className={`text-[11px] font-bold uppercase px-2.5 py-1 rounded-full ${ASSET_STATUS_CLASSES[status] || ""}`}>
            {formatAssetStatus(status)}
          </span>
          {current && (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-100">
              With {current.user?.name || "employee"}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {[
            ["Category", asset.category || "—"],
            ["Serial Number", asset.serialNumber || "—"],
            ["Condition", asset.condition || "—"],
            ["Created By", asset.createdBy?.name || "—"],
            ["Notes", asset.notes || "—"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-surface-container-low px-3 py-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">{label}</p>
              <p className="mt-0.5 text-sm font-semibold text-on-surface break-words">{value}</p>
            </div>
          ))}
        </div>

        {asset.description && (
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Description</p>
            <p className="text-sm text-on-surface-variant whitespace-pre-wrap break-words">{asset.description}</p>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-sm font-bold text-on-surface">Assignment History</h3>
          {(asset.assignments || []).length === 0 ? (
            <p className="text-xs text-on-surface-variant">This asset has never been assigned.</p>
          ) : (
            <div className="space-y-2">
              {asset.assignments.map((assignment) => (
                <div key={assignment.id} className="rounded-lg border border-outline-variant/20 px-3 py-2.5">
                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                    <p className="text-xs font-bold text-on-surface">
                      {assignment.user?.name || "Employee"}
                      <span className="font-normal text-on-surface-variant"> · {formatRoleLabel(assignment.user?.role)}</span>
                    </p>
                    <span className={`w-fit text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${assignment.returnedAt ? "bg-surface-container text-on-surface-variant" : "bg-emerald-100 text-emerald-700"}`}>
                      {assignment.returnedAt ? "Returned" : "Current"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-on-surface-variant">
                    Assigned {formatDate(assignment.assignedAt)} by {assignment.assignedBy?.name || "—"}
                    {assignment.returnedAt ? ` · Returned ${formatDate(assignment.returnedAt)}` : ""}
                  </p>
                  {(assignment.notes || assignment.returnCondition || assignment.returnNotes) && (
                    <p className="mt-1 text-[11px] text-on-surface-variant break-words">
                      {[assignment.notes, assignment.returnCondition ? `Condition: ${assignment.returnCondition}` : "", assignment.returnNotes].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
