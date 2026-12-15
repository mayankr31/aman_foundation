"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, X } from "lucide-react";

const SIZES = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-4xl",
  xl: "max-w-6xl",
};

/**
 * Standard modal used by create/edit/view dialogs across the app.
 *
 * - The header stays visible above the scroll area.
 * - `footer` is rendered outside the scroll area, so Save/Close actions are
 *   always visible without scrolling to the bottom.
 * - A "Back to top" button appears automatically once the body is scrolled.
 */
export default function Modal({
  title,
  subtitle,
  icon = null,
  onClose,
  children,
  footer,
  size = "md",
  className = "",
  bodyClassName = "",
  hideClose = false,
  closeOnOverlay = true,
}) {
  const bodyRef = useRef(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleScroll = () => {
    setShowBackToTop((bodyRef.current?.scrollTop || 0) > 220);
  };

  const scrollToTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onMouseDown={(event) => {
        if (closeOnOverlay && event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className={`relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl sm:max-h-[90vh] sm:rounded-2xl ${
          SIZES[size] || SIZES.md
        } ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-outline-variant/20 bg-surface-container-lowest px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                {icon}
              </div>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <h2 className="truncate font-headline text-base font-bold text-on-surface sm:text-lg">
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <p className="mt-0.5 text-xs text-on-surface-variant">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {!hideClose ? (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-full p-2 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface cursor-pointer"
              aria-label="Close dialog"
            >
              <X size={18} />
            </button>
          ) : null}
        </div>

        <div
          ref={bodyRef}
          onScroll={handleScroll}
          className={`min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 ${bodyClassName}`}
        >
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-outline-variant/20 bg-surface-container-lowest px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            {footer}
          </div>
        ) : null}

        {showBackToTop ? (
          <button
            type="button"
            onClick={scrollToTop}
            className={`absolute right-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-outline-variant/40 bg-surface-container-lowest/95 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface shadow-lg backdrop-blur transition-colors hover:bg-surface-container cursor-pointer ${
              footer
                ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))] sm:bottom-24"
                : "bottom-4"
            }`}
          >
            <ArrowUp size={14} /> Back to top
          </button>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
