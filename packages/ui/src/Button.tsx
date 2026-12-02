import {
  forwardRef,
  isValidElement,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { Slot } from './Slot';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'glass'
  | 'danger'
  | 'success'
  | 'link';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon';

/**
 * Either a lucide component, which we size for you, or an already-rendered node.
 *
 * A component gets `size` 16 (14 on xs). An element is rendered as given inside a
 * `display: contents` slot (`.pr-btn__icon`); only CSS sizes a bare 24x24 SVG
 * there. Children SVGs are not touched. An explicit `size={24}` looks like the
 * default: pass `className="size-6"` for 24px. A breakpoint-only class such as
 * `md:size-5` turns the default off at every width. Working ways to size it:
 * the `size` prop, `size-*`, or `w-*` with `h-*`.
 */
export type ButtonIcon = LucideIcon | ReactElement;

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Swaps the leading icon for a spinner and blocks interaction. */
  loading?: boolean;
  icon?: ButtonIcon;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  /**
   * Tone of an `outline` or `ghost` button: red or green text, and a matching
   * border on `outline`. Other variants ignore it (`danger` and `success` are
   * already filled). The label must carry the meaning; color is extra.
   */
  tone?: 'neutral' | 'danger' | 'success';
  /**
   * Where the content sits when the button is wider than its content.
   * `start` is for a full-width button used as a list row.
   */
  align?: 'center' | 'start';
  /** Disables the tactile press scale when motion would be distracting. */
  static?: boolean;
  /**
   * Render the child instead of a `<button>`, keeping the styling. This is how
   * an app plugs in its own router link — the package cannot know whether that
   * is next/link, react-router or a plain anchor.
   */
  asChild?: boolean;
  children?: ReactNode;
}

/**
 * The shared button.
 *
 * Styling lives in `styles/ui.css` as plain CSS over the `--pr-*` scale, not as
 * Tailwind classes. Consumers span Tailwind v3 and v4, and shipping utility
 * classes would force every host to scan node_modules
 * and to agree on a Tailwind major. CSS over custom properties works in both,
 * and in an app with no Tailwind at all.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon: Icon,
    iconPosition = 'left',
    fullWidth = false,
    tone = 'neutral',
    align = 'center',
    static: isStatic = false,
    asChild = false,
    disabled,
    className,
    children,
    ...rest
  },
  ref,
) {
  const classes = [
    'pr-btn',
    `pr-btn--${variant}`,
    `pr-btn--${size}`,
    tone !== 'neutral' && (variant === 'outline' || variant === 'ghost')
      ? `pr-btn--tone-${tone}`
      : null,
    align === 'start' ? 'pr-btn--align-start' : null,
    fullWidth ? 'pr-btn--block' : null,
    isStatic ? 'pr-btn--static' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const iconSize = size === 'xs' ? 14 : 16;
  // A component gets sized to match the button. An element is rendered as given
  // inside the `.pr-btn__icon` slot; the default size of a bare 24x24 SVG comes
  // from CSS on that slot.
  const renderedIcon = !Icon
    ? null
    : isValidElement(Icon)
      ? // The slot is `display: contents`, so layout is the same as with no
        // wrapper. It scopes the CSS default size to this prop only.
        <span className="pr-btn__icon">{Icon}</span>
      : (() => {
          const IconComponent = Icon as LucideIcon;
          return <IconComponent size={iconSize} aria-hidden />;
        })();

  const leading = loading ? (
    <Loader2 className="pr-btn__spinner" size={iconSize} aria-hidden />
  ) : iconPosition === 'left' ? (
    renderedIcon
  ) : null;
  const trailing = !loading && iconPosition === 'right' ? renderedIcon : null;

  if (asChild) {
    // `disabled` is not a valid attribute on an anchor, so it is expressed for
    // assistive tech instead and the pointer is blocked in CSS. `decorate` puts
    // the icon INSIDE the slotted element rather than beside it.
    return (
      <Slot
        ref={ref as Ref<unknown>}
        className={classes}
        {...rest}
        data-loading={loading ? 'true' : undefined}
        aria-busy={loading ? true : undefined}
        aria-disabled={disabled || loading ? true : undefined}
        decorate={(childChildren: ReactNode) => (
          <>
            {leading}
            {childChildren}
            {trailing}
          </>
        )}
      >
        {children}
      </Slot>
    );
  }

  const content = (
    <>
      {leading}
      {children}
      {trailing}
    </>
  );

  return (
    <button
      {...rest}
      ref={ref}
      className={classes}
      disabled={disabled || loading}
      data-loading={loading ? 'true' : undefined}
      aria-busy={loading ? true : undefined}
    >
      {content}
    </button>
  );
});
