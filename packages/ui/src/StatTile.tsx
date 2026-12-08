import { forwardRef, isValidElement, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import { TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { withIconDefaults } from './iconElement';
import { Sparkline } from './Sparkline';

export type StatTone =
  | 'yellow'
  | 'amber'
  | 'blue'
  | 'purple'
  | 'green'
  | 'rose'
  | 'neutral'
  | 'inverse';

/**
 * `default` is the 24–28px bold figure. `display` sets the figure in the
 * display face (Bebas Neue) at 36–40px and gives a toned tile the
 * `Card gradient` wash instead of the flat one.
 */
export type StatTileVariant = 'default' | 'display';

export interface StatTileProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> {
  /** Small uppercase label above the value. */
  label: ReactNode;
  /** The metric itself. Rendered display-tracked and large. */
  value: ReactNode;
  /** Muted line under the value. */
  hint?: ReactNode;
  /** Optional lucide icon in a tone-matched chip. */
  icon?: LucideIcon;
  /**
   * Tone palette for the card wash and the icon chip. `inverse` is an ink tile: the figure
   * in brand yellow and the label in white at 50%, for the one figure a page leads with.
   */
  tone?: StatTone;
  /**
   * Keeps the label on one line and ends it with an ellipsis. When `label` is a
   * string it is also the `title` of the label, so the full text stays reachable.
   * The label does not contribute to the tile's width, so use it in a `StatTileGrid` or a
   * sized parent. Default false; the `display` variant always truncates.
   */
  truncateLabel?: boolean;
  /** Figure style. Default `'default'`; `'display'` is the large Bebas figure. */
  variant?: StatTileVariant;
  /**
   * Trend percentage, already rounded. `null`/`undefined` hides the chip.
   * Positive renders green with a leading `+`, negative renders rose.
   */
  trendValue?: number | null;
  /**
   * Text after the trend number. Default `'%'`. Use `' pp'` for a change in
   * percentage points.
   */
  trendUnit?: string;
  /** A short series (oldest first) drawn as a sparkline. Fewer than two points draws nothing. */
  trendData?: number[];
  /**
   * With `trendData`: draw the line behind the content at low opacity instead of inline
   * under the value. Default false.
   */
  trendAsBackground?: boolean;
  /**
   * Footer area for secondary metrics, right-aligned and truncated. It must
   * not hold interactive elements when `onSelect` is set, because the tile is
   * then a button.
   */
  footer?: ReactNode;
  /**
   * Makes the tile a button (`<button type="button" aria-pressed>`) that calls
   * this on click, for a tile that picks a view or a filter. Without it the
   * tile stays a plain `div`. Replaces the DOM `select` event handler, which a
   * tile never needed.
   */
  onSelect?: () => void;
  /** With `onSelect`: the tile is the current choice. Sets `aria-pressed` and an accent ring. */
  active?: boolean;
}

/**
 * Compact stat tile — the standard KPI block for dashboards.
 *
 * Colours ride the shared `--pr-tone-*` pairs, so a toned tile, the chip
 * inside it and a Badge with the same tone all land on the same colour in
 * both themes. The tone wash is a mix of the tone into the current surface,
 * which keeps the tile on the semantic surface instead of a fixed white.
 *
 * The trend chip is the one deliberate exception: its 11px text needs AA,
 * and the light-theme tone foregrounds sit around 3.3:1. It keeps an opaque
 * emerald/rose pair in light theme and switches to the tone tokens under
 * `.dark`, where the surrounding card darkens with the theme.
 */
export const StatTile = forwardRef<HTMLDivElement, StatTileProps>(function StatTile(
  { icon: Icon, ...rest },
  ref,
) {
  return renderStatTile(
    { ...rest, icon: Icon ? <Icon aria-hidden strokeWidth={2.25} /> : null },
    ref,
  );
});

/**
 * `StatTile` props with the icon as an element. The server entry exports this
 * shape; the client `StatTile` converts its component to an element first.
 */
export interface StatTileMarkupProps extends Omit<StatTileProps, 'icon'> {
  /** An icon element, for example `<Truck />`. */
  icon?: ReactNode;
}

/**
 * The one copy of the tile markup. A plain function, not a component, so the
 * client `StatTile` (with a ref) and the server `StatTile` (without hooks or
 * refs) render the same elements and the same classes.
 *
 * @internal Not exported from the package entries.
 */
export function renderStatTile(
  { label, value, hint, icon, tone = 'neutral', variant = 'default', truncateLabel = false, trendValue, trendUnit = '%', trendData, trendAsBackground = false, footer, onSelect, active = false, className, ...rest }: StatTileMarkupProps,
  ref?: Ref<HTMLDivElement>,
) {
  const showTrend = typeof trendValue === 'number' && Number.isFinite(trendValue);
  const trendUp = showTrend && trendValue >= 0;
  const TrendIcon = trendUp ? TrendingUp : TrendingDown;
  const iconNode = withIconDefaults(icon, { 'aria-hidden': true, strokeWidth: 2.25 });

  const showSpark = Array.isArray(trendData) && trendData.filter(Number.isFinite).length >= 2;
  const interactive = typeof onSelect === 'function';
  const rootClassName = [
    'pr-stat-tile',
    `pr-stat-tile--${tone}`,
    variant === 'display' ? 'pr-stat-tile--display' : null,
    truncateLabel ? 'pr-stat-tile--truncate-label' : null,
    showSpark && trendAsBackground ? 'pr-stat-tile--spark-bg' : null,
    interactive ? 'pr-stat-tile--button' : null,
    interactive && active ? 'pr-stat-tile--active' : null,
    className,
  ].filter(Boolean).join(' ');

  // A button may hold phrasing content only, so button mode uses spans.
  const Block = interactive ? 'span' : 'div';
  const Text = interactive ? 'span' : 'p';

  const spark = showSpark ? (
    <Block className={trendAsBackground ? 'pr-stat-tile__spark pr-stat-tile__spark--bg' : 'pr-stat-tile__spark'}>
      <Sparkline data={trendData!} width={trendAsBackground ? 240 : 96} height={trendAsBackground ? 64 : 24} />
    </Block>
  ) : null;

  const content = (
    <>
      {trendAsBackground ? spark : null}
      <Block className="pr-stat-tile__body">
        <Block className="pr-stat-tile__main">
          <Text
            className="pr-stat-tile__label"
            title={truncateLabel && typeof label === 'string' ? label : undefined}
          >
            {label}
          </Text>
          <Text className="pr-stat-tile__value">{value}</Text>
          {hint != null ? <Text className="pr-stat-tile__hint">{hint}</Text> : null}
          {trendAsBackground ? null : spark}
        </Block>
        {isValidElement(iconNode) ? (
          <Block className="pr-stat-tile__icon">{iconNode}</Block>
        ) : null}
      </Block>
      {showTrend || footer != null ? (
        <Block className="pr-stat-tile__meta">
          {showTrend ? (
            <span
              className={[
                'pr-stat-tile__trend',
                trendUp ? 'pr-stat-tile__trend--up' : 'pr-stat-tile__trend--down',
              ].join(' ')}
            >
              <TrendIcon aria-hidden strokeWidth={2.5} />
              {trendUp ? '+' : ''}
              {trendValue}
              {trendUnit}
            </span>
          ) : (
            <span />
          )}
          {footer != null ? <Block className="pr-stat-tile__footer">{footer}</Block> : null}
        </Block>
      ) : null}
    </>
  );

  if (interactive) {
    const { onClick, ...buttonRest } = rest as HTMLAttributes<HTMLButtonElement>;
    // A real button for a tile that picks a view. The props and ref are the
    // div's: both are `HTMLElement`s, and only the handler element generic differs.
    return (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        {...buttonRest}
        type="button"
        aria-pressed={active}
        onClick={(event) => {
          onClick?.(event);
          onSelect();
        }}
        className={rootClassName}
      >
        {content}
      </button>
    );
  }

  return (
    <div ref={ref} {...rest} className={rootClassName}>
      {content}
    </div>
  );
}
