"use client";

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useAuth } from "@/lib/useAuth";
import HubKpiStrip from "@/components/dashboard/HubKpiStrip";

export default function EducationHub() {
  const { user } = useAuth();

  return (
    <div className={pageContainerClass({ className: "flex-1" })}>
      {/* Back link */}
      <Link
        href="/"
        className="mb-3 flex w-fit items-center gap-2 text-slate-500 transition-colors hover:text-teal-600 group"
      >
        <span className="material-symbols-outlined text-sm tracking-normal transition-transform group-hover:-translate-x-1">
          arrow_back
        </span>
        <span className="font-sans text-[11px] font-bold uppercase tracking-widest">
          Back to Dashboard
        </span>
      </Link>

      {/* Hero Header */}
      <div className="mb-5 max-w-4xl sm:mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-fixed/20 px-3 py-1 font-sans text-xs font-semibold uppercase tracking-wider text-on-primary-fixed">
          <span className="material-symbols-outlined text-[16px]">hub</span>
          Central Hub
        </div>
        <h1 className="page-title mb-2 text-on-surface">
          Education Management
        </h1>
        <p className="page-description max-w-2xl text-sm sm:text-base">
          Oversee, evaluate, and scale our educational initiatives. This central module provides a unified view of our impact across fellows, students, institutional partnerships, and community programs.
        </p>
      </div>

      {/* Education KPIs (configurable from Dashboard Config) */}
      <HubKpiStrip group="education" />

      {/* Bento Grid Layout for Sub-modules */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {/* Fellows Module / My Profile Card */}
        {user?.roleName === "FELLOW" ? (
          <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
            href="/profile"
          >
            <div className="absolute right-0 top-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
            <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-primary/10 transition-colors">
              <span className="material-symbols-outlined text-3xl text-primary">account_circle</span>
            </div>
            <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-primary transition-colors">
              My Profile
            </h3>
            <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
              View your school assignment, classroom performance evaluations, and manage your teaching goals.
            </p>
            <div className="flex items-center gap-2 text-primary font-medium text-sm mt-auto z-10 font-sans">
              <span>View Profile</span>
              <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                arrow_forward
              </span>
            </div>
          </Link>
        ) : (
          <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
            href="/education/fellows"
          >
            <div className="absolute right-0 top-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
            <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-primary/10 transition-colors">
              <span className="material-symbols-outlined text-3xl text-primary">groups</span>
            </div>
            <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-primary transition-colors">
              Fellows Module
            </h3>
            <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
              Track professional development and monitor the placement and performance of our educational fellows across all operating regions.
            </p>
            <div className="flex items-center gap-2 text-primary font-medium text-sm mt-auto z-10 font-sans">
              <span>Access Module</span>
              <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                arrow_forward
              </span>
            </div>
          </Link>
        )}

        {/* Students Module Card */}
        <Link
          className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
          href="/education/students"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-secondary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-secondary/10 transition-colors">
            <span className="material-symbols-outlined text-3xl text-secondary">face_3</span>
          </div>
          <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-secondary transition-colors">
            Students Module
          </h3>
          <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
            Analyze student learning outcomes, track attendance metrics, and evaluate the long-term impact of our interventions on individual student trajectories.
          </p>
          <div className="flex items-center gap-2 text-secondary font-medium text-sm mt-auto z-10 font-sans">
            <span>Access Module</span>
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>

        {/* Schools Module Card */}
        <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
          href="/education/schools"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-primary/10 transition-colors">
            <span className="material-symbols-outlined text-3xl text-primary">domain</span>
          </div>
          <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-primary transition-colors">
            Schools Module
          </h3>
          <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
            Maintain institutional profiles, assess infrastructure improvements, and manage relationships with partner schools and local educational authorities.
          </p>
          <div className="flex items-center gap-2 text-primary font-medium text-sm mt-auto z-10 font-sans">
            <span>Access Module</span>
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>

        {/* After School Students Module Card */}
        <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
          href="/education/after-school-students"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-secondary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-secondary/10 transition-colors">
            <span className="material-symbols-outlined text-3xl text-secondary">groups_2</span>
          </div>
          <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-secondary transition-colors">
            After School Students
          </h3>
          <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
            Manage after school learners enrolled at our community learning centres — track attendance, learning outcomes, and centre linkages.
          </p>
          <div className="flex items-center gap-2 text-secondary font-medium text-sm mt-auto z-10 font-sans">
            <span>Access Module</span>
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>

        {/* After School Centres Module Card */}
        <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
          href="/education/after-school-centres"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-tertiary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-tertiary/10 transition-colors">
            <span className="material-symbols-outlined text-3xl text-tertiary">meeting_room</span>
          </div>
          <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-tertiary transition-colors">
            After School Centres
          </h3>
          <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
            Maintain community learning centre profiles, assign fellows, and monitor attendance across each after school centre.
          </p>
          <div className="flex items-center gap-2 text-tertiary font-medium text-sm mt-auto z-10 font-sans">
            <span>Access Module</span>
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>

        {/* PTA & Programs Card */}
        <Link
            className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-5 shadow-glow transition-all duration-300 hover:shadow-lg sm:p-6"
          href="/education/pta"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-tertiary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-110"></div>
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-4 z-10 group-hover:bg-tertiary/10 transition-colors">
            <span className="material-symbols-outlined text-3xl text-tertiary">diversity_3</span>
          </div>
          <h3 className="text-lg font-semibold text-on-surface mb-2 z-10 group-hover:text-tertiary transition-colors">
            PTA &amp; Programs
          </h3>
          <p className="text-on-surface-variant text-sm leading-relaxed mb-4 flex-1 z-10">
            Coordinate parent-teacher association initiatives, track community engagement metrics, and oversee extracurricular educational programs.
          </p>
          <div className="flex items-center gap-2 text-tertiary font-medium text-sm mt-auto z-10 font-sans">
            <span>Access Module</span>
            <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
