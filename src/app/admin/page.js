'use client';
/* eslint-disable react-hooks/immutability */

import React, { Suspense, useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { UserCheck, UserX, Loader2, Users as UsersIcon, CheckCircle2, ShieldAlert, ArrowRight, Shield, Users, Search, Plus, Trash2, UserPlus, KeyRound, GitBranch, X, LayoutDashboard, UserCog, Pencil } from 'lucide-react';
import { useAuth } from '@/lib/useAuth';
import { useToast } from '@/context/ToastContext';
import UserPermissionsModal from '@/components/users/UserPermissionsModal';
import RolePermissionsModal from '@/components/users/RolePermissionsModal';
import AddRoleModal from '@/components/users/AddRoleModal';
import CreateUserModal from '@/components/users/CreateUserModal';
import EditRoleModal from '@/components/users/EditRoleModal';
import ResetPasswordModal from '@/components/users/ResetPasswordModal';
import DashboardConfigModal from '@/components/users/DashboardConfigModal';
import SurveyTemplatesPanel from '@/components/surveys/SurveyTemplatesPanel';
import AssessmentTemplatesModal from '@/components/AssessmentTemplatesModal';
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import Pagination from '@/components/ui/Pagination';
import { DEPARTMENTS, getDefaultDepartment, getSuggestedDepartments } from '@/lib/organization';
import { formatRoleLabel } from '@/lib/roles';
import { getManagerCandidates, getRoleRank } from '@/lib/roleHierarchy';

const ADMIN_TABS = ['users', 'deactivated', 'approvals', 'roles', 'surveys', 'assessments'];

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 dark:text-teal-400" />
        </div>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}

function AdminPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(null);
  
  // Tab control — derived from the URL so deep links (e.g. global search) work.
  const tabParam = searchParams.get('tab');
  const activeTab = ADMIN_TABS.includes(tabParam) ? tabParam : 'users'; // 'users' | 'approvals' | 'roles' | 'deactivated'

  const selectTab = (tab) => {
    setCurrentPage(1);
    router.replace(tab === 'users' ? '/admin' : `/admin?tab=${tab}`, { scroll: false });
  };

  const [roles, setRoles] = useState([]);
  const [showAssessmentTemplates, setShowAssessmentTemplates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartments, setSelectedDepartments] = useState({});
  const [currentPage, setCurrentPage] = useState(1);
  
  const handleDepartmentChange = (userId, value) => {
    setSelectedDepartments(prev => ({ ...prev, [userId]: value }));
  };

  // Suggested departments for a role are listed first, then the rest.
  const getDepartmentChoices = (roleName) => {
    const suggested = getSuggestedDepartments(roleName);
    return [...suggested, ...DEPARTMENTS.filter((dept) => !suggested.includes(dept))];
  };
  
  // Modals state
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState(null);
  const [dashboardTarget, setDashboardTarget] = useState(null);
  const [isAddRoleOpen, setIsAddRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [editRoleUser, setEditRoleUser] = useState(null);
  const [resetPasswordUser, setResetPasswordUser] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteItemId, setDeleteItemId] = useState(null);
  const [deleteUserModalOpen, setDeleteUserModalOpen] = useState(false);
  const [deleteUserId, setDeleteUserId] = useState(null);
  const [managerUser, setManagerUser] = useState(null);
  const [managerValue, setManagerValue] = useState("");

  const { token, user: currentUser } = useAuth();
  const pendingApprovalsCount = useMemo(() => {
    return users.filter(u => u.status === 'PENDING').length;
  }, [users]);
  const toast = useToast();

  const isDarkMode = true; // Match premium dark theme of dashboard panels

  useEffect(() => {
    if (token) {
      fetchUsers();
      fetchRoles();
    }
  }, [token]);

  const fetchUsers = async (silent = false) => {
    if (!token) return;
    try {
      if (!silent) setLoading(true);
      const res = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch users');
      setUsers(data.data || []);
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchRoles = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/roles?all=true', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setRoles(data.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch roles:', err);
    }
  };

  const handleStatusUpdate = async (userId, newStatus) => {
    try {
      setActionLoading(userId);
      const body = { status: newStatus };
      if (newStatus === 'ACTIVE') {
        const targetUser = users.find((u) => u.id === userId);
        const department =
          selectedDepartments[userId] ||
          targetUser?.department ||
          getDefaultDepartment(targetUser?.role?.name);
        if (department) body.department = department;
      }
      
      const res = await fetch(`/api/users/${userId}/status`, {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to update status`);

      toast.success(`User status updated to ${newStatus}.`);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, status: newStatus } : u));
      if (newStatus === 'ACTIVE') {
        setSelectedDepartments(prev => {
          if (!(userId in prev)) return prev;
          const next = { ...prev };
          delete next[userId];
          return next;
        });
      }
      // Re-sync from the server so status/department changes are reflected
      // correctly across the Active / Deactivated / Approvals tabs.
      await fetchUsers(true);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleManagerChange = async (userId, managerId) => {
    try {
      setActionLoading(userId);
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ managerId: managerId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update reporting line");
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, managerId: managerId || null, manager: managerId ? users.find((m) => m.id === managerId) : null }
            : u
        )
      );
      toast.success("Reporting line updated.");
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setActionLoading(null);
    }
  };

  const handleRoleUpdated = (updated) => {
    if (!updated?.id) return;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === updated.id
          ? {
              ...u,
              roleId: updated.roleId,
              role: updated.role,
              managerId: updated.managerId,
            }
          : u
      )
    );
  };

  const handleDeleteRole = (roleId) => {
    setDeleteItemId(roleId);
    setDeleteModalOpen(true);
  };

  const handleRoleSaved = (savedRole) => {
    if (!savedRole?.id) return;
    setRoles((prev) => {
      const exists = prev.some((role) => role.id === savedRole.id);
      return exists
        ? prev.map((role) => (role.id === savedRole.id ? savedRole : role))
        : [...prev, savedRole];
    });
    // Re-sync users so role chips and Reports To labels show the new name/rank.
    fetchUsers(true);
  };

  const handleConfirmDeleteRole = async () => {
    if (!deleteItemId) return;

    try {
      const res = await fetch(`/api/roles/${deleteItemId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete role');

      toast.success("Role deleted successfully!");
      setRoles(prev => prev.filter(r => r.id !== deleteItemId));
    } catch (error) {
      toast.error(error.message);
    }
    setDeleteModalOpen(false);
    setDeleteItemId(null);
  };

  const handleDeleteUser = (userId) => {
    setDeleteUserId(userId);
    setDeleteUserModalOpen(true);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteUserId) return;
    try {
      setActionLoading(deleteUserId);
      const res = await fetch(`/api/users/${deleteUserId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');

      toast.success("User and all associated profile records deleted successfully!");
      setUsers(prev => prev.filter(u => u.id !== deleteUserId));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setActionLoading(null);
    }
    setDeleteUserModalOpen(false);
    setDeleteUserId(null);
  };

  // Filtered lists
  const pendingUsers = useMemo(() => users.filter(u => u.status === 'PENDING'), [users]);
  const activeUsers = useMemo(() => users.filter(u => u.status === 'ACTIVE'), [users]);
  const deactivatedUsers = useMemo(
    () => users.filter(u => u.status === 'INACTIVE' || u.status === 'REJECTED'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    let list = activeUsers;
    if (activeTab === 'approvals') list = pendingUsers;
    else if (activeTab === 'deactivated') list = deactivatedUsers;
    
    if (!searchQuery.trim()) return list;

    const q = searchQuery.toLowerCase();
    return list.filter(
      u =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.mobile && u.mobile.includes(q))
    );
  }, [activeTab, pendingUsers, activeUsers, deactivatedUsers, searchQuery]);

  const USERS_PER_PAGE = 10;
  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safeUserPage = Math.min(currentPage, totalUserPages);
  const paginatedUsers = useMemo(
    () => filteredUsers.slice((safeUserPage - 1) * USERS_PER_PAGE, safeUserPage * USERS_PER_PAGE),
    [filteredUsers, safeUserPage]
  );

  if (currentUser?.roleName !== 'ADMIN') {
    return (
      <div className="flex items-center justify-center min-h-[60vh] flex-col gap-3 font-sans">
        <ShieldAlert className="w-12 h-12 text-rose-500 animate-pulse" />
        <p className="text-rose-500 font-bold uppercase tracking-widest text-sm">Access Denied</p>
        <p className="text-xs text-slate-500">Administrator authorization is required to access this system.</p>
      </div>
    );
  }

  const managerChoices = managerUser
    ? getManagerCandidates(users, managerUser.role, { excludeUserId: managerUser.id })
    : [];
  const currentManagerUser = managerUser?.managerId
    ? users.find((u) => u.id === managerUser.managerId)
    : null;
  const currentManagerMissing =
    currentManagerUser && !managerChoices.some((manager) => manager.id === currentManagerUser.id);

  return (
    <div className="p-6 md:p-10 pb-24 max-w-7xl mx-auto w-full space-y-8 font-sans">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-slate-900 dark:text-white">
            Admin Portal
          </h1>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 mt-2">
            Dynamic access parameters & user authorization dashboard
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {activeTab === 'roles' && (
            <button
              onClick={() => {
                setEditingRole(null);
                setIsAddRoleOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-primary hover:bg-primary-container text-white text-xs font-bold uppercase tracking-widest transition-all flex items-center gap-2 hover:scale-105 active:scale-100 shadow-[0_4px_12px_rgba(26,122,94,0.2)]"
            >
              <Plus size={14} /> Add Role
            </button>
          )}

          {activeTab !== 'roles' && activeTab !== 'surveys' && (
            <button
              onClick={() => setIsCreateUserOpen(true)}
              className="px-4 py-2 rounded-full bg-primary hover:bg-primary-container text-white text-xs font-bold uppercase tracking-widest transition-all flex items-center gap-2 hover:scale-105 active:scale-100 shadow-[0_4px_12px_rgba(26,122,94,0.2)]"
            >
              <UserPlus size={14} /> Create User
            </button>
          )}

          <div className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <UsersIcon size={14} />
            {activeUsers.length} Active
          </div>
          
          <button
            onClick={() => selectTab('approvals')}
            className={`relative px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all border ${
              activeTab === 'approvals'
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                : 'bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300 dark:border-white/10 text-slate-600 border-slate-200'
            }`}
          >
            Pending Approvals <ArrowRight size={14} />
            {pendingApprovalsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white text-[9px] font-black">
                {pendingApprovalsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile tab selector */}
      <div className="md:hidden font-sans">
        <label htmlFor="admin-tab" className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
          Admin section
        </label>
        <select
          id="admin-tab"
          value={activeTab}
          onChange={(e) => selectTab(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-primary dark:border-white/10 dark:bg-[#0d1320] dark:text-white"
        >
          <option value="users">Active Users</option>
          <option value="deactivated">Deactivated</option>
          <option value="approvals">Approvals Queue</option>
          <option value="roles">Role Switches</option>
          <option value="surveys">Survey Templates</option>
          <option value="assessments">Assessment Questions</option>
        </select>
      </div>

      {/* Tabs */}
      <div className="hidden md:flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-white/5 w-full sm:w-fit overflow-x-auto no-scrollbar tabs-mobile-wrap">
        <button
          onClick={() => selectTab('users')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'users'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Users size={14} />
          Active Users
        </button>
        <button
          onClick={() => selectTab('deactivated')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'deactivated'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <UserX size={14} />
          Deactivated
        </button>
        <button
          onClick={() => selectTab('approvals')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'approvals'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <UserCheck size={14} />
          Approvals Queue
        </button>
        <button
          onClick={() => selectTab('roles')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'roles'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Shield size={14} />
          Role Switches
        </button>
        <button
          onClick={() => selectTab('surveys')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'surveys'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">assignment</span>
          Survey Templates
        </button>
        <button
          onClick={() => selectTab('assessments')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
            activeTab === 'assessments'
              ? 'bg-white dark:bg-white/10 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">quiz</span>
          Assessment Questions
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 dark:text-teal-400" />
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* USERS / APPROVALS TAB */}
          {(activeTab === 'users' || activeTab === 'approvals' || activeTab === 'deactivated') && (
            <>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={`Search ${activeTab === 'users' ? 'users' : activeTab === 'approvals' ? 'pending approvals' : 'deactivated users'} by name, email...`}
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl text-xs font-medium border outline-none transition-all bg-white dark:bg-[#0d1320] dark:border-white/5 border-slate-200 dark:text-white text-slate-900 placeholder-slate-400 dark:placeholder-slate-600 focus:border-primary shadow-sm"
                />
              </div>

              {filteredUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 rounded-3xl border border-dashed dark:border-white/5 border-slate-200 bg-white dark:bg-[#0d1320] text-center">
                  <div className="w-16 h-16 rounded-full bg-slate-50 dark:bg-white/5 text-slate-400 flex items-center justify-center mb-4">
                    <CheckCircle2 size={32} />
                  </div>
                  <h3 className="text-base font-bold dark:text-white text-slate-800">No entries found</h3>
                  <p className="text-xs text-slate-400 max-w-xs mt-1">There are no matches for your query in this section.</p>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0d1320] border border-slate-200 dark:border-white/5 rounded-3xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="mobile-card-table w-full min-w-[1050px] table-fixed text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-white/[0.02] text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                          <th className="w-[17%] py-4 px-3 align-middle">Name</th>
                          <th className="w-[12%] py-4 px-3 align-middle">Username</th>
                          <th className="w-[22%] py-4 px-3 align-middle">Email Address</th>
                          <th className="w-[11%] py-4 px-3 align-middle">Mobile</th>
                          <th className="w-[13%] py-4 px-3 align-middle">Role</th>
                          <th className="w-[10%] py-4 px-3 align-middle">Status</th>
                          <th className="w-[15%] py-4 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedUsers.map((item, idx) => (
                          <motion.tr
                            key={item.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.02 }}
                            className="border-t border-slate-200 dark:border-white/5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors"
                          >
                            <td data-label="" className="py-4 px-3 align-middle font-bold dark:text-white text-slate-800 overflow-hidden">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-8 h-8 shrink-0 rounded-lg bg-primary/15 text-primary flex items-center justify-center font-bold">
                                  {item.name ? item.name.charAt(0).toUpperCase() : item.username.charAt(0).toUpperCase()}
                                </div>
                                <span className="min-w-0 break-words">{item.name || item.username}</span>
                              </div>
                            </td>
                            <td data-label="Username" className="py-4 px-3 align-middle text-slate-500 break-words overflow-hidden">@{item.username}</td>
                            <td data-label="Email" className="py-4 px-3 align-middle text-slate-500 break-words overflow-hidden">{item.email}</td>
                            <td data-label="Mobile" className="py-4 px-3 align-middle text-slate-500 overflow-hidden">{item.mobile || '—'}</td>
                            <td data-label="Role" className="py-4 px-3 align-middle font-semibold dark:text-gray-300 text-slate-700 overflow-hidden">
                              <span className="inline-block max-w-full px-2 py-1 rounded bg-slate-100 dark:bg-white/5 tracking-wide text-[10px] truncate align-middle">
                                {formatRoleLabel(item.role)}
                              </span>
                            </td>
                            <td data-label="Status" className="py-4 px-3 align-middle overflow-hidden">
                              <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest ${
                                item.status === 'ACTIVE'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : item.status === 'PENDING'
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              }`}>
                                {item.status}
                              </span>
                            </td>
                            <td data-label="Actions" className="py-4 px-3 align-middle">
                              <div className="flex items-center justify-center gap-2 flex-wrap">
                                {activeTab === 'approvals' ? (
                                  <>
                                    <select
                                      value={selectedDepartments[item.id] || getDefaultDepartment(item.role?.name)}
                                      onChange={(e) => handleDepartmentChange(item.id, e.target.value)}
                                      className="py-1.5 px-2 rounded-lg text-[10px] font-bold tracking-wider bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-gray-300 outline-none"
                                    >
                                      <option value="" disabled>Select Dept</option>
                                      {getDepartmentChoices(item.role?.name).map((dept) => (
                                        <option key={dept} value={dept}>{dept}</option>
                                      ))}
                                    </select>
                                    <button
                                      onClick={() => {
                                        if (!selectedDepartments[item.id] && !getDefaultDepartment(item.role?.name)) {
                                          toast.error("Please select a department before approving.");
                                          return;
                                        }
                                        handleStatusUpdate(item.id, 'ACTIVE');
                                      }}
                                      disabled={actionLoading === item.id}
                                      className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 transition-all hover:scale-105 active:scale-100"
                                    >
                                      {actionLoading === item.id ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />}
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => handleStatusUpdate(item.id, 'REJECTED')}
                                      disabled={actionLoading === item.id}
                                      className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-all hover:scale-105 active:scale-100"
                                    >
                                      {actionLoading === item.id ? <Loader2 size={12} className="animate-spin" /> : <UserX size={12} />}
                                      Reject
                                    </button>
                                    {item.id !== currentUser?.id && (
                                      <button
                                        onClick={() => setEditRoleUser(item)}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/20 transition-all hover:scale-105"
                                      >
                                        <UserCog size={12} />
                                        Edit Role
                                      </button>
                                    )}
                                    {item.id !== currentUser?.id && (
                                      <button
                                        onClick={() => handleDeleteUser(item.id)}
                                        disabled={actionLoading === item.id}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-[#f43f5e]/10 hover:bg-[#f43f5e]/20 text-[#f43f5e] border border-[#f43f5e]/20 transition-all hover:scale-105 cursor-pointer"
                                      >
                                        <Trash2 size={12} />
                                        Delete
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {item.status !== 'ACTIVE' ? (
                                      <button
                                        onClick={() => handleStatusUpdate(item.id, 'ACTIVE')}
                                        disabled={actionLoading === item.id}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 transition-all hover:scale-105"
                                      >
                                        {actionLoading === item.id ? <Loader2 size={12} className="animate-spin" /> : <UserCheck size={12} />}
                                        Activate
                                      </button>
                                    ) : (
                                      <button
                                        onClick={() => handleStatusUpdate(item.id, 'INACTIVE')}
                                        disabled={actionLoading === item.id}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-slate-500/10 hover:bg-slate-500/20 text-slate-500 border border-slate-500/20 transition-all hover:scale-105"
                                      >
                                        {actionLoading === item.id ? <Loader2 size={12} className="animate-spin" /> : <UserX size={12} />}
                                        Deactivate
                                      </button>
                                    )}
                                    {item.status === 'ACTIVE' && item.createdById === currentUser?.id && (
                                      <button
                                        onClick={() => setResetPasswordUser(item)}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 transition-all hover:scale-105"
                                      >
                                        <KeyRound size={12} />
                                        Reset Password
                                      </button>
                                    )}
                                    {item.id !== currentUser?.id && (
                                      <button
                                        onClick={() => {
                                          setManagerUser(item);
                                          setManagerValue(item.managerId || "");
                                        }}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20 transition-all hover:scale-105"
                                      >
                                        <GitBranch size={12} />
                                        Reports To
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setSelectedUser(item)}
                                      className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 dark:text-gray-300 dark:border-white/10 border border-slate-200 text-slate-600 transition-all hover:scale-105"
                                    >
                                      <ShieldAlert size={12} />
                                      Edit Permissions
                                    </button>
                                    {item.id !== currentUser?.id && (
                                      <button
                                        onClick={() => setEditRoleUser(item)}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/20 transition-all hover:scale-105"
                                      >
                                        <UserCog size={12} />
                                        Edit Role
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setDashboardTarget({ scope: 'user', entity: item })}
                                      className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 transition-all hover:scale-105"
                                    >
                                      <LayoutDashboard size={12} />
                                      Dashboard
                                    </button>
                                    {item.id !== currentUser?.id && activeTab === 'deactivated' && (
                                      <button
                                        onClick={() => handleDeleteUser(item.id)}
                                        disabled={actionLoading === item.id}
                                        className="py-1.5 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 bg-[#f43f5e]/10 hover:bg-[#f43f5e]/20 text-[#f43f5e] border border-[#f43f5e]/20 transition-all hover:scale-105 cursor-pointer"
                                      >
                                        <Trash2 size={12} />
                                        Delete
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </motion.tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination currentPage={safeUserPage} totalItems={filteredUsers.length} itemsPerPage={USERS_PER_PAGE} onPageChange={setCurrentPage} />
                </div>
              )}
            </>
          )}

          {/* ROLES TAB */}
          {activeTab === 'roles' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {roles.length === 0 && (
                <div className="md:col-span-2 lg:col-span-3 flex flex-col items-center justify-center py-20 rounded-3xl border border-dashed dark:border-white/5 border-slate-200 bg-white dark:bg-[#0d1320] text-center">
                  <div className="w-16 h-16 rounded-full bg-slate-50 dark:bg-white/5 text-slate-400 flex items-center justify-center mb-4">
                    <Shield size={32} />
                  </div>
                  <h3 className="text-base font-bold dark:text-white text-slate-800">No roles found</h3>
                  <p className="text-xs text-slate-400 max-w-xs mt-1">Add a role to get started.</p>
                </div>
              )}
              {roles.map(roleItem => {
                const isAdmin = roleItem.name === 'ADMIN';

                return (
                  <motion.div
                    key={roleItem.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-6 rounded-3xl border dark:border-white/5 border-slate-200 bg-white dark:bg-[#0d1320] flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div>
                      <div className="flex justify-between items-center mb-4 gap-2">
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                          <Shield size={20} />
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <span className="px-2.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-500/10 text-slate-500">
                            Rank {getRoleRank(roleItem)}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            roleItem.displayInRegister
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-slate-500/10 text-slate-500'
                          }`}>
                            {roleItem.displayInRegister ? 'Register Visible' : 'Hidden Role'}
                          </span>
                        </div>
                      </div>
                      <h3 className="text-base font-extrabold dark:text-white text-slate-800">
                        {formatRoleLabel(roleItem)}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        {roleItem.description || 'Provides default capability profile inside system apps.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-6">
                      <button
                        onClick={() => setEditingRole(roleItem)}
                        className="flex-grow py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 border border-sky-500/10 transition-colors"
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                      <button
                        onClick={() => setDashboardTarget({ scope: 'role', entity: roleItem })}
                        className="flex-grow py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 border border-indigo-500/10 transition-colors"
                      >
                        <LayoutDashboard size={12} />
                        Dashboard
                      </button>
                      {!isAdmin && (
                        <>
                          <button
                            onClick={() => setSelectedRole(roleItem)}
                            className="flex-grow py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 bg-primary/15 text-primary hover:bg-primary/25 border border-primary/10 transition-colors"
                          >
                            <ShieldAlert size={12} />
                            Permissions
                          </button>
                          <button
                            onClick={() => handleDeleteRole(roleItem.id)}
                            className="py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/10 transition-colors"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {activeTab === 'surveys' && <SurveyTemplatesPanel token={token} />}

          {activeTab === 'assessments' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#0d1320] font-sans">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="max-w-2xl">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Assessment Questions
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">
                    Manage the Reading Fluency (RF/FLN), Social-Emotional Learning (SEL),
                    and subject assessment questions used across all student assessments.
                  </p>
                  <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
                    Admin can always edit. Assigned program staff can edit the question
                    banks for their schools. Only Admin can delete a question, and
                    questions that already have responses cannot be deleted.
                  </p>
                </div>
                <button
                  onClick={() => setShowAssessmentTemplates(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold uppercase tracking-widest text-white shadow-md transition-colors hover:bg-primary-container"
                >
                  <span className="material-symbols-outlined text-[16px]">edit_note</span>
                  Manage Questions
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {showAssessmentTemplates && (
        <AssessmentTemplatesModal
          token={token}
          onClose={() => setShowAssessmentTemplates(false)}
        />
      )}

      {/* Permissions modals */}
      <UserPermissionsModal
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        user={selectedUser}
        isDarkMode={isDarkMode}
        token={token}
      />

      <RolePermissionsModal
        isOpen={!!selectedRole}
        onClose={() => setSelectedRole(null)}
        role={selectedRole}
        isDarkMode={isDarkMode}
        token={token}
      />

      {(isAddRoleOpen || Boolean(editingRole)) && (
        <AddRoleModal
          key={editingRole?.id || 'new-role'}
          isOpen
          onClose={() => {
            setIsAddRoleOpen(false);
            setEditingRole(null);
          }}
          isDarkMode={isDarkMode}
          token={token}
          role={editingRole}
          onSaved={handleRoleSaved}
        />
      )}

      <CreateUserModal
        isOpen={isCreateUserOpen}
        onClose={() => setIsCreateUserOpen(false)}
        isDarkMode={isDarkMode}
        token={token}
        roles={roles}
        onUserCreated={(newUser) => setUsers(prev => [newUser, ...prev])}
      />

      {editRoleUser && (
        <EditRoleModal
          isOpen
          onClose={() => setEditRoleUser(null)}
          isDarkMode={isDarkMode}
          token={token}
          user={editRoleUser}
          roles={roles}
          onRoleUpdated={handleRoleUpdated}
        />
      )}

      <ResetPasswordModal
        isOpen={!!resetPasswordUser}
        onClose={() => setResetPasswordUser(null)}
        isDarkMode={isDarkMode}
        token={token}
        user={resetPasswordUser}
        onReset={() => {}}
      />

      <DashboardConfigModal
        isOpen={!!dashboardTarget}
        onClose={() => setDashboardTarget(null)}
        scope={dashboardTarget?.scope}
        entity={dashboardTarget?.entity}
        token={token}
      />

      {managerUser && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="bg-white dark:bg-[#151e2d] border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Reports To</h3>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
                  Choose the manager for {managerUser.name || managerUser.username}.
                </p>
              </div>
              <button
                onClick={() => setManagerUser(null)}
                className="p-2 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Manager</label>
            <select
              value={managerValue}
              onChange={(e) => setManagerValue(e.target.value)}
              className="mt-1 w-full py-2.5 px-3 rounded-xl text-sm bg-slate-50 dark:bg-[#0d1320] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-200 outline-none"
            >
              <option value="">No manager / top level</option>
              {currentManagerMissing && currentManagerUser && (
                <option value={currentManagerUser.id}>
                  {currentManagerUser.name} ({formatRoleLabel(currentManagerUser.role)}) — current
                </option>
              )}
              {managerChoices.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name} ({formatRoleLabel(manager.role)})
                </option>
              ))}
            </select>
            <p className="mt-2 text-[11px] text-slate-400">
              Only roles senior to {formatRoleLabel(managerUser.role)} are listed.
            </p>

            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setManagerUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const ok = await handleManagerChange(managerUser.id, managerValue);
                  if (ok) setManagerUser(null);
                }}
                disabled={actionLoading === managerUser.id}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold disabled:opacity-60 flex items-center gap-2"
              >
                {actionLoading === managerUser.id && <Loader2 size={14} className="animate-spin" />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeleteItemId(null);
        }}
        onConfirm={handleConfirmDeleteRole}
        title="Delete Role"
        message="Are you sure you want to delete this role? This action is permanent and cannot be undone."
      />

      <ConfirmDeleteModal
        isOpen={deleteUserModalOpen}
        onClose={() => {
          setDeleteUserModalOpen(false);
          setDeleteUserId(null);
        }}
        onConfirm={handleConfirmDeleteUser}
        title="Delete User Account"
        message="Are you sure you want to delete this user? All corresponding profile records, goals, and evaluations will be permanently deleted. This action cannot be undone."
      />
      
    </div>
  );
}
