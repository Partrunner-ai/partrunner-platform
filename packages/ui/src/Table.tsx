import {
  forwardRef,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
} from 'react';
import { Button } from './Button';
import { EmptyState, Spinner } from './Feedback';
import {
  TableRoot,
  TableSortHead,
  densityClass,
  type TableRootProps,
  type TableSortDir,
} from './TablePrimitives';

export {
  TableBody,
  TableCaption,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
  nextTableSort,
  type TableSortDir,
  type TableSortHeadProps,
  type TableBodyProps,
  type TableCaptionProps,
  type TableCellAlignProps,
  type TableCellProps,
  type TableEmptyProps,
  type TableFooterProps,
  type TableHeadProps,
  type TableHeaderProps,
  type TableRootProps,
  type TableRowProps,
} from './TablePrimitives';

/** `left` and `right` are aliases for the logical `start` and `end` values. */
export type TableAlign = 'start' | 'left' | 'center' | 'end' | 'right';

/**
 * `compact` is for a table nested inside a card that is itself a row of something
 * else — a breakdown under a summary. The apps have both kinds and they are not the
 * same component with different data: a nested table at page-level padding pushes
 * the card it sits in off the screen. It is also the migration-friendly choice for
 * existing dense tables that use compact type and short rows.
 *
 * `ledger` is for a full-page operational table that a person scans row by row and
 * compares across: a settlement, a route reconciliation, a penalty list. Rows are
 * 36px with 13px text, the header is 32px, even rows carry a faint stripe, and a
 * selected row (`data-state="selected"`) gets an accent bar on its start edge. Pair
 * it with `maxHeight` to pin the header. It is not for a nested breakdown (that is
 * `compact`) or a short list (that is `default`).
 */
export type TableDensity = 'default' | 'compact' | 'ledger';

export interface TableColumn<T> {
  /** Identity of the column, and the fallback for reading the cell out of the row. */
  key: string;
  header: ReactNode;
  /** Without this the cell renders `row[key]` as text. */
  render?: (row: T, index: number) => ReactNode;
  align?: TableAlign;
  /** A number column: end-aligned with tabular figures. Wins over `align`. */
  numeric?: boolean;
  className?: string;
  headerClassName?: string;
  /**
   * Hidden below `sm`. A table with twelve columns is unreadable on a phone long
   * before it is incomplete, so the way out is dropping columns, not shrinking type.
   */
  hideOnMobile?: boolean;
  /**
   * The header becomes a sort button. The table does not sort: the app sorts `rows` from
   * `sort` and `onSortChange`.
   */
  sortable?: boolean;
  /** Direction of the first click on this header. Default `asc`; a second click is the opposite, a third clears the sort. */
  sortDefaultDir?: TableSortDir;
  /** A small info hint next to the header label. */
  headerTooltip?: ReactNode;
}

