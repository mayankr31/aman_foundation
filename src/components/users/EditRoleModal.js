'use client';

import { ModalActionButton } from "@/components/ui/ModalActions";
import React, { useMemo, useState } from 'react';
import { UserCog, Loader2, Save } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useToast } from '@/context/ToastContext';
import { formatRoleLabel } from '@/lib/roles';

export default function EditRoleModal({
  isOpen,
  onClose,
  token,
  user,
  roles = [],
  onRoleUpdated,
}) {
  const [roleId, setRoleId] = useState(() => user?.roleId || user?.role?.id || '');
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const currentRoleName = user?.role?.name;
  const selectedRole = useMemo(
    () => roles.find((role) => role.id === roleId),
    [roles, roleId]
  );
  const isPromotingToAdmin =
    selectedRole?.name === 'ADMIN' && currentRoleName !== 'ADMIN';

  const handleSave = async (e) => {
    e.preventDefault();

    if (!roleId) {
      toast.error('Please select a role');
      return;
    }

    if (roleId === (user?.roleId || user?.role?.id)) {
      onClose();
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/users/${user.id}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ roleId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update role');

      toast.success('User role updated successfully!');
      onRoleUpdated?.(data.data);
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !user) return null;

  const labelClass = 'text-[11px] font-bold uppercase tracking-widest text-on-surface-variant';
  const roleOptions = roles.map((role) => ({ value: role.id, label: formatRoleLabel(role) }));

  return (
    <Modal
      title="Edit Role"
      subtitle={user.name || user.username}
      icon={<UserCog size={18} />}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <ModalActionButton
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="edit-role-form"
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-white font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-2 bg-primary hover:bg-primary-container transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Save Role
          </ModalActionButton>
        </div>
      }
    >
      <form id="edit-role-form" onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-col gap-2">
          <label className={labelClass}>Current Role</label>
          <div className="w-full rounded-lg border border-outline-variant bg-surface-container/50 px-3 py-2.5 text-sm font-semibold text-on-surface">
            {formatRoleLabel(user?.role || currentRoleName)}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="edit-role-select" className={labelClass}>
            New Role
          </label>
          <SearchableSelect
            id="edit-role-select"
            value={roleId}
            onChange={setRoleId}
            options={roleOptions}
            placeholder="Select a role"
            searchPlaceholder="Search roles..."
            emptyText="No roles match your search"
          />
        </div>

        <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3">
          <p className="text-xs font-semibold leading-relaxed text-amber-700 dark:text-amber-300">
            Changing the role updates this user&apos;s access rights immediately.
            {isPromotingToAdmin && (
              <> They will receive full Executive Director access to every section.</>
            )}
          </p>
        </div>
      </form>
    </Modal>
  );
}
