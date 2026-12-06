"use client";

import Link from "next/link";
import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { FELLOW_TABS, labelFromSlug } from "@/lib/fellowTabs";
import { getStaffProfileTabs, DEFAULT_STAFF_PROFILE_TAB } from "@/lib/profileTabs";
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import LDJCForm from "@/components/LDJCForm";
import { useToast } from "@/context/ToastContext";
import MonthlyPlanner from "@/components/MonthlyPlanner";
import AssignmentsSection from "@/components/AssignmentsSection";
import TeamCheckInSection from "@/components/TeamCheckInSection";
import PersonalDetailsForm from "@/components/PersonalDetailsForm";
import useAutoScrollActiveTab from "@/lib/useAutoScrollActiveTab";
import EngagementSurveyForm from "@/components/EngagementSurveyForm";
import EngagementSurveyViewer from "@/components/EngagementSurveyViewer";
import PostFellowshipSurveyForm from "@/components/PostFellowshipSurveyForm";
import PostFellowshipSurveyViewer from "@/components/PostFellowshipSurveyViewer";
import { formatDate } from "@/lib/date";
import IndividualFeedbackView from "@/components/IndividualFeedbackView";
import BasicDetailsView from "@/components/BasicDetailsView";
import PhotoLightbox from "@/components/PhotoLightbox";
import FilePreviewLink from "@/components/files/FilePreviewLink";
import FilePreviewImage from "@/components/files/FilePreviewImage";
import Avatar from "@/components/ui/Avatar";
import { exportEngagementSurveyPdf, exportPostFellowshipSurveyPdf } from "@/lib/surveyExport";
import { useSurveyTemplate } from "@/lib/useSurveyTemplate";
import { formatRoleLabel, isProgramStaffRole } from "@/lib/roles";
import { getMissingProfileFields } from "@/lib/profileCompleteness";
import dynamic from "next/dynamic";


const PDFViewerModal = dynamic(() => import("@/components/PDFViewerModal"), { ssr: false });

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 flex justify-center items-center h-96">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      }
    >
      <ProfilePageContent />
    </Suspense>
  );
}

