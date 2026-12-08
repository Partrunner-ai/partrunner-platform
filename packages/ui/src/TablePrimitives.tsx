import {
  forwardRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, Info } from 'lucide-react';
import { EmptyState } from './Feedback';
import { Tooltip } from './Tooltip';
import type { TableDensity } from './Table';

/** @internal The table modifier class for a density; `default` has none. */
export function densityClass(density: TableDensity): string | null {
  return density === 'default' ? null : `pr-table--${density}`;
}

function classes(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [role="link"]';

export interface TableRootProps extends TableHTMLAttributes<HTMLTableElement> {
  /** Wraps the table in a named, keyboard-reachable horizontal scroll region. */
  overflow?: boolean;
  /** Accessible name for the overflow region. Falls back to the table name. */
  scrollLabel?: string;
  /** Consumer layout classes for the overflow region, without targeting internals. */
  containerClassName?: string;
  density?: TableDensity;
  stickyFirstColumn?: boolean;
  /**
   * Caps the height and pins the header row while the body scrolls under it.
   * A number is pixels; a string is used as-is.
   *
   * The alternative — a header `<table>` beside a body `<table>` in a scroll box —
   * misaligns by the scrollbar width as soon as the rows overflow, because only the
   * body loses that width. One table cannot drift from itself.
   */
  maxHeight?: number | string;
  /**
   * Pins the header row to the nearest scroll ancestor. Defaults to `true` when
   * `maxHeight` is set, `false` otherwise. Set it with `overflow={false}` when the
   * app owns the scroll box. With `overflow` on and no `maxHeight` the wrapper clips
   * vertically (`overflow-y: hidden`), so sticky does nothing: use `overflow={false}`
   * inside your scroll box, or `maxHeight`.
   */
  stickyHeader?: boolean;
  /** Drops the surrounding surface, for a table already inside a Card or a `TableFrame`. */
  bare?: boolean;
}

/** @internal Native compound-table root used by the backwards-compatible Table dispatcher. */
export const TableRoot = forwardRef<HTMLTableElement, TableRootProps>(function TableRoot(
  {
    overflow = true,
    scrollLabel,
    containerClassName,
    density = 'default',
    stickyFirstColumn = false,
    maxHeight,
    stickyHeader = maxHeight !== undefined,
    bare = false,
    className,
    children,
    'aria-label': ariaLabel,
    ...props
  },
  ref,
) {
  const table = (
    <table
      {...props}
      ref={ref}
      aria-label={ariaLabel}
      data-slot="table"
      className={classes(
        'pr-table',
        'pr-table--compound',
        densityClass(density),
        stickyFirstColumn && 'pr-table--sticky-first',
        stickyHeader && 'pr-table--sticky-header',
        className,
      )}
    >
      {children}
    </table>
  );

  if (!overflow) return table;

  return (
    <div
      data-slot="table-container"
      role="region"
      aria-label={scrollLabel ?? ariaLabel ?? 'Tabla de resultados'}
      tabIndex={0}
      className={classes(
        'pr-table__scroll',
        'pr-table__scroll--compound',
        bare && 'pr-table__scroll--bare',
        maxHeight !== undefined && 'pr-table__scroll--capped',
        containerClassName,
      )}
      style={
        maxHeight !== undefined
          ? { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }
          : undefined
      }
    >
      {table}
    </div>
  );
});

export type TableHeaderProps = HTMLAttributes<HTMLTableSectionElement>;

export const TableHeader = forwardRef<HTMLTableSectionElement, TableHeaderProps>(
  function TableHeader({ className, ...props }, ref) {
    return (
      <thead
        {...props}
        ref={ref}
        data-slot="table-header"
        className={classes('pr-table__header', className)}
      />
    );
  },
);

export type TableBodyProps = HTMLAttributes<HTMLTableSectionElement>;

export const TableBody = forwardRef<HTMLTableSectionElement, TableBodyProps>(
  function TableBody({ className, ...props }, ref) {
    return (
      <tbody
        {...props}
        ref={ref}
        data-slot="table-body"
        className={classes('pr-table__body', className)}
      />
    );
  },
);

export type TableFooterProps = HTMLAttributes<HTMLTableSectionElement>;

export const TableFooter = forwardRef<HTMLTableSectionElement, TableFooterProps>(
  function TableFooter({ className, ...props }, ref) {
    return (
      <tfoot
        {...props}
        ref={ref}
        data-slot="table-footer"
        className={classes('pr-table__footer', className)}
      />
    );
  },
);

export interface TableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  /** Adds package-owned focus and hover treatment even when activation is delegated. */
  interactive?: boolean;
  /**
   * `subtle` is for a totals row: the foreground at 5% over the surface, a little
   * darker than body rows in light and lighter in dark. The fill is opaque, so it also
   * holds under a sticky first column. Clickable hover and selected rows win over it.
   * Default `default`.
   */
  tone?: 'default' | 'subtle';
}

