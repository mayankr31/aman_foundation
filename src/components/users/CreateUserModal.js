'use client';

import { ModalActionButton } from "@/components/ui/ModalActions";
import React, { useEffect, useState } from 'react';
import { UserPlus, Loader2, Save } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useToast } from '@/context/ToastContext';
import { DEPARTMENTS, getDefaultDepartment, getSuggestedDepartments } from '@/lib/organization';
import { formatRoleLabel } from '@/lib/roles';
import { getManagerCandidates } from '@/lib/roleHierarchy';
import {
  validateMobile,
  validateEmail,
  validatePersonName,
  validatePassword,
  validateRequired,
  firstError,
  toMobileInput,
  toPersonNameInput,
} from '@/lib/validation';

export default function CreateUserModal({ isOpen, onClose, token, roles = [], onUserCreated }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [department, setDepartment] = useState('');
  const [managerId, setManagerId] = useState('');
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const assignableRoles = roles.filter((r) => r.name !== 'ADMIN');
  const selectedRole = roles.find((r) => r.id === roleId);
  const suggestedDepartments = getSuggestedDepartments(selectedRole?.name);
  const managerChoices = getManagerCandidates(managers, selectedRole);

  const handleRoleChange = (nextRoleId) => {
    const nextRole = roles.find((r) => r.id === nextRoleId);
    setRoleId(nextRoleId);
    setDepartment(getDefaultDepartment(nextRole?.name));
    setManagerId('');
  };

  useEffect(() => {
    if (!isOpen || !token) return;
    fetch('/api/users', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((json) => {
        if (json.success) setManagers(json.data || []);
      })
      .catch(() => {});
  }, [isOpen, token]);

  const reset = () => {
    setName('');
    setEmail('');
    setMobile('');
    setPassword('');
    setRoleId('');
    setDepartment('');
    setManagerId('');
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (!roleId) {
      toast.error("Role is required");
      return;
    }
    const validationMessage = firstError([
      validatePersonName(name, { required: true }),
      validateEmail(email, { required: true }),
      validateMobile(mobile, { required: true }),
      validatePassword(password, { required: true }),
      validateRequired(department, "Department"),
    ]);
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim() || undefined,
          password,
          roleId,
          department,
          managerId: managerId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');

      toast.success("User created successfully!");
      onUserCreated(data.data);
      reset();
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
  const roleOptions = assignableRoles.map((role) => ({
    value: role.id,
    label: formatRoleLabel(role),
  }));
  const managerSelectOptions = managerChoices.map((manager) => ({
    value: manager.id,
    label: `${manager.name} (${formatRoleLabel(manager.role)})`,
  }));

  return (
    <Modal
      title="Create User"
      subtitle="Admin Provisioning"
      icon={<UserPlus size={18} />}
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
            form="create-user-form"
            disabled={loading}
            className="px-4 py-2 rounded-lg text-white font-bold uppercase tracking-widest text-xs flex items-center gap-2 bg-primary hover:bg-primary-container transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Create User
          </ModalActionButton>
        </div>
      }
    >
      <form id="create-user-form" onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-col gap-2">
          <label className={labelClass}>Full Name<span className="text-error ml-0.5">*</span></label>
          <input
            type="text"
            placeholder="e.g. Priya Sharma"
            maxLength={60}
            value={name}
            onChange={(e) => setName(toPersonNameInput(e.target.value))}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Email Address<span className="text-error ml-0.5">*</span></label>
          <input
            type="email"
            placeholder="user@example.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Mobile<span className="text-error ml-0.5">*</span></label>
          <input
            type="tel"
            inputMode="numeric"
            maxLength={10}
            pattern="[0-9]{10}"
            title="Enter exactly 10 digits, without +91 or spaces."
            placeholder="e.g. 9876543210"
            value={mobile}
            onChange={(e) => setMobile(toMobileInput(e.target.value))}
            className={inputClass}
          />
          <span className="text-xs text-on-surface-variant">10 digits, numbers only (no +91).</span>
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Password<span className="text-error ml-0.5">*</span></label>
          <input
            type="text"
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          <span className="text-xs text-on-surface-variant">Share this password with the user; they can change it later.</span>
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Role<span className="text-error ml-0.5">*</span></label>
          <SearchableSelect
            value={roleId}
            onChange={handleRoleChange}
            options={roleOptions}
            placeholder="Select a role"
            searchPlaceholder="Search roles..."
            emptyText="No roles match your search"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Reports To</label>
          <SearchableSelect
            value={managerId}
            onChange={setManagerId}
            options={managerSelectOptions}
            placeholder={roleId ? "No manager / top level" : "Select a role first"}
            searchPlaceholder="Search managers..."
            emptyText="No managers match your search"
            disabled={!roleId}
          />
          <span className="text-xs text-on-surface-variant">
            Only roles senior to the selected role are listed.
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label className={labelClass}>Department<span className="text-error ml-0.5">*</span></label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className={inputClass}
            disabled={!roleId}
          >
            <option value="" disabled>Select a department</option>
            {suggestedDepartments.length > 0 && (
              <optgroup label="Suggested for this role">
                {suggestedDepartments.map((dept) => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </optgroup>
            )}
            <optgroup label="All departments">
              {DEPARTMENTS.filter((dept) => !suggestedDepartments.includes(dept)).map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </optgroup>
          </select>
        </div>
      </form>
    </Modal>
  );
}
