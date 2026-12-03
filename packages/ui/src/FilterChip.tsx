import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { BadgeTone } from './Badge';
import { StatusDot } from './StatusDot';

/**
 * `md` is the 40px chip. `compact` is a 28px pill for a dense status row; its
 * hit area still reaches 40px, and when active a toned chip takes its tone
 * tint instead of ink.
 */
export type FilterChipSize = 'md' | 'compact';

export interface FilterChipProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'> {
  /** The chip is the current filter. Owns `aria-pressed`. */
  active?: boolean;
  /** Rows behind this chip, in tabular figures. */
  count?: number;
  /** Tone of the leading dot. */
  tone?: BadgeTone;
  /** Show a `StatusDot` in `tone` before the label. */
  dot?: boolean;
  icon?: LucideIcon;
  /** Chip size. Default `'md'` (40px). `'compact'` is the 28px pill. */
  size?: FilterChipSize;
  children?: ReactNode;
}

/**
 * A one-tap filter over a small enumeration — the row of status chips above a
 * list. Inactive chips are quiet outlines; the active one is ink on the page.
 * At `size="compact"` an active chip with a non-neutral `tone` takes that
 * tone's tint; a neutral one stays ink.
 */
export const FilterChip = forwardRef<HTMLButtonElement, FilterChipProps>(function FilterChip(
  {
    active = false,
    count,
    tone = 'neutral',
    dot = false,
    icon: Icon,
    size = 'md',
    type = 'button',
    className,
    children,
    ...rest
  },
  ref,
) {
  const compact = size === 'compact';
  return (
    <button
      ref={ref}
      {...rest}
      type={type}
      aria-pressed={active}
      data-slot="filter-chip"
      data-state={active ? 'active' : 'inactive'}
      className={[
        'pr-filter-chip',
        compact ? 'pr-filter-chip--compact' : null,
        compact ? `pr-filter-chip--${tone}` : null,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {dot ? (
        <StatusDot tone={tone} className="pr-filter-chip__dot" />
      ) : Icon ? (
        <Icon size={compact ? 12 : 14} aria-hidden className="pr-filter-chip__icon" />
      ) : null}
      <span className="pr-filter-chip__label">{children}</span>
      {typeof count === 'number' ? <span className="pr-filter-chip__count">{count}</span> : null}
    </button>
  );
});

export interface FilterChipRowProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Draws an error ring around the row, in the same colour as an invalid
   * `Input`, without moving the layout. `aria-invalid` is not supported on
   * `role="group"`, so it is not set: link the error text with
   * `aria-describedby`, which reaches the group element through the rest props.
   */
  invalid?: boolean;
}

/** The chips of one filter, as a named group. Pass `aria-label`. */
export const FilterChipRow = forwardRef<HTMLDivElement, FilterChipRowProps>(function FilterChipRow(
  { className, invalid = false, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      role="group"
      {...rest}
      data-slot="filter-chip-row"
      className={['pr-filter-chip-row', invalid ? 'pr-filter-chip-row--invalid' : null, className].filter(Boolean).join(' ')}
    />
  );
});
