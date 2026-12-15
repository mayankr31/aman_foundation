'use client';

import { ModalActionButton } from "@/components/ui/ModalActions";
import React, { useState } from 'react';
import { KeyRound, Loader2, Save } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { useToast } from '@/context/ToastContext';

export default function ResetPasswordModal({ isOpen, onClose, token, user, onReset }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const handleSave = async (e) => {
    e.preventDefault();

    if (!newPassword || newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/users/${user.id}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newPassword }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');

      toast.success("Password reset successfully!");
      onReset();
      setNewPassword('');
      setConfirmPassword('');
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
      title="Reset Password"
      subtitle={user?.email}
      icon={<KeyRound size={18} />}
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <ModalActionButton
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="reset-password-form"
            disabled={loading}
            className="px-4 py-2 rounded-lg text-white font-bold uppercase tracking-widest text-xs flex items-center gap-2 bg-primary hover:bg-primary-container transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Reset Password
          </ModalActionButton>
        </div>
      }
    >
      <form id="reset-password-form" onSubmit={handleSave} className="space-y-5">
        <div className="flex flex-col gap-2">
          <label className={labelClass}>New Password</label>
          <input
            type="text"
            placeholder="Minimum 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Confirm Password</label>
          <input
            type="text"
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputClass}
          />
        </div>
      </form>
    </Modal>
  );
}
