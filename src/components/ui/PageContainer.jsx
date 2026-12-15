const MAX_WIDTHS = {
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
  wide: "max-w-[1600px]",
};

const PAGE_GUTTER = "mx-auto w-full min-w-0 px-4 sm:px-6 md:px-10";
const PAGE_VERTICAL = "p-4 pb-24 sm:p-6 md:p-10";

/**
 * Horizontal page gutter and max width without vertical padding. Use this for
 * layout-specific page sections (for example a full-bleed hero) that must align
 * with the standard page container.
 */
export function pageGutterClass({ maxWidth = "wide", className = "" } = {}) {
  return `${PAGE_GUTTER} ${MAX_WIDTHS[maxWidth] || MAX_WIDTHS.wide} ${className}`.trim();
}

/**
 * Standard page wrapper so every module uses the same responsive padding:
 * mobile px-4 + bottom-nav clearance, tablet sm:px-6, desktop md:px-10.
 * Normal pages use the wide 1600px canvas so content fills the space when the
 * sidebar is collapsed; focused forms can still opt into a narrower maxWidth.
 */
export function pageContainerClass({ maxWidth = "wide", className = "" } = {}) {
  return `${pageGutterClass({ maxWidth })} ${PAGE_VERTICAL} ${className}`.trim();
}

export default function PageContainer({
  as: Tag = "div",
  maxWidth = "wide",
  className = "",
  children,
  ...props
}) {
  return (
    <Tag className={pageContainerClass({ maxWidth, className })} {...props}>
      {children}
    </Tag>
  );
}
