import type { SVGAttributes } from 'react';

export interface SparklineProps extends Omit<SVGAttributes<SVGSVGElement>, 'values'> {
  /** The series, oldest first. Fewer than two finite points draw nothing. */
  data: readonly number[];
  /** Drawing width in px (the svg scales with `className`). Default 96. */
  width?: number;
  /** Drawing height in px. Default 24. */
  height?: number;
  /** Stroke width in px. Default 1.5. */
  strokeWidth?: number;
  /** Accessible name. Without it the svg is decorative (`aria-hidden`). */
  label?: string;
}

/**
 * A tiny line chart with no axes, for a trend next to a figure. It takes its colour
 * from `currentColor` and has no state or hooks, so it also renders on the server.
 */
export function Sparkline({
  data,
  width = 96,
  height = 24,
  strokeWidth = 1.5,
  label,
  className,
  ...rest
}: SparklineProps) {
  const values = data.filter((n) => Number.isFinite(n));
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = strokeWidth;
  const step = (width - pad * 2) / (values.length - 1);
  const points = values
    .map((n, i) => {
      const x = pad + i * step;
      const y = max === min ? height / 2 : pad + (1 - (n - min) / span) * (height - pad * 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  return (
    <svg
      {...rest}
      className={['pr-sparkline', className].filter(Boolean).join(' ')}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
