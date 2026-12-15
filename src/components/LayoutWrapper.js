"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { getPageForPath, isParticipantProfilePath } from "@/lib/routePermissions";
import Sidebar from "./Sidebar";
import Header from "./Header";
import ListReturnManager from "./ListReturnManager";
import { Loader2 } from "lucide-react";

export default function LayoutWrapper({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { token, isInitializing, can, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarCollapsedState, setSidebarCollapsedState] = useState({
    pathname,
    collapsed: true,
  });
  // Sidebar starts collapsed and collapses again whenever the route changes.
  const sidebarCollapsed =
    sidebarCollapsedState.pathname === pathname ? sidebarCollapsedState.collapsed : true;
  const setSidebarCollapsed = (updater) => {
    setSidebarCollapsedState((prev) => {
      const current = prev.pathname === pathname ? prev.collapsed : true;
      const next = typeof updater === "function" ? updater(current) : updater;
      return { pathname, collapsed: next };
    });
  };

  const isAuthPage =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password";
  const requiredPage = getPageForPath(pathname);
  // A fellow linking a student to a participant must be able to open that
  // participant profile even without Livelihood page access. The API enforces
  // that the participant is actually linked to one of their students.
  const canViewLinkedParticipant =
    isParticipantProfilePath(pathname) && can("education");
  const isAllowed = !requiredPage || can(requiredPage) || canViewLinkedParticipant;

  useEffect(() => {
    if (isInitializing) return;

    if (!token && !isAuthPage) {
      router.push("/login");
    } else if (token && isAuthPage) {
      router.push("/");
    } else if (token && !isAuthPage && !isAllowed) {
      router.push("/");
    }
  }, [token, isInitializing, isAuthPage, pathname, isAllowed]);

  // After approval, prompt the user once per browser session to complete their
  // mandatory personal details.
  useEffect(() => {
    if (isInitializing || !token || isAuthPage) return;
    if (!user?.profileIncomplete || pathname === "/profile") return;
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem("profile-completion-prompted") === "1") return;

    sessionStorage.setItem("profile-completion-prompted", "1");
    router.push("/profile?tab=personal-details&edit=1&complete=1");
  }, [isInitializing, token, isAuthPage, user, pathname, router]);

  // Any full-screen overlay (modal, drawer, lightbox, full-page form) uses
  // `fixed inset-0`. While one exists, lock scrolling on the page behind it.
  // Remember the scroll position when an overlay opens and restore it when the
  // overlay closes without a route change, so closing a detail modal does not
  // leave mobile users back at the top of the list.
  useEffect(() => {
    let frame = null;
    let hadOverlay = false;
    let savedScrollY = null;
    let savedPath = null;

    const syncScrollLock = () => {
      frame = null;
      const hasOverlay = Array.from(document.querySelectorAll(".fixed.inset-0")).some((element) => {
        const style = window.getComputedStyle(element);
        return style.display !== "none" && style.visibility !== "hidden";
      });

      if (hasOverlay && !hadOverlay) {
        savedScrollY = window.scrollY;
        savedPath = window.location.pathname;
      }

      if (hasOverlay) {
        document.body.classList.add("modal-open");
        document.documentElement.classList.add("modal-open");
        hadOverlay = true;
        return;
      }

      const shouldRestore = hadOverlay && savedScrollY != null && savedPath === window.location.pathname;
      const restoreTo = savedScrollY;
      hadOverlay = false;
      savedScrollY = null;
      savedPath = null;

      document.body.classList.remove("modal-open");
      document.documentElement.classList.remove("modal-open");

      if (shouldRestore) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: restoreTo, left: 0, behavior: "auto" });
        });
      }
    };

    const scheduleSync = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(syncScrollLock);
    };

    const observer = new MutationObserver(scheduleSync);
    observer.observe(document.body, { childList: true, subtree: true });
    syncScrollLock();

    return () => {
      observer.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
      document.body.classList.remove("modal-open");
      document.documentElement.classList.remove("modal-open");
    };
  }, []);

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-surface">
        <Loader2 className="w-8 h-8 animate-spin text-[#1a7a5e]" />
      </div>
    );
  }

  // Redirecting state bypass
  if (!token && !isAuthPage) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-surface">
        <Loader2 className="w-8 h-8 animate-spin text-[#1a7a5e]" />
      </div>
    );
  }

  // Permission denied / redirecting
  if (token && !isAuthPage && !isAllowed) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-surface">
        <Loader2 className="w-8 h-8 animate-spin text-[#1a7a5e]" />
      </div>
    );
  }

  // Render auth views without layout wraps
  if (isAuthPage) {
    return <div className="w-full min-h-screen">{children}</div>;
  }

  return (
    <div className="flex w-full min-h-screen">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => {
          setSidebarOpen(false);
          setSidebarCollapsed(true);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
      />
      <div
        className={`flex-grow flex flex-col min-h-screen min-w-0 transition-[padding] duration-300 ${
          sidebarCollapsed ? "md:pl-20" : "md:pl-64"
        }`}
      >
        <Header onMenuToggle={() => setSidebarOpen(true)} />
        <main className="flex-grow flex flex-col bg-surface justify-between">
          <ListReturnManager />
          <div className="flex-grow">{children}</div>
          <footer className="pwa-footer-safe flex flex-col md:flex-row justify-between items-center py-8 md:py-12 px-4 sm:px-8 gap-4 md:gap-6 bg-slate-50 dark:bg-slate-950 w-full border-t border-slate-200 dark:border-slate-800 shrink-0 font-sans">
            <div className="text-center md:text-left max-w-full">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-xs tracking-normal">
                Aman Foundation
              </span>
              <span className="text-slate-500 text-xs ml-2 break-words">
                © {new Date().getFullYear()} Aman Foundation Impact Systems
              </span>
            </div>
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
              <a
                className="text-slate-400 hover:text-[#1a7a5e] transition-colors duration-300 text-xs tracking-normal"
                href="#"
              >
                Privacy Policy
              </a>
              <a
                className="text-slate-400 hover:text-[#1a7a5e] transition-colors duration-300 text-xs tracking-normal"
                href="#"
              >
                Terms of Service
              </a>
              <a
                className="text-slate-400 hover:text-[#1a7a5e] transition-colors duration-300 text-xs tracking-normal"
                href="#"
              >
                Impact Data Transparency
              </a>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}

