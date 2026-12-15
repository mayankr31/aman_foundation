"use client";

import { useId, useState } from "react";

export default function Pagination({ currentPage, totalItems, itemsPerPage = 10, onPageChange, className = "" }) {
  const jumpId = `pagination-jump-${useId()}`;
  const [jumpTo, setJumpTo] = useState("");
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / itemsPerPage));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startEntry = safeTotal === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const endEntry = Math.min(safePage * itemsPerPage, safeTotal);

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
    <div className={`px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-surface-container-low font-sans ${className}`}>
      <span className="text-xs text-on-surface-variant text-center sm:text-left">
        Showing {startEntry} to {endEntry} of {safeTotal} entries
      </span>
      <div className="flex flex-wrap gap-2 items-center justify-center">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage === 1}
          className="px-3 py-1.5 rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          Prev
        </button>
        <div className="hidden sm:flex items-center gap-1 mx-2">
          {pages.map((page, index) => (
            <button
              type="button"
              key={index}
              onClick={() => typeof page === "number" && onPageChange(page)}
              disabled={page === "..."}
              aria-current={page === safePage ? "page" : undefined}
              className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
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
        <span className="sm:hidden text-xs font-semibold text-on-surface-variant px-1">
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage === totalPages}
          className="px-3 py-1.5 rounded border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          Next
        </button>
        <div className="flex items-center gap-1.5 sm:ml-2 sm:border-l sm:border-outline-variant/40 sm:pl-3">
          <label htmlFor={jumpId} className="text-[11px] font-semibold text-on-surface-variant whitespace-nowrap">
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
            className="h-8 w-24 rounded border border-outline-variant bg-transparent px-2 py-0 text-center text-xs font-semibold leading-8 text-on-surface placeholder:text-xs placeholder:font-medium placeholder:leading-8 placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={goToPage}
            className="h-8 rounded border border-outline-variant px-2.5 text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-low cursor-pointer"
          >
            Go
          </button>
        </div>
      </div>
    </div>
  );
}
