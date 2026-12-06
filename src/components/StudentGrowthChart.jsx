"use client";

import { useEffect, useRef, useState } from "react";

const PHASES = [
  { key: "BASELINE", label: "Baseline" },
  { key: "MIDLINE", label: "Midline" },
  { key: "ENDLINE", label: "Endline" },
];

function buildPoints(summary) {
  return PHASES.map((phase) => ({
    ...phase,
    ...(summary?.phases?.[phase.key] || {}),
  }));
}

function trendClass(points) {
  const values = points
    .map((point) => point.scorePercent)
    .filter((value) => value !== null && value !== undefined);
  if (values.length < 2) return "text-primary";
  const first = values[0];
  const last = values[values.length - 1];
  if (last > first) return "text-emerald-600";
  if (last < first) return "text-rose-600";
  return "text-primary";
}

/**
 * Small inline SVG growth chart (Baseline -> Midline -> Endline).
 * `compact` renders a sparkline for table cells; the default renders the
 * larger chart used in the growth modal.
 */
export default function StudentGrowthChart({ summary, compact = false, className = "" }) {
  const wrapperRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(compact ? 140 : 640);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const measure = () => {
      const measured = element.clientWidth;
      if (!measured) return;
      setAvailableWidth(
        compact
          ? Math.min(140, Math.max(100, measured))
          : Math.max(260, Math.round(measured))
      );
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [compact]);

  const points = buildPoints(summary);
  const hasData = points.some(
    (point) => point.scorePercent !== null && point.scorePercent !== undefined
  );

  if (!hasData) {
    return (
      <div ref={wrapperRef} className={className}>
        <span className="text-[10px] text-on-surface-variant">
          No reading fluency data
        </span>
      </div>
    );
  }

  const width = availableWidth;
  const height = compact ? 44 : 240;
  const padding = compact
    ? { left: 8, right: 8, top: 6, bottom: 14 }
    : width < 380
      ? { left: 46, right: 20, top: 26, bottom: 44 }
      : { left: 58, right: 30, top: 30, bottom: 50 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const xFor = (index) => padding.left + (plotWidth * index) / (PHASES.length - 1);
  const yFor = (score) =>
    padding.top +
    plotHeight -
    (Math.max(0, Math.min(100, score)) / 100) * plotHeight;

  const plotted = points.map((point, index) => ({
    ...point,
    index,
    x: xFor(index),
    y:
      point.scorePercent !== null && point.scorePercent !== undefined
        ? yFor(point.scorePercent)
        : null,
  }));

  // Break the line where a phase has no data.
  const segments = [];
  let current = [];
  for (const point of plotted) {
    if (point.y === null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push(point);
    }
  }
  if (current.length) segments.push(current);

  const colorClass = trendClass(points);

  return (
    <div ref={wrapperRef} className={`${colorClass} ${className}`}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Reading fluency growth from Baseline to Midline to Endline"
        className="w-full h-auto"
      >
        {!compact && (
          <>
            {[0, 25, 50, 75, 100].map((value) => {
              const y = yFor(value);
              return (
                <g key={value}>
                  <line
                    x1={padding.left}
                    x2={width - padding.right}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.12"
                    strokeWidth="1"
                  />
                  <text
                    x={padding.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fill="var(--color-on-surface-variant)"
                    className="text-[10px]"
                  >
                    {value}%
                  </text>
                </g>
              );
            })}
          </>
        )}

        {segments.map((segment, segmentIndex) => {
          if (segment.length < 2) return null;
          const path = segment
            .map((point) => `${point.x},${point.y}`)
            .join(" ");
          return (
            <polyline
              key={`segment-${segmentIndex}`}
              points={path}
              fill="none"
              stroke="currentColor"
              strokeWidth={compact ? 2.5 : 3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {plotted.map((point) => {
          if (point.y === null) return null;
          // Push the first label to the right of its dot and the last label to
          // the left so they never sit on top of the y-axis tick labels.
          const isFirst = point.index === 0;
          const isLast = point.index === PHASES.length - 1;
          const labelX = isFirst ? point.x + 10 : isLast ? point.x - 10 : point.x;
          const labelY = Math.max(padding.top + 12, point.y - 12);
          return (
            <g key={point.key}>
              <circle
                cx={point.x}
                cy={point.y}
                r={compact ? 3 : 6}
                fill="currentColor"
                stroke="var(--color-surface-container-lowest, #ffffff)"
                strokeWidth={compact ? 0 : 2}
              />
              {!compact && (
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
                  fill="var(--color-on-surface)"
                  stroke="var(--color-surface-container-lowest, #ffffff)"
                  strokeWidth="3"
                  paintOrder="stroke"
                  className="text-[11px] font-semibold"
                >
                  {point.scorePercent}%
                </text>
              )}
            </g>
          );
        })}

        {PHASES.map((phase, index) => {
          const isFirst = index === 0;
          const isLast = index === PHASES.length - 1;
          return (
            <text
              key={phase.key}
              x={isFirst ? padding.left : isLast ? width - padding.right : xFor(index)}
              y={height - (compact ? 3 : 14)}
              textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
              fill="var(--color-on-surface-variant)"
              className={compact ? "text-[8px]" : "text-[11px]"}
            >
              {compact ? phase.label.charAt(0) : phase.label}
            </text>
          );
        })}
      </svg>

      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 text-on-surface">
          {points.map((point) => (
            <div
              key={point.key}
              className="rounded-lg border border-outline-variant/30 bg-surface-container-low/40 p-3"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                {point.label}
              </p>
              <p className="mt-1 text-lg font-bold">
                {point.scorePercent !== null && point.scorePercent !== undefined
                  ? `${point.scorePercent}%`
                  : "—"}
              </p>
              <p className="text-xs text-on-surface-variant">
                {point.level || "Not assessed"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