export const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(function TableRow(
  {
    interactive = false,
    tone = 'default',
    className,
    tabIndex,
    onClick,
    onKeyDown,
    'aria-disabled': ariaDisabled,
    ...props
  },
  ref,
) {
  const isInteractive = interactive || Boolean(onClick);
  const disabled = ariaDisabled === true || ariaDisabled === 'true';

  const handleClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if (disabled) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target !== event.currentTarget &&
      target.closest(INTERACTIVE)
    ) {
      return;
    }
    onClick?.(event);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled || event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.currentTarget.click();
  };

  return (
    <tr
      {...props}
      ref={ref}
      aria-disabled={ariaDisabled}
      data-slot="table-row"
      tabIndex={isInteractive ? (tabIndex ?? 0) : tabIndex}
      className={classes(
        'pr-table__row',
        isInteractive && 'pr-table__row--clickable',
        tone === 'subtle' && 'pr-table__row--subtle',
        className,
      )}
      onClick={isInteractive ? handleClick : onClick}
      onKeyDown={isInteractive ? handleKeyDown : onKeyDown}
    />
  );
});

export interface TableCellAlignProps {
  /**
   * Horizontal alignment of the cell text. Defaults to the start edge. `justify` and
   * `char` are the native HTML `align` values: they pass through as the attribute, no class.
   */
  align?: 'start' | 'center' | 'end' | 'left' | 'right' | 'justify' | 'char';
  /** A number column: end-aligned with tabular figures. Wins over `align`. */
  numeric?: boolean;
}

const CELL_ALIGN = {
  start: 'pr-table__cell--start',
  left: 'pr-table__cell--start',
  center: 'pr-table__cell--center',
  end: 'pr-table__cell--end',
  right: 'pr-table__cell--end',
} as const;

function alignClass({ align, numeric }: TableCellAlignProps): string | null {
  if (numeric) return CELL_ALIGN.end;
  if (align === undefined || align === 'justify' || align === 'char') return null;
  return CELL_ALIGN[align];
}

/** `justify` and `char` stay the native attribute, as before the class API. */
function nativeAlign({ align, numeric }: TableCellAlignProps): 'justify' | 'char' | undefined {
  if (numeric) return undefined;
  return align === 'justify' || align === 'char' ? align : undefined;
}

export interface TableHeadProps
  extends Omit<ThHTMLAttributes<HTMLTableCellElement>, 'align'>,
    TableCellAlignProps {}

export const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(function TableHead(
  { className, scope = 'col', align, numeric, ...props },
  ref,
) {
  return (
    <th
      {...props}
      ref={ref}
      scope={scope}
      align={nativeAlign({ align, numeric })}
      data-slot="table-head"
      className={classes('pr-table__th', alignClass({ align, numeric }), className)}
    />
  );
});

export type TableSortDir = 'asc' | 'desc';

/** The next sort after a click: the first direction, then the opposite, then none. */
export function nextTableSort(
  current: TableSortDir | null | undefined,
  defaultDir: TableSortDir = 'asc',
): TableSortDir | null {
  const opposite: TableSortDir = defaultDir === 'asc' ? 'desc' : 'asc';
  if (!current) return defaultDir;
  return current === defaultDir ? opposite : null;
}

