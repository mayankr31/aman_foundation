const OVERRIDE_TOKENS = [
  /^(?:sm:|md:|lg:|xl:)?(?:w|h|min-w|min-h|max-w|max-h)-/,
  /^(?:sm:|md:|lg:|xl:)?p[xytrbl]?-/,
  /^(?:sm:|md:|lg:|xl:)?text-(?:xs|sm|base|lg|xl|2xl)$/,
  /^(?:sm:|md:|lg:|xl:)?font-(?:medium|semibold|bold)$/,
  /^(?:sm:|md:|lg:|xl:)?rounded(?:$|-)/,
  /^(?:sm:|md:|lg:|xl:)?(?:inline-flex|flex|flex-1|flex-none|block)$/,
  /^(?:sm:|md:|lg:|xl:)?(?:items|justify|gap|basis|order)-/,
  /^(?:sm:|md:|lg:|xl:)?(?:uppercase|lowercase|capitalize|italic)$/,
  /^(?:sm:|md:|lg:|xl:)?tracking-/,
  /^(?:sm:|md:|lg:|xl:)?disabled:/,
  /^(?:sm:|md:|lg:|xl:)?cursor-/,
  /^(?:sm:|md:|lg:|xl:)?shrink-/,
  /^(?:sm:|md:|lg:|xl:)?whitespace-/,
];

const BASE_CLASS =
  "inline-flex h-10 w-full min-w-[96px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed sm:w-auto";

function sanitizeActionClass(className) {
  return String(className || "")
    .split(/\s+/)
    .filter((token) => {
      if (!token) return false;
      return !OVERRIDE_TOKENS.some((pattern) => pattern.test(token));
    })
    .join(" ");
}

/**
 * Standard button for modal footers and sticky form action bars.
 * Size, typography, radius and disabled behavior are enforced here; callers
 * only supply colors/borders/shadows (and optional extra classes).
 */
export function ModalActionButton({
  type = "button",
  className = "",
  children,
  ...props
}) {
  const cleanClass = sanitizeActionClass(className);
  const tokens = cleanClass.split(/\s+/).filter(Boolean);
  const hasBackground = tokens.some((token) => /^(?:(?:sm|md|lg|xl):)?bg-/.test(token));
  const hasBorder = tokens.some((token) => /^(?:(?:sm|md|lg|xl):)?border(?:$|-)/.test(token));
  const surface = !hasBackground && !hasBorder ? "border border-outline-variant bg-transparent" : "";

  return (
    <button
      type={type}
      className={`${BASE_CLASS} ${surface} ${cleanClass}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function ModalActions({ className = "", children }) {
  return (
    <div className={`flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3 ${className}`}>
      {children}
    </div>
  );
}
