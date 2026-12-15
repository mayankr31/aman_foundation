"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

function normalizeOptions(options) {
  return (options || []).map((option) => {
    if (typeof option === "string") return { value: option, label: option };
    return {
      value: String(option.value ?? ""),
      label: option.label ?? String(option.value ?? ""),
      disabled: Boolean(option.disabled),
    };
  });
}

/**
 * Dropdown with a search box, intended for long option lists (schools,
 * employees, programs, etc.). `onChange` receives the selected value.
 */
export default function SearchableSelect({
  value = "",
  onChange,
  options = [],
  placeholder = "Select an option",
  searchPlaceholder = "Search...",
  emptyText = "No matches found",
  disabled = false,
  className = "",
  buttonClassName = "",
  id,
  name,
  ariaLabel,
}) {
  const reactId = useId();
  const selectId = id || `searchable-select-${reactId}`;
  const containerRef = useRef(null);
  const searchRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const normalized = useMemo(() => normalizeOptions(options), [options]);
  const selected = normalized.find((option) => option.value === String(value ?? ""));

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return normalized;
    return normalized.filter((option) => option.label.toLowerCase().includes(term));
  }, [normalized, query]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  const toggleOpen = () => {
    setQuery("");
    setOpen((current) => !current);
  };

  const pick = (option) => {
    if (option.disabled) return;
    onChange?.(option.value);
    setQuery("");
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        id={selectId}
        name={name}
        disabled={disabled}
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`relative flex w-full items-center justify-between gap-2 rounded-lg border bg-transparent px-4 py-2 pr-10 text-left text-sm text-on-surface transition-colors focus:outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60 ${
          open ? "border-primary" : "border-outline-variant"
        } ${buttonClassName}`}
      >
        <span className={`truncate ${selected ? "" : "text-on-surface-variant/70"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl">
          <div className="flex items-center gap-2 border-b border-outline-variant/20 px-3 py-2">
            <Search size={14} className="shrink-0 text-on-surface-variant" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (filtered[0]) pick(filtered[0]);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
            />
          </div>
          <ul role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-xs italic text-on-surface-variant">{emptyText}</li>
            ) : (
              filtered.map((option) => {
                const isSelected = option.value === String(value ?? "");
                return (
                  <li key={option.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => pick(option)}
                      disabled={option.disabled}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                        option.disabled
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer hover:bg-surface-container-low"
                      } ${isSelected ? "bg-primary/5 font-semibold text-primary" : "text-on-surface"}`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isSelected ? <Check size={14} className="shrink-0" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