export interface TableSortHeadProps extends TableHeadProps {
  /** Makes the header a sort button. Without it the cell is a plain `TableHead`. */
  sortable?: boolean;
  /** The direction this column is sorted in, or `null` / `undefined` when it is not the sorted one. */
  sortDir?: TableSortDir | null;
  /** The direction of the first click. Default `asc`. */
  sortDefaultDir?: TableSortDir;
  /** Called with the next direction (default, then opposite, then `null` for no sort). */
  onSortChange?: (next: TableSortDir | null) => void;
  /** A small info hint next to the label, shown in a `Tooltip`. */
  tooltip?: ReactNode;
}

/**
 * A `TableHead` that can sort. It sets `aria-sort` and renders a button with a sort
 * icon; it does not sort rows. Use it in a custom table body; `Table` uses it for
 * columns with `sortable`.
 */
export const TableSortHead = forwardRef<HTMLTableCellElement, TableSortHeadProps>(
  function TableSortHead(
    {
      sortable = false,
      sortDir,
      sortDefaultDir = 'asc',
      onSortChange,
      tooltip,
      children,
      className,
      ...props
    },
    ref,
  ) {
    const hint =
      tooltip != null && tooltip !== false ? (
        <Tooltip content={tooltip}>
          <span className="pr-table__th-hint" role="img" aria-label="Más información" tabIndex={0}>
            <Info aria-hidden size={13} />
          </span>
        </Tooltip>
      ) : null;
    if (!sortable) {
      return (
        <TableHead {...props} ref={ref} className={className}>
          {hint ? <span className="pr-table__th-content">{children}{hint}</span> : children}
        </TableHead>
      );
    }
    const SortIcon = sortDir === 'asc' ? ArrowUp : sortDir === 'desc' ? ArrowDown : ChevronsUpDown;
    return (
      <TableHead
        {...props}
        ref={ref}
        className={classes('pr-table__th--sortable', className)}
        aria-sort={sortDir === 'asc' ? 'ascending' : sortDir === 'desc' ? 'descending' : 'none'}
      >
        <span className="pr-table__th-content">
          <button
            type="button"
            className="pr-table__sort"
            data-sort={sortDir ?? undefined}
            onClick={() => onSortChange?.(nextTableSort(sortDir, sortDefaultDir))}
          >
            <span>{children}</span>
            <SortIcon aria-hidden size={13} className="pr-table__sort-icon" />
          </button>
          {hint}
        </span>
      </TableHead>
    );
  },
);

export interface TableCellProps
  extends Omit<TdHTMLAttributes<HTMLTableCellElement>, 'align'>,
    TableCellAlignProps {}

export const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(function TableCell(
  { className, align, numeric, ...props },
  ref,
) {
  return (
    <td
      {...props}
      ref={ref}
      align={nativeAlign({ align, numeric })}
      data-slot="table-cell"
      className={classes('pr-table__td', alignClass({ align, numeric }), className)}
    />
  );
});

export type TableCaptionProps = HTMLAttributes<HTMLTableCaptionElement>;

export const TableCaption = forwardRef<HTMLTableCaptionElement, TableCaptionProps>(
  function TableCaption({ className, ...props }, ref) {
    return (
      <caption
        {...props}
        ref={ref}
        data-slot="table-caption"
        className={classes('pr-table__caption', className)}
      />
    );
  },
);

export interface TableEmptyProps
  extends Omit<TdHTMLAttributes<HTMLTableCellElement>, 'colSpan' | 'children'> {
  /** Number of columns to span, so the empty state sits under all the headers. */
  colSpan: number;
  /** Defaults to `<EmptyState title="Sin datos" />`. */
  children?: ReactNode;
}

/**
 * One row that spans the table, for a table that keeps its headers when it has no rows.
 * In a table wider than its scroll box the empty state centers on the table width,
 * not on the visible width; for a wide table put the message outside the table.
 */
export const TableEmpty = forwardRef<HTMLTableCellElement, TableEmptyProps>(function TableEmpty(
  { colSpan, children, className, ...props },
  ref,
) {
  return (
    <tr className="pr-table__empty-row">
      <td
        {...props}
        ref={ref}
        colSpan={colSpan}
        data-slot="table-empty"
        className={classes('pr-table__td', 'pr-table__empty', className)}
      >
        {children === undefined ? <EmptyState title="Sin datos" /> : children}
      </td>
    </tr>
  );
});
