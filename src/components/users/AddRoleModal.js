'use client';

import { ModalActionButton } from "@/components/ui/ModalActions";
import React, { useState } from 'react';
import { ShieldAlert, Loader2, Save, GitBranch } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { useToast } from '@/context/ToastContext';
import { getRoleRank } from '@/lib/roleHierarchy';
import { formatRoleLabel } from '@/lib/roles';

export default function AddRoleModal({
  isOpen,
  onClose,
  token,
  role = null,
  onSaved,
}) {
  const isEditing = Boolean(role?.id);
  const [displayName, setDisplayName] = useState(role ? formatRoleLabel(role) : '');
  const [description, setDescription] = useState(role?.description || '');
  const [rank, setRank] = useState(getRoleRank(role) ?? 10);
  const [displayInRegister, setDisplayInRegister] = useState(role?.displayInRegister ?? true);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const handleSave = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error("Role name is required");
      return;
    }

    const rankValue = Number(rank);
    if (!Number.isInteger(rankValue) || rankValue < 0) {
      toast.error("Seniority must be a whole number of 0 or higher");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        isEditing ? `/api/roles/${role.id}` : '/api/roles',
        {
          method: isEditing ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            displayName: displayName.trim(),
            description: description.trim(),
            rank: rankValue,
            displayInRegister,
          })
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to ${isEditing ? 'update' : 'create'} role`);

      toast.success(isEditing ? "Role updated successfully!" : "Role created successfully!");
      onSaved?.(data.data);
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const inputClass =
    'w-full rounded-lg border border-outline-variant bg-transparent px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none';
  const labelClass = 'text-[11px] font-bold uppercase tracking-widest text-on-surface-variant';

  return (
    <Modal
      title={isEditing ? 'Edit Role' : 'Create Custom Role'}
      subtitle={isEditing ? 'Update role details' : 'Add System Authority'}
      icon={<ShieldAlert size={18} />}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <ModalActionButton
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="role-form"
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-white font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-2 bg-primary hover:bg-primary-container transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {isEditing ? 'Save Changes' : 'Save Role'}
          </ModalActionButton>
        </div>
      }
    >
      <form id="role-form" onSubmit={handleSave} className="space-y-5">
        {/* Name */}
        <div className="flex flex-col gap-2">
          <label htmlFor="role-name" className={labelClass}>Role Name</label>
          <input
            id="role-name"
            type="text"
            placeholder="e.g. CEO"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            className={inputClass}
          />
          <p className="text-xs text-on-surface-variant">
            Shown exactly as typed across the app.
          </p>
        </div>

        {/* Description */}
        <div className="flex flex-col gap-2">
          <label htmlFor="role-description" className={labelClass}>Description</label>
          <textarea
            id="role-description"
            placeholder="Enter brief description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={inputClass}
          />
        </div>

        {/* Seniority */}
        <div className="flex flex-col gap-2">
          <label htmlFor="role-rank" className={labelClass}>
            Reporting Seniority
          </label>
          <div className="relative">
            <GitBranch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              id="role-rank"
              type="number"
              min={0}
              step={1}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <p className="text-xs text-on-surface-variant">
            Higher number = more senior. Only roles with a higher seniority appear in Reports To.
          </p>
        </div>

        {/* Display in Register toggle */}
        <div className="flex items-center justify-between gap-4 py-2 border-y border-outline-variant/20">
          <div>
            <div className="text-sm font-bold text-on-surface">Display in Registration</div>
            <div className="text-xs text-on-surface-variant">Let users select this role on register page</div>
          </div>
          <button
            type="button"
            onClick={() => setDisplayInRegister(prev => !prev)}
            className={`w-11 h-6 shrink-0 rounded-full relative transition-colors ${
              displayInRegister ? 'bg-primary' : 'bg-surface-container-high'
            }`}
            aria-label="Toggle register visibility"
            aria-pressed={displayInRegister}
          >
            <div
              className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                displayInRegister ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </form>
    </Modal>
  );
}