/** The sorted column and its direction. */
export interface TableSort {
  key: string;
  dir: TableSortDir;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  /**
   * Stable identity per row. Defaults to the index, which is fine for a static
   * list and wrong the moment rows are sorted or filtered — React reuses the DOM
   * for the wrong row and any focus or open menu inside it follows.
   */
  getRowKey?: (row: T, index: number) => string | number;
  onRowClick?: (row: T) => void;
  /** Reports the row receiving focus so a companion preview can follow it. */
  onRowFocus?: (row: T, index: number) => void;
  /** Reports pointer preview separately from row activation. */
  onRowMouseEnter?: (row: T, index: number) => void;
  /**
   * Extra classes on the row, derived from the row.
   *
   * This is for rows that are still there but no longer live — a revoked link, an
   * expired invoice — which every table greys out in its own way. Not a styling
   * escape hatch: if a whole table needs different rows, that is `className`.
   */
  getRowClassName?: (row: T, index: number) => string | undefined;
  /**
   * Marks the row the person has open or picked (`data-state="selected"`): a tinted
   * row, and with `density="ledger"` an accent bar on the start edge. Pair it with
   * a visible signal in the row (an open panel, a bold id), not colour alone.
   */
  isRowSelected?: (row: T, index: number) => boolean;
  /**
   * What a row announces to a screen reader. Only used with `onRowClick`, because
   * a row that does nothing has nothing to announce.
   */
  getRowAriaLabel?: (row: T) => string;
  /** Replaces the whole table with a skeleton of the same shape. */
  loading?: boolean;
  /** Shown below the header row when `rows` is empty. A string becomes the title; `null` or a boolean hides it. */
  empty?: ReactNode;
  /** Shown instead of the table, and takes precedence over `empty`. */
  error?: ReactNode;
  /** With `error`: adds a "Reintentar" button under it that calls this. */
  onRetry?: () => void;
  /** The current sort (controlled). `null` or `undefined` means none. */
  sort?: TableSort | null;
  /** Called with the next sort when a `sortable` header is clicked; `null` clears it. */
  onSortChange?: (next: TableSort | null) => void;
  /**
   * Pins the first column while the rest scrolls, below `sm` only. For a table
   * whose first column is the thing you are reading across from.
   */
  stickyFirstColumn?: boolean;
  /**
   * Caps the table's height and pins the header row while the body scrolls under it.
   * Accepts a CSS length; a number is treated as pixels.
   *
   * Use this instead of splitting the header and body into two `<table>` elements,
   * which is the usual way to get a sticky header and is subtly broken: the body
   * table sits in the scroll container and the header table does not, so once the
   * rows overflow, the scrollbar takes width from the body alone and the columns
   * drift apart by exactly that much. It looks fine until there is enough data to
   * scroll, and looks fine anywhere overlay scrollbars hide the gap — so it tends to
   * ship. One table cannot drift from itself.
   */
  maxHeight?: number | string;
  /** Announced on the scroll region, and the hint shown above a sticky table. */
  label?: string;
  className?: string;
  /** Drops the surrounding surface, for a table already inside a Card. */
  bare?: boolean;
  density?: TableDensity;
}

/** Explicit name for the existing data-driven interface. `TableProps` remains supported. */
export type DataTableProps<T> = TableProps<T>;

const ALIGN: Record<TableAlign, string> = {
  start: 'pr-table__cell--start',
  left: 'pr-table__cell--start',
  center: 'pr-table__cell--center',
  end: 'pr-table__cell--end',
  right: 'pr-table__cell--end',
};

/**
 * Interactive things inside a row own their own clicks.
 *
 * Without this guard, activating an interactive control can also trigger the
 * containing row.
 */
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [role="link"]';