function ProfilePageContent() {
  const { token, isInitializing, user: currentUser, can, canDeleteRecords, setUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPersonalDetailsForm, setShowPersonalDetailsForm] = useState(
    () => searchParams.get("edit") === "1" || searchParams.get("complete") === "1"
  );
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const { template: engagementSurveyTemplate } = useSurveyTemplate("ENGAGEMENT");
  const { template: postFellowshipSurveyTemplate } = useSurveyTemplate("POST_FELLOWSHIP");

  // Fellow specific dashboard states
  const [ldjcRecords, setLdjcRecords] = useState([]);
  const [debriefRecords, setDebriefRecords] = useState([]);
  const [engagementSurveys, setEngagementSurveys] = useState([]);
  const [postFellowshipSurveys, setPostFellowshipSurveys] = useState([]);
  const isFellow = Boolean(profile?.fellow);
  const requestedTabSlug = searchParams.get("tab");
  const staffTabs = getStaffProfileTabs(profile?.role?.name);
  const staffActiveTab =
    staffTabs.find((tab) => tab.slug === requestedTabSlug)?.label ||
    DEFAULT_STAFF_PROFILE_TAB;
  const activeTab = isFellow
    ? labelFromSlug(requestedTabSlug) || "Personal Details"
    : staffActiveTab;
  const { containerRef: tabsContainerRef, setActiveRef: setActiveTabRef } = useAutoScrollActiveTab(
    activeTab,
    !isInitializing && !loading && Boolean(profile)
  );
  const [showPDFModal, setShowPDFModal] = useState(false);
  const [showEngagementForm, setShowEngagementForm] = useState(false);
  const [showPostFellowshipForm, setShowPostFellowshipForm] = useState(false);
  const [viewingSurvey, setViewingSurvey] = useState(null);
  const [viewingPostFellowship, setViewingPostFellowship] = useState(null);

  // LDJC states
  const [showLdjcForm, setShowLdjcForm] = useState(false);
  const [editingLdjc, setEditingLdjc] = useState(null);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteItemId, setDeleteItemId] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/users/profile", {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (json.success) {
          const userProfile = json.data;
          setProfile(userProfile);

          if (userProfile.fellow) {
            const fellowId = userProfile.fellow.id;
            const detailRes = await fetch(`/api/fellows/${fellowId}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            const detailJson = await detailRes.json();
            if (detailJson.success) {
              setLdjcRecords(detailJson.data.ldjcRecords || []);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load profile details:", err);
      } finally {
        setLoading(false);
      }
    }
    if (!isInitializing) {
      if (token) {
        loadProfile();
      } else {
        setLoading(false);
      }
    }
  }, [token, isInitializing]);

  useEffect(() => {
    async function loadDebriefRecords() {
      if (!profile?.fellow?.id || !token) return;
      try {
        const res = await fetch(`/api/fellows/${profile.fellow.id}/observational-debrief`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (json.success) {
          setDebriefRecords(json.data || []);
        }
      } catch (err) {
        console.error("Failed to load observational debrief records:", err);
      }
    }
    if (activeTab === "Observational Debrief Conversation") {
      loadDebriefRecords();
    }
  }, [activeTab, token, profile]);

  useEffect(() => {
    async function loadEngagementSurveys() {
      if (!profile?.fellow?.id || !token) return;
      try {
        const res = await fetch(`/api/fellows/${profile.fellow.id}/engagement-surveys`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (json.success) {
          setEngagementSurveys(json.data || []);
        }
      } catch (err) {
        console.error("Failed to load engagement surveys:", err);
      }
    }
    if (activeTab === "Engagement Survey") {
      loadEngagementSurveys();
    }
  }, [activeTab, token, profile]);

  useEffect(() => {
    async function loadPostFellowshipSurveys() {
      if (!profile?.fellow?.id || !token) return;
      try {
        const res = await fetch(`/api/fellows/${profile.fellow.id}/post-fellowship-survey`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (json.success) {
          setPostFellowshipSurveys(json.data || []);
        }
      } catch (err) {
        console.error("Failed to load post fellowship surveys:", err);
      }
    }
    if (activeTab === "Post Fellowship Survey") {
      loadPostFellowshipSurveys();
    }
  }, [activeTab, token, profile]);

  const handleSubmitEngagementSurvey = async (surveyDate, responses) => {
    try {
      const res = await fetch(`/api/fellows/${profile.fellow.id}/engagement-surveys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ surveyDate, responses })
      });
      const json = await res.json();
      if (json.success) {
        setEngagementSurveys((prev) => [json.data, ...prev]);
        setShowEngagementForm(false);
        toast.success("Engagement survey submitted successfully!");
      } else {
        toast.error(json.error || "Failed to submit survey");
      }
    } catch (err) {
      console.error("Failed to submit engagement survey:", err);
      toast.error("An error occurred while submitting the survey.");
    }
  };

  const handleSubmitPostFellowship = async (surveyDate, responses) => {
    try {
      const res = await fetch(`/api/fellows/${profile.fellow.id}/post-fellowship-survey`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ surveyDate, responses })
      });
      const json = await res.json();
      if (json.success) {
        setPostFellowshipSurveys((prev) => [json.data, ...prev]);
        setShowPostFellowshipForm(false);
        toast.success("Post Fellowship survey submitted successfully!");
      } else {
        toast.error(json.error || "Failed to submit survey");
      }
    } catch (err) {
      console.error("Failed to submit post fellowship survey:", err);
      toast.error("An error occurred while submitting the survey.");
    }
  };

  const handleSavePersonalDetails = async (payload) => {
    try {
      const res = await fetch("/api/users/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to update profile");
        throw new Error(json.error || "Failed to update profile");
      }

      setProfile(json.data);
      setShowPersonalDetailsForm(false);
      if (currentUser) {
        setUser({
          ...currentUser,
          profileIncomplete: Boolean(json.data.profileIncomplete),
        });
      }

      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        try {
          const cached = JSON.parse(decodeURIComponent(atob(storedUser)));
          cached.name = json.data.name;
          cached.email = json.data.email;
          if (json.data.fellow) {
            cached.fellowName = json.data.fellow.name;
            cached.avatar = json.data.fellow.avatar || json.data.avatar || cached.avatar;
          } else {
            cached.avatar = json.data.avatar || cached.avatar;
          }
          localStorage.setItem("user", btoa(encodeURIComponent(JSON.stringify(cached))));
        } catch (e) {
          console.error("Failed to sync cache", e);
        }
      }

      toast.success("Profile updated successfully!");
    } catch (err) {
      console.error("Update personal details error:", err);
      throw err;
    }
  };

  const closePasswordForm = () => {
    setShowPasswordForm(false);
    setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordError("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError("");

    const { currentPassword, newPassword, confirmPassword } = passwordForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("All password fields are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("New password must be different from your current password.");
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await fetch("/api/users/profile/password", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(passwordForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPasswordError(json.error || "Failed to change password.");
        return;
      }
      toast.success(json.message || "Password changed successfully!");
      closePasswordForm();
    } catch (err) {
      console.error("Change password error:", err);
      setPasswordError("An error occurred while changing your password.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLdjcSaved = (updatedLdjc) => {
    setLdjcRecords((prev) => {
      const idx = prev.findIndex((s) => s.id === updatedLdjc.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedLdjc;
        return copy;
      }
      return [updatedLdjc, ...prev];
    });
  };

  const handleDeleteLdjc = (ldjcId) => {
    setDeleteItemId(ldjcId);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteItemId) return;
    try {
      const fellowId = profile.fellow.id;
      const res = await fetch(`/api/fellows/${fellowId}/ldjc/${deleteItemId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        setLdjcRecords((prev) => prev.filter((s) => s.id !== deleteItemId));
        toast.success("LDJC deleted successfully!");
      } else {
        toast.error(json.error || "Failed to delete LDJC");
      }
    } catch (err) {
      console.error(err);
      toast.error("An error occurred while deleting the LDJC.");
    }
    setDeleteModalOpen(false);
    setDeleteItemId(null);
  };

  if (isInitializing || loading) {
    return (
      <div className="p-8 flex justify-center items-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-8 text-center text-on-surface-variant font-medium">
        Please log in to view your profile settings.
      </div>
    );
  }

  const avatarUrl = profile.fellow?.avatar || profile.avatar || "";
  const initials = profile.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);

  const assignedSchool = isFellow && profile.fellow.schools && profile.fellow.schools.length > 0 ? profile.fellow.schools[0].school : null;
  const afterSchoolCentres = isFellow && profile.fellow.afterSchoolCentres ? profile.fellow.afterSchoolCentres.map(fc => fc.centre) : [];
  const fellowSchools = isFellow && profile.fellow.schools ? profile.fellow.schools.map((item) => item.school) : [];
  const fellowPrograms = isFellow && profile.fellow.livelihoodPrograms
    ? profile.fellow.livelihoodPrograms.map((item) => item.program)
    : [];

  const managedSchools = (profile.managedSchools || []).map((m) => m.school);
  const managedCentres = (profile.managedCentres || []).map((m) => m.centre);
  const managedPrograms = (profile.managedLivelihoodPrograms || []).map((m) => m.program);
  const canEditAssignments = isFellow
    ? currentUser?.roleName === "ADMIN" ||
      (isProgramStaffRole(currentUser?.roleName) && can("education-fellows", "WRITE"))
    : currentUser?.roleName === "ADMIN" && isProgramStaffRole(profile?.role?.name);
  const personalDob = profile.fellow?.dob || profile.dob;
  const personalGender = profile.fellow?.gender || profile.gender;
  const personalAddress = profile.fellow?.address || profile.address;
  const memberSince = formatDate(profile.createdAt);
  const personalProfile = {
    ...profile,
    mobile: profile.mobile || profile.fellow?.phone,
    dob: personalDob,
    gender: personalGender,
    address: personalAddress,
    avatar: avatarUrl,
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 pb-24 overflow-x-hidden max-w-7xl mx-auto w-full">
      {/* Profile Title */}
      <div className="mb-6">
        <h2 className="page-title text-on-surface mb-3">
          My Profile settings
        </h2>
        <p className="text-sm font-medium text-on-surface-variant max-w-2xl leading-relaxed">
          Manage your account profile, personal placement settings, and track classroom indicators.
        </p>
        {getMissingProfileFields(profile).length > 0 && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-amber-900">Your personal details are incomplete</p>
              <p className="text-xs text-amber-800 mt-0.5">
                Please fill in the mandatory personal details to finish setting up your profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPersonalDetailsForm(true)}
              className="shrink-0 rounded-full bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors"
            >
              Complete now
            </button>
          </div>
        )}
      </div>

      {/* Hero Card */}
      <div className="bg-surface-container-lowest rounded-xl p-5 sm:p-8 shadow-ambient border border-surface-container-low mb-8 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-80 h-80 bg-primary/5 rounded-bl-full blur-3xl -mr-10 -mt-10 duration-700"></div>
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
            <div className="flex flex-col md:flex-row gap-6 items-center">
              <div className="w-24 h-24 md:w-32 md:h-32 rounded-full overflow-hidden shrink-0 border-4 border-surface shadow-md bg-surface-container-high flex items-center justify-center">
                <Avatar
                  src={avatarUrl}
                  name={profile.name}
                  fallback={initials}
                  className="w-full h-full object-cover cursor-pointer"
                  fallbackClassName="text-3xl font-bold font-headline text-on-surface-variant"
                  onClick={() => setLightboxPhoto(avatarUrl)}
                />
              </div>
              <div className="text-center md:text-left pt-2 min-w-0">
                <div className="flex flex-wrap justify-center md:justify-start items-center gap-3 mb-2">
                  <h2 className="page-title text-on-surface capitalize break-words">
                    {profile.name}
                  </h2>
                  <span className="bg-primary-fixed text-on-primary-fixed text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
                    {formatRoleLabel(profile.role)}
                  </span>
                </div>
                <p className="text-on-surface-variant font-medium mb-3 flex flex-wrap justify-center md:justify-start items-center gap-2 break-words">
                  <span className="material-symbols-outlined text-sm text-primary">mail</span>
                  <span className="break-all">{profile.email}</span>
                  {profile.mobile && (
                    <>
                      <span className="w-1.5 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full"></span>
                      <span className="material-symbols-outlined text-sm text-primary">phone</span>
                      {profile.mobile}
                    </>
                  )}
                </p>
                {isFellow && (
                  <div className="text-xs font-medium text-slate-500 font-sans flex flex-wrap justify-center md:justify-start gap-4">
                    <div>
                      <span className="font-bold text-on-surface">District:</span>{" "}
                      {profile.district || profile.fellow.address || "—"}
                    </div>
                    <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                    <div>
                      <span className="font-bold text-on-surface">School Placement:</span> {assignedSchool ? assignedSchool.name : "Unassigned"}
                    </div>
                    <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-on-surface">After School Centres:</span>
                      {afterSchoolCentres.length > 0 ? (
                        afterSchoolCentres.map((c, i) => (
                          <span key={c.id}>
                            {i > 0 && <span className="mr-1">,</span>}
                            <Link href={`/education/after-school-centres/${c.id}`} className="text-primary hover:underline">
                              {c.name}
                            </Link>
                          </span>
                        ))
                      ) : (
                        <span>None</span>
                      )}
                    </div>
                  </div>
                )}
                {!isFellow && (
                  <div className="text-xs font-medium text-slate-500 font-sans flex flex-wrap justify-center md:justify-start gap-x-4 gap-y-2">
                    {profile.department && (
                      <>
                        <div>
                          <span className="font-bold text-on-surface">Department:</span> {profile.department}
                        </div>
                        <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                      </>
                    )}
                    <div>
                      <span className="font-bold text-on-surface">Date of Birth:</span>{" "}
                      {formatDate(personalDob)}
                    </div>
                    <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                    <div>
                      <span className="font-bold text-on-surface">Gender:</span> {personalGender || "—"}
                    </div>
                    <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                    <div>
                      <span className="font-bold text-on-surface">Address:</span> {personalAddress || "—"}
                    </div>
                    <span className="w-1 h-1 bg-surface-container-highest rounded-full self-center"></span>
                    <div>
                      <span className="font-bold text-on-surface">Member Since:</span> {memberSince}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row flex-wrap gap-3 shrink-0 self-center md:self-start mt-4 md:mt-0">
              <button
                onClick={() => setShowPersonalDetailsForm(true)}
                className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/20"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
                Edit Profile
              </button>
              <button
                onClick={() => setShowPasswordForm(true)}
                className="bg-surface-container text-on-surface px-4 py-2 rounded-full text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center justify-center gap-2 cursor-pointer border border-outline-variant/20"
              >
                <span className="material-symbols-outlined text-[18px]">lock_reset</span>
                Change Password
              </button>
              {profile.role?.name === "FELLOW" && (
                <button
                  onClick={() => setShowPDFModal(true)}
                  className="bg-surface-container text-on-surface px-4 py-2 rounded-full text-sm font-medium hover:bg-surface-container-high transition-colors flex items-center justify-center gap-2 cursor-pointer border border-outline-variant/20"
                >
                  <span className="material-symbols-outlined text-[18px]">book</span>
                  Learning Framework
                </button>
              )}
            </div>
          </div>


            </div>

      {/* Tabbed profile for non-fellow roles */}
      {!isFellow && (
        <>
          <div className="md:hidden mb-6 font-sans">
            <label htmlFor="staff-profile-tab" className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
              Profile section
            </label>
            <select
              id="staff-profile-tab"
              value={activeTab}
              onChange={(e) => {
                const nextTab = staffTabs.find((tab) => tab.label === e.target.value);
                router.replace(`/profile?tab=${nextTab?.slug || "personal-details"}`, { scroll: false });
              }}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm font-semibold text-on-surface outline-none focus:border-primary"
            >
              {staffTabs.map((tab) => (
                <option key={tab.slug} value={tab.label}>{tab.label}</option>
              ))}
            </select>
          </div>

          <div ref={tabsContainerRef} className="hidden md:flex border-b border-surface-container-highest mb-8 overflow-x-auto no-scrollbar font-sans">
            {staffTabs.map((tab) => {
              const isActive = activeTab === tab.label;
              return (
                <button
                  key={tab.slug}
                  ref={isActive ? setActiveTabRef : null}
                  onClick={() => router.replace(`/profile?tab=${tab.slug}`, { scroll: false })}
                  className={`px-3 sm:px-6 py-2.5 sm:py-3 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? "font-semibold text-primary border-b-2 border-primary"
                      : "font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest/50 border-b-2 border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="min-w-0">
            {activeTab === "Personal Details" && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowPersonalDetailsForm(true)}
                    className="w-full sm:w-auto justify-center bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Edit Personal Details
                  </button>
                </div>
                <BasicDetailsView person={profile} />
              </div>
            )}
            {activeTab === "Monthly Planner" && (
              <MonthlyPlanner userId={profile.id} />
            )}
            {activeTab === "Assignments" && profile.role?.name !== "ADMIN" && (
              <AssignmentsSection
                title="Assignments"
                userId={profile.id}
                schools={managedSchools}
                centres={managedCentres}
                programs={managedPrograms}
                canEdit={canEditAssignments}
              />
            )}
            {activeTab === "Team CheckIn" && (
              <TeamCheckInSection
                userId={profile.id}
                memberName={profile.name}
                memberRole={profile.role}
                memberManagerId={profile.managerId}
              />
            )}
          </div>
        </>
      )}

      {/* Render tab views for fellow role only */}
      {isFellow && (
        <>
          {/* Placement Summary */}
          <div className="bg-surface-container-lowest rounded-xl p-5 shadow-ambient border border-outline-variant/10 mb-8">
            <h3 className="font-headline font-bold text-base text-on-surface mb-4">Placement Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 font-sans text-sm">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-on-surface-variant uppercase tracking-wide">Active Placement</span>
                <span className="font-semibold text-on-surface">{assignedSchool ? assignedSchool.name : "Unassigned"}</span>
              </div>
              {afterSchoolCentres.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-on-surface-variant uppercase tracking-wide">After School Centres</span>
                  <span className="font-semibold text-on-surface">{afterSchoolCentres.length}</span>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <span className="text-xs text-on-surface-variant uppercase tracking-wide">Class Grades</span>
                <span className="font-semibold text-on-surface">Grade 3, Grade 4</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-on-surface-variant uppercase tracking-wide">Assigned Students</span>
                <span className="font-semibold text-on-surface">{profile.fellow.students ? profile.fellow.students.length : 0} Students</span>
              </div>
            </div>
          </div>

          {/* Mobile tab selector */}
          <div className="md:hidden mb-6 font-sans">
            <label htmlFor="profile-tab" className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
              Profile section
            </label>
            <select
              id="profile-tab"
              value={activeTab}
              onChange={(e) => router.replace(`/profile?tab=${FELLOW_TABS.find((t) => t.label === e.target.value)?.slug || ""}`, { scroll: false })}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm font-semibold text-on-surface outline-none focus:border-primary"
            >
              {FELLOW_TABS.map((tab) => (
                <option key={tab.slug} value={tab.label}>{tab.label}</option>
              ))}
            </select>
          </div>

          {/* Tabs */}
          <div ref={tabsContainerRef} className="hidden md:flex border-b border-surface-container-highest mb-8 overflow-x-auto no-scrollbar font-sans">
            {FELLOW_TABS.map((tab) => {
              const isActive = activeTab === tab.label;
              return (
                <button
                  key={tab.slug}
                  ref={isActive ? setActiveTabRef : null}
                  onClick={() => router.replace(`/profile?tab=${tab.slug}`, { scroll: false })}
                  className={`px-3 sm:px-6 py-2.5 sm:py-3 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? "font-semibold text-primary border-b-2 border-primary"
                      : "font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest/50 border-b-2 border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="min-w-0">
              {activeTab === "Personal Details" && (
                <div className="space-y-4">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowPersonalDetailsForm(true)}
                      className="w-full sm:w-auto justify-center bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      Edit Personal Details
                    </button>
                  </div>
                  <BasicDetailsView
                    person={{
                      ...profile,
                      mobile: profile.mobile || profile.fellow?.phone,
                      dob: personalDob,
                      gender: personalGender,
                      address: personalAddress,
                    }}
                  />
                </div>
              )}
              {activeTab === "Monthly Planner" && (
                <MonthlyPlanner fellowId={profile.fellow.id} />
              )}
              {activeTab === "Assignments" && (
                <AssignmentsSection
                  title="Assignments"
                  isFellow
                  fellowId={profile.fellow.id}
                  userId={profile.id}
                  schools={fellowSchools}
                  centres={afterSchoolCentres}
                  programs={fellowPrograms}
                  canEdit={canEditAssignments}
                  canEditLivelihoodPrograms={currentUser?.roleName === "ADMIN"}
                />
              )}
              {activeTab === "LDJC" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
                    <h3 className="font-headline font-bold text-xl text-on-surface">LDJC (Leadership Development Journey Conversation)</h3>
                    <button
                      onClick={() => {
                        setEditingLdjc(null);
                        setShowLdjcForm(true);
                      }}
                      className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      Create New LDJC
                    </button>
                  </div>

                  {ldjcRecords.length === 0 ? (
                    <div className="bg-surface-container-lowest rounded-xl p-8 text-center border border-outline-variant/10 text-on-surface-variant">
                      No LDJC entries yet. Click &quot;Create New LDJC&quot; to start.
                    </div>
                  ) : (
                    ldjcRecords.map((sheet) => (
                      <div key={sheet.id} className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10 relative group hover:border-primary/30 transition-colors">
                        <div className="flex flex-wrap justify-between items-start gap-3">
                          <button
                            onClick={() => {
                              setEditingLdjc(sheet);
                              setShowLdjcForm(true);
                            }}
                            className="text-left flex-1 cursor-pointer"
                          >
                            <h3 className="font-headline font-bold text-lg text-on-surface flex items-center gap-2">
                              LDJC
                              <span className="text-xs font-normal text-on-surface-variant">
                                {formatDate(sheet.date)}
                              </span>
                            </h3>
                            {sheet.portfolioLink && (
                              <p className="text-sm text-primary mt-1 truncate max-w-md">
                                Portfolio linked
                              </p>
                            )}
                          </button>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => {
                                setEditingLdjc(sheet);
                                setShowLdjcForm(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
                              title={
                                sheet.status === "LOCKED"
                                  ? "View LDJC"
                                  : "Edit LDJC"
                              }
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                {sheet.status === "LOCKED"
                                  ? "visibility"
                                  : "edit"}
                              </span>
                              {sheet.status === "LOCKED" ? "View" : "Edit"}
                            </button>
                            <span
                              className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                sheet.status === "DRAFT"
                                  ? "bg-surface-container text-on-surface-variant"
                                  : sheet.status === "SUBMITTED"
                                    ? "bg-secondary-container text-on-secondary-container"
                                    : sheet.status === "REVIEWED"
                                      ? "bg-amber-100 text-amber-800"
                                      : sheet.status === "PARTIALLY_LOCKED"
                                        ? "bg-amber-100 text-amber-900"
                                        : "bg-primary-fixed text-on-primary-fixed"
                              }`}
                            >
                              {sheet.status === "PARTIALLY_LOCKED"
                                ? "Partially Locked"
                                : sheet.status}
                            </span>
                            {canDeleteRecords && (
                              <button
                                onClick={() => handleDeleteLdjc(sheet.id)}
                                className="text-on-surface-variant hover:text-red-600 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                title="Delete LDJC"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              sheet.status === "LOCKED" || sheet.midYearLockedAt
                                ? "bg-primary-fixed text-on-primary-fixed"
                                : "bg-surface-container text-on-surface-variant"
                            }`}
                          >
                            Mid-Year:{" "}
                            {sheet.status === "LOCKED" || sheet.midYearLockedAt
                              ? "Locked"
                              : "Open"}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              sheet.status === "LOCKED" || sheet.endYearLockedAt
                                ? "bg-primary-fixed text-on-primary-fixed"
                                : "bg-surface-container text-on-surface-variant"
                            }`}
                          >
                            End-of-Year:{" "}
                            {sheet.status === "LOCKED" || sheet.endYearLockedAt
                              ? "Locked"
                              : "Open"}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "Observational Debrief Conversation" && (
                <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10 space-y-6">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="font-headline font-bold text-xl text-on-surface">Observational Debrief Conversation Records</h3>
                  </div>
                  <div className="space-y-6">
                    {debriefRecords.length === 0 ? (
                      <div className="bg-surface-container-lowest rounded-xl p-8 text-center border border-outline-variant/10 text-on-surface-variant">
                        No observational debrief conversation records available yet.
                      </div>
                    ) : (
                      debriefRecords.map((record) => (
                        <div key={record.id} className="p-5 border border-surface-container rounded-lg relative group font-sans">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <h4 className="font-bold text-on-surface text-lg">{record.heading}</h4>
                              <p className="text-xs text-on-surface-variant mt-1">
                                {formatDate(record.date)}
                              </p>
                            </div>
                          </div>

                          {record.feedback && (
                            <div className="mb-4 p-4 bg-blue-50/50 rounded-lg border border-blue-100">
                              <p className="text-xs uppercase tracking-widest text-blue-700 font-bold mb-2">What went well?</p>
                              <p className="text-sm text-slate-700 leading-relaxed">{record.feedback}</p>
                            </div>
                          )}

                          {record.observationNotes && (
                            <div className="mb-4 p-4 bg-amber-50/50 rounded-lg border border-amber-100">
                              <p className="text-xs uppercase tracking-widest text-amber-700 font-bold mb-2">Area of Development</p>
                              <p className="text-sm text-slate-700 leading-relaxed">{record.observationNotes}</p>
                            </div>
                          )}

                          {record.fileUrl && (
                            <div className="mb-4">
                              {/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(record.fileUrl) ? (
                                <FilePreviewImage
                                  src={record.fileUrl}
                                  alt={record.heading}
                                  name={record.heading}
                                  className="max-w-full max-h-64 rounded-lg border border-gray-200 object-contain cursor-pointer"
                                />
                              ) : (
                                <FilePreviewLink
                                  href={record.fileUrl}
                                  name={record.fileUrl.split("/").pop()}
                                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm text-blue-600 font-semibold transition-colors max-w-full"
                                >
                                  <span className="material-symbols-outlined text-[16px] shrink-0">attach_file</span>
                                  <span className="truncate">{record.fileUrl.split("/").pop()}</span>
                                </FilePreviewLink>
                              )}
                            </div>
                          )}

                          <div className="text-xs text-slate-400 mt-3 flex items-center gap-2">
                            <span className="material-symbols-outlined text-[14px]">person</span>
                            Added by: <span className="font-semibold text-on-surface">{record.author?.name || "Unknown"}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === "Engagement Survey" && (
                <div className="space-y-6">
                  {showEngagementForm ? (
                    <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10">
                      <EngagementSurveyForm
                        onSubmit={handleSubmitEngagementSurvey}
                        onCancel={() => setShowEngagementForm(false)}
                        template={engagementSurveyTemplate}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap justify-between items-center gap-3">
                        <h3 className="font-headline font-bold text-xl text-on-surface">Engagement Survey</h3>
                        <button
                          onClick={() => setShowEngagementForm(true)}
                          className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                          Fill Engagement Survey
                        </button>
                      </div>

                      {engagementSurveys.length === 0 ? (
                        <div className="bg-surface-container-lowest rounded-xl p-8 text-center border border-outline-variant/10 text-on-surface-variant">
                          No engagement surveys submitted yet. Click &ldquo;Fill Engagement Survey&rdquo; to complete your first survey.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {engagementSurveys.map((survey) => (
                            <div key={survey.id} className="bg-surface-container-lowest rounded-xl p-5 shadow-ambient border border-outline-variant/10 flex justify-between items-center gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-on-surface text-sm">Engagement Survey</p>
                                <p className="text-xs text-on-surface-variant mt-1">
                                  {formatDate(survey.surveyDate)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => exportEngagementSurveyPdf(survey, profile.fellow?.name, engagementSurveyTemplate)}
                                  className="p-2 hover:bg-surface-container rounded-full transition-colors cursor-pointer text-on-surface-variant hover:text-primary"
                                  title="Export as PDF"
                                >
                                  <span className="material-symbols-outlined text-[22px]">download</span>
                                </button>
                                <button
                                  onClick={() => setViewingSurvey(survey)}
                                  className="p-2 hover:bg-surface-container rounded-full transition-colors cursor-pointer text-on-surface-variant hover:text-primary"
                                  title="View Responses"
                                >
                                  <span className="material-symbols-outlined text-[22px]">visibility</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTab === "Post Fellowship Survey" && (
                <div className="space-y-6">
                  {showPostFellowshipForm ? (
                    <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10">
                      <PostFellowshipSurveyForm
                        onSubmit={handleSubmitPostFellowship}
                        onCancel={() => setShowPostFellowshipForm(false)}
                        template={postFellowshipSurveyTemplate}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap justify-between items-center gap-3">
                        <h3 className="font-headline font-bold text-xl text-on-surface">Post Fellowship Survey</h3>
                        <button
                          onClick={() => setShowPostFellowshipForm(true)}
                          className="bg-primary hover:bg-primary-container text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                          Fill Post Fellowship Survey
                        </button>
                      </div>

                      {postFellowshipSurveys.length === 0 ? (
                        <div className="bg-surface-container-lowest rounded-xl p-8 text-center border border-outline-variant/10 text-on-surface-variant">
                          No Post Fellowship surveys submitted yet. Click &ldquo;Fill Post Fellowship Survey&rdquo; to complete your first survey.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {postFellowshipSurveys.map((survey) => (
                            <div key={survey.id} className="bg-surface-container-lowest rounded-xl p-5 shadow-ambient border border-outline-variant/10 flex justify-between items-center gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-on-surface text-sm">Post Fellowship Survey</p>
                                <p className="text-xs text-on-surface-variant mt-1">
                                  {formatDate(survey.surveyDate)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => exportPostFellowshipSurveyPdf(survey, profile.fellow?.name, postFellowshipSurveyTemplate)}
                                  className="p-2 hover:bg-surface-container rounded-full transition-colors cursor-pointer text-on-surface-variant hover:text-primary"
                                  title="Export as PDF"
                                >
                                  <span className="material-symbols-outlined text-[22px]">download</span>
                                </button>
                                <button
                                  onClick={() => setViewingPostFellowship(survey)}
                                  className="p-2 hover:bg-surface-container rounded-full transition-colors cursor-pointer text-on-surface-variant hover:text-primary"
                                  title="View Responses"
                                >
                                  <span className="material-symbols-outlined text-[22px]">visibility</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTab === "Individual Feedback Tracking" && (
                <IndividualFeedbackView
                  fellowId={profile.fellow.id}
                  token={token}
                  canManage={false}
                />
              )}

          </div>

          {/* LDJC Form Modal */}
          {showLdjcForm && (
            <LDJCForm
              fellowId={profile.fellow.id}
              ldjcData={editingLdjc}
              isManager={false}
              locked={editingLdjc?.status === "LOCKED"}
              canFinalize={false}
              canContribute
              token={token}
              onClose={() => {
                setShowLdjcForm(false);
                setEditingLdjc(null);
              }}
              onSave={(updatedLdjc) => {
                handleLdjcSaved(updatedLdjc);
                setShowLdjcForm(false);
                setEditingLdjc(null);
              }}
            />
          )}
        </>
      )}

      {showPersonalDetailsForm && (
        <div className="fixed inset-0 bg-black/50 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-surface-container-lowest rounded-t-2xl sm:rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-surface-container-lowest flex items-start justify-between gap-4 p-4 sm:p-6 border-b border-surface-container">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-on-surface">Edit Personal Details</h3>
                <p className="text-xs text-on-surface-variant mt-1 truncate">{profile.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPersonalDetailsForm(false)}
                className="p-2 rounded-full hover:bg-surface-container transition-colors cursor-pointer shrink-0"
                aria-label="Close personal details editor"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <PersonalDetailsForm
                person={personalProfile}
                avatarUploadUrl={`/api/users/${profile.id}/avatar`}
                onSubmit={handleSavePersonalDetails}
                onCancel={() => setShowPersonalDetailsForm(false)}
                showEmployment
                canEditDepartment={false}
                canEditReporting={false}
                canEditExit={false}
                readOnlyManagerName={profile.manager?.name || "No manager / top level"}
                onAvatarUpdated={(url) => {
                  setProfile((prev) => (prev ? {
                    ...prev,
                    avatar: url,
                    fellow: prev.fellow ? { ...prev.fellow, avatar: url } : prev.fellow,
                  } : prev));
                }}
              />
            </div>
          </div>
        </div>
      )}

      {showPasswordForm && (
        <div className="fixed inset-0 bg-black/50 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-surface-container-lowest rounded-t-2xl sm:rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-surface-container-lowest flex items-start justify-between gap-4 p-4 sm:p-6 border-b border-surface-container">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-on-surface">Change Password</h3>
                <p className="text-xs text-on-surface-variant mt-1 truncate">{profile.email}</p>
              </div>
              <button
                type="button"
                onClick={closePasswordForm}
                className="p-2 rounded-full hover:bg-surface-container transition-colors cursor-pointer shrink-0"
                aria-label="Close change password dialog"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="current-password" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Current Password<span className="text-error ml-0.5">*</span>
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    className="w-full px-4 py-2 pr-11 border border-outline-variant rounded-lg bg-transparent text-on-surface text-sm focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                    aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {showCurrentPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="new-password" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  New Password<span className="text-error ml-0.5">*</span>
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showNewPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm((f) => ({ ...f, newPassword: e.target.value }))}
                    className="w-full px-4 py-2 pr-11 border border-outline-variant rounded-lg bg-transparent text-on-surface text-sm focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {showNewPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
                <span className="text-[11px] text-on-surface-variant">At least 8 characters.</span>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="confirm-password" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                  Confirm Password<span className="text-error ml-0.5">*</span>
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    className="w-full px-4 py-2 pr-11 border border-outline-variant rounded-lg bg-transparent text-on-surface text-sm focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {showConfirmPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>
              {passwordError && (
                <p className="text-[11px] font-medium text-error rounded-lg border border-error/20 bg-error/5 px-3 py-2">
                  {passwordError}
                </p>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closePasswordForm}
                  disabled={passwordSaving}
                  className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  {passwordSaving ? "Saving..." : "Change Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeleteItemId(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete LDJC"
        message="Are you sure you want to delete this LDJC entry? This action is permanent and cannot be undone."
      />

      {showPDFModal && (
        <PDFViewerModal
          isOpen
          onClose={() => setShowPDFModal(false)}
          file="/docs/Learning-Leadership-Progression-Framework.pdf"
          title="Learning & Leadership Progression Framework"
        />
      )}

      {viewingSurvey && (
        <EngagementSurveyViewer
          survey={viewingSurvey}
          onClose={() => setViewingSurvey(null)}
          template={engagementSurveyTemplate}
        />
      )}

      {viewingPostFellowship && (
        <PostFellowshipSurveyViewer
          survey={viewingPostFellowship}
          onClose={() => setViewingPostFellowship(null)}
          template={postFellowshipSurveyTemplate}
        />
      )}

      <PhotoLightbox src={lightboxPhoto} alt="Profile photo" onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
