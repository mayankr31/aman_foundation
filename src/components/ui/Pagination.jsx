"use client";

import { useEffect, useId, useState } from "react";

export default function Pagination({
  currentPage,
  totalItems,
  itemsPerPage = 10,
  onPageChange,
  className = "",
  compact = false,
}) {
  const jumpId = `pagination-jump-${useId()}`;
  const [jumpTo, setJumpTo] = useState("");
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / itemsPerPage));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startEntry = safeTotal === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const endEntry = Math.min(safePage * itemsPerPage, safeTotal);
  const hasPagination = totalPages > 1;

  // If filters reduce the result set, move back to the last valid page so the
  // user is not left on an empty page once the pagination controls are hidden.
  useEffect(() => {
    const rawPage = Math.max(1, Number(currentPage) || 1);
    if (onPageChange && rawPage > totalPages) {
      onPageChange(totalPages);
    }
  }, [currentPage, totalPages, onPageChange]);

  const goToPage = () => {
    const page = Number(jumpTo);
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      onPageChange(Math.floor(page));
    }
    setJumpTo("");
  };

  const pages = [];
  if (totalPages <= 5) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else if (safePage <= 3) {
    pages.push(1, 2, 3, "...", totalPages);
  } else if (safePage >= totalPages - 2) {
    pages.push(1, "...", totalPages - 2, totalPages - 1, totalPages);
  } else {
    pages.push(1, "...", safePage, "...", totalPages);
  }

  return (
    <div
      className={`${compact ? "px-2.5 sm:px-6" : "px-4 sm:px-6"} py-4 flex border-t border-surface-container-low font-sans ${
        compact
          ? "flex-col items-stretch gap-2"
          : "flex-col sm:flex-row items-center justify-between gap-3"
      } ${className}`}
    >
      <span
        className={`text-xs text-on-surface-variant ${
          compact ? "text-center" : "text-center sm:text-left"
        }`}
      >
        Showing {startEntry} to {endEntry} of {safeTotal} entries
      </span>
      {hasPagination ? (
      <div
        className={`flex items-center justify-center ${
          compact ? "min-w-0 max-w-full flex-nowrap gap-1 overflow-x-auto no-scrollbar sm:gap-1.5 xl:gap-2" : "flex-wrap gap-2"
        }`}
      >
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
          className={`h-7 rounded border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            compact ? "px-1.5 sm:px-2" : "px-2.5"
          }`}
        >
          Prev
        </button>
        <div
          className={
            compact
              ? "hidden xl:mx-0.5 xl:flex items-center gap-1"
              : "hidden sm:flex items-center gap-1 mx-2"
          }
        >
          {pages.map((page, index) => (
            <button
              type="button"
              key={index}
              onClick={() => typeof page === "number" && onPageChange(page)}
              disabled={page === "..."}
              aria-current={page === safePage ? "page" : undefined}
              className={`${compact ? "w-7 h-7 text-xs" : "w-8 h-8 text-sm"} flex items-center justify-center rounded-lg font-semibold transition-colors ${
                page === safePage
                  ? "bg-primary text-white shadow-sm"
                  : page === "..."
                    ? "text-on-surface-variant cursor-default"
                    : "text-on-surface hover:bg-surface-container-high cursor-pointer"
              }`}
            >
              {page}
            </button>
          ))}
        </div>
        <span
          className={`whitespace-nowrap text-xs font-semibold text-on-surface-variant ${
            compact ? "xl:hidden px-0.5 sm:px-1" : "sm:hidden px-1"
          }`}
        >
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage === totalPages}
          className={`h-7 rounded border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            compact ? "px-1.5 sm:px-2" : "px-2.5"
          }`}
        >
          Next
        </button>
        <div
          className={
            compact
              ? "flex shrink-0 items-center gap-1 sm:gap-1.5 xl:ml-2 xl:border-l xl:border-outline-variant/40 xl:pl-3"
              : "flex shrink-0 items-center gap-1.5 sm:ml-2 sm:border-l sm:border-outline-variant/40 sm:pl-3"
          }
        >
          <label
            htmlFor={jumpId}
            className={`text-[11px] font-semibold text-on-surface-variant whitespace-nowrap ${
              compact ? "hidden" : ""
            }`}
          >
            Go to
          </label>
          <input
            id={jumpId}
            type="number"
            min="1"
            max={totalPages}
            inputMode="numeric"
            value={jumpTo}
            onChange={(event) => setJumpTo(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                goToPage();
              }
            }}
            onBlur={() => {
              if (jumpTo.trim() !== "") goToPage();
            }}
            placeholder="Page"
            aria-label={`Go to page (1 to ${totalPages})`}
            className={`h-8 ${compact ? "w-12 sm:w-16" : "w-24"} rounded border border-outline-variant bg-transparent px-2 py-0 text-center text-xs font-semibold leading-8 text-on-surface placeholder:text-xs placeholder:font-medium placeholder:leading-8 placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
          />
          <button
            type="button"
            onClick={goToPage}
            className={`h-8 rounded border border-outline-variant px-2 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-low cursor-pointer sm:px-2.5`}
          >
            Go
          </button>
        </div>
      </div>
      ) : null}
    </div>
  );
}