/**
 * `T` is deliberately unconstrained.
 *
 * The obvious constraint is `T extends Record<string, unknown>`, but that makes
 * the component unusable for most interface-shaped rows because TypeScript
 * does not give an `interface` the implicit index
 * signature it gives an object type alias. An interface-shaped row array is not
 * assignable to `Record<string, unknown>[]`.
 *
 * The untyped key lookup therefore stays inside this implementation.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  onRowFocus,
  onRowMouseEnter,
  getRowClassName,
  isRowSelected,
  getRowAriaLabel,
  loading = false,
  empty = 'Sin datos',
  error,
  onRetry,
  sort,
  onSortChange,
  stickyFirstColumn = false,
  maxHeight,
  label = 'Tabla de resultados',
  className,
  bare = false,
  density = 'default',
}: TableProps<T>) {
  const shell = ['pr-table__shell', bare ? 'pr-table__shell--bare' : null, className]
    .filter(Boolean)
    .join(' ');

  if (loading) {
    return (
      <div className={shell} aria-busy>
        <Spinner className="pr-table__loading-spinner" label={`Cargando ${label.toLowerCase()}`} />
        <div className="pr-table__skeleton" aria-hidden>
          {Array.from({ length: 6 }).map((_, row) => (
            <div key={row} className="pr-table__skeleton-row">
              {columns.map((col) => (
                <div key={col.key} className="pr-table__skeleton-cell" />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={shell}>
        {error}
        {onRetry ? (
          <div className="pr-table__retry">
            <Button variant="outline" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const sticky = stickyFirstColumn ? ' pr-table--sticky-first' : '';
  const densityModifier = densityClass(density);
  const dense = densityModifier ? ` ${densityModifier}` : '';

  const isEmpty = rows.length === 0;
  // null and booleans (`cond && 'Sin datos'`) show nothing; the default parameter covers `undefined`.
  const showEmpty = empty !== null && typeof empty !== 'boolean';
  const emptyNode = typeof empty === 'string' ? <EmptyState title={empty} /> : empty;

  return (
    <div className={shell}>
      {stickyFirstColumn ? (
        <p className="pr-table__hint" aria-hidden>
          Desliza para ver más columnas
        </p>
      ) : null}
      {/* A scroll container is only reachable by keyboard if it is focusable, and
          only explicable if it is named — otherwise the columns past the edge exist
          for mouse users alone. */}
      <div
        className={'pr-table__scroll' + (maxHeight !== undefined ? ' pr-table__scroll--capped' : '')}
        role="region"
        aria-label={label}
        tabIndex={0}
        style={
          maxHeight !== undefined
            ? { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }
            : undefined
        }
      >
        <table
          className={
            'pr-table' + sticky + dense + (maxHeight !== undefined ? ' pr-table--sticky-header' : '')
          }
        >
          <thead>
            <tr>
              {columns.map((col) => (
                <TableSortHead
                  key={col.key}
                  className={[
                    col.hideOnMobile ? 'pr-table__cell--desktop' : null,
                    col.headerClassName,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  align={col.numeric ? 'end' : (col.align ?? 'start')}
                  sortable={col.sortable}
                  sortDefaultDir={col.sortDefaultDir}
                  sortDir={sort && sort.key === col.key ? sort.dir : null}
                  onSortChange={(dir) =>
                    onSortChange?.(dir ? { key: col.key, dir } : null)
                  }
                  tooltip={col.headerTooltip}
                >
                  {col.header}
                </TableSortHead>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={getRowKey ? getRowKey(row, i) : i}
                className={[
                  'pr-table__row',
                  onRowClick ? 'pr-table__row--clickable' : null,
                  getRowClassName?.(row, i),
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-state={isRowSelected?.(row, i) ? 'selected' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick ? getRowAriaLabel?.(row) : undefined}
                onFocus={onRowFocus ? () => onRowFocus(row, i) : undefined}
                onMouseEnter={onRowMouseEnter ? () => onRowMouseEnter(row, i) : undefined}
                onClick={
                  onRowClick
                    ? (event) => {
                        const target = event.target;
                        if (target instanceof Element && target.closest(INTERACTIVE)) return;
                        onRowClick(row);
                      }
                    : undefined
                }
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        // Only the row itself — Enter inside a field in the row
                        // means submit, not open.
                        if (event.target !== event.currentTarget) return;
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        onRowClick(row);
                      }
                    : undefined
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={[
                      'pr-table__td',
                      ALIGN[col.numeric ? 'end' : (col.align ?? 'start')],
                      col.hideOnMobile ? 'pr-table__cell--desktop' : null,
                      col.className,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {col.render
                      ? col.render(row, i)
                      : String((row as Record<string, unknown>)[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {/* Outside the table on purpose: a cell would center on the table width,
            which is wider than the screen for a wide table, and cut the message
            off. A block here takes the visible width of the scroll box. The table
            above still has its headers and no rows, which a screen reader reads
            as an empty table, followed by this text. */}
        {isEmpty && showEmpty ? (
          <div className="pr-table__empty-block">{emptyNode}</div>
        ) : null}
      </div>
    </div>
  );
}

function isDataTableProps(
  props: TableRootProps | TableProps<unknown>,
): props is TableProps<unknown> {
  return 'columns' in props && 'rows' in props;
}

interface TableComponent {
  <T>(props: TableProps<T>): ReactElement | null;
  (props: TableRootProps & RefAttributes<HTMLTableElement>): ReactElement | null;
  displayName?: string;
}

const TableDispatcher = forwardRef<
  HTMLTableElement,
  TableRootProps | TableProps<unknown>
>(function Table(props, ref) {
  if (isDataTableProps(props)) return <DataTable {...props} />;
  return <TableRoot {...props} ref={ref} />;
});

/**
 * One compatible table seam with two depths:
 *
 * - `columns` + `rows` keeps the data-driven interface for straightforward data.
 * - native children unlock the compound semantic primitives for TanStack, spans,
 *   skeleton rows, drag-and-drop, and app-owned cells.
 */
export const Table = TableDispatcher as TableComponent;
Table.displayName = 'Table';
