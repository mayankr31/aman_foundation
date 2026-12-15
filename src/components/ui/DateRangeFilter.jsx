"use client";

import DateInput from "@/components/ui/DateInput";

const INPUT_CLASS =
  "w-32 min-w-0 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none";

export default function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
  className = "",
}) {
  const hasRange = Boolean(from || to);

  return (
    <div className={`flex flex-wrap items-end gap-2 font-sans ${className}`}>
      <div className="flex flex-col gap-0.5">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
          From
        </label>
        <DateInput
          value={from}
          onChange={(event) => onFromChange(event.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div className="flex flex-col gap-0.5">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
          To
        </label>
        <DateInput
          value={to}
          onChange={(event) => onToChange(event.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      {hasRange && (
        <button
          type="button"
          onClick={() => {
            onFromChange("");
            onToChange("");
          }}
          className="rounded-full border border-outline-variant px-2.5 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary hover:text-primary cursor-pointer"
        >
          Clear
        </button>
      )}
    </div>
  );
}
