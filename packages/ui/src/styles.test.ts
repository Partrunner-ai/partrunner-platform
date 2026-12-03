import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import postcssImport from 'postcss-import';
import tailwindcss from 'tailwindcss';
import { describe, expect, it } from 'vitest';

/** The stylesheet is a public interface that jsdom does not load. */
const css = readFileSync(join(__dirname, '../styles/ui.css'), 'utf8');
const lightCss = readFileSync(join(__dirname, '../styles/light.css'), 'utf8');
const themeCss = readFileSync(join(__dirname, '../styles/theme.css'), 'utf8');

const PUBLIC_COMPONENT_SELECTORS = [
  '.pr-btn',
  '.pr-badge',
  '.pr-card',
  '.pr-dialog__panel',
  '.pr-alert-dialog__panel',
  '.pr-sheet__panel',
  '.pr-input',
  '.pr-file-dropzone',
  '.pr-textarea',
  '.pr-choice',
  '.pr-choice-group',
  '.pr-validation-summary',
  '.pr-select__control',
  '.pr-rich-select__trigger',
  '.pr-calendar',
  '.pr-date-picker__trigger',
  '.pr-empty',
  '.pr-spinner',
  '.pr-combobox__trigger',
  '.pr-multiselect__trigger',
  '.pr-tabs__list',
  '.pr-navigation-tabs__list',
  '.pr-table__shell',
  '.pr-table__caption',
  '.pr-menu__content',
  '.pr-menu__item',
  '.pr-popover__content',
  '.pr-pagination',
  '.pr-separator',
  '.pr-skeleton',
  '.pr-tooltip',
  '.pr-page',
  '.pr-section-heading',
  '.pr-stat-grid',
  '.pr-toolbar',
  '.pr-toolbar__group',
  '.pr-search-field',
  '.pr-filter-chip',
  '.pr-filter-chip-row',
  '.pr-segmented',
  '.pr-segmented__option',
  '.pr-status-dot',
  '.pr-icon-tile',
  '.pr-avatar',
  '.pr-toolbar__spacer',
  '.pr-table-frame',
  '.pr-table-frame__body',
  '.pr-table-frame__footer',
  '.pr-table-skeleton',
  '.pr-table__scroll--bare',
  '.pr-date-range',
  '.pr-date-range__trigger',
  '.pr-date-range__content',
  '.pr-date-range__preset',
  '.pr-date-range__calendar',
  '.pr-segmented__count',
  '.pr-filter-chip__count',
  '.pr-avatar__image',
  '.pr-toast',
  '.pr-toaster',
  '.pr-table--ledger .pr-table__td',
] as const;

describe('the published cascade contract', () => {
  it('offers one ordered light-mode import for fonts, tokens, and components', () => {
    expect(lightCss).not.toContain('@import');
    expect(lightCss).not.toContain('.dark {');
    expect(lightCss.indexOf("font-family: 'Barlow'")).toBeLessThan(
      lightCss.indexOf('--pr-accent: #fdd238'),
    );
    expect(lightCss.indexOf('--pr-accent: #fdd238')).toBeLessThan(lightCss.indexOf('.pr-btn'));
  });

  it('offers one ordered adaptive import while keeping light mode as the default', () => {
    expect(themeCss).not.toContain('@import');
    expect(themeCss).toContain(':root {');
    expect(themeCss).toContain('--pr-bg: #fafbfd');
    expect(themeCss).toContain('.dark {');
    expect(themeCss).toContain('--pr-bg: #0e0e10');
    expect(themeCss.indexOf("font-family: 'Barlow'")).toBeLessThan(
      themeCss.indexOf('--pr-bg: #fafbfd'),
    );
    expect(themeCss.indexOf('--pr-bg: #fafbfd')).toBeLessThan(themeCss.indexOf('.dark {'));
    expect(themeCss.indexOf('.dark {')).toBeLessThan(themeCss.indexOf('.pr-btn'));
  });

  it('keeps every public component styled through a Tailwind v3 consumer build', async () => {
    const consumerEntry = join(__dirname, 'tailwind-v3-consumer.css');
    const result = await postcss([
      postcssImport(),
      tailwindcss({
        content: [{ raw: '<div class="px-2"></div>', extension: 'html' }],
      }),
    ]).process(
      [
        '@import "../styles/light.css";',
        '@tailwind base;',
        '@tailwind components;',
        '@tailwind utilities;',
      ].join('\n'),
      { from: consumerEntry },
    );

    const selectors = new Set<string>();
    postcss.parse(result.css).walkRules((candidate) => {
      for (const selector of candidate.selectors) selectors.add(selector);
    });

    for (const selector of PUBLIC_COMPONENT_SELECTORS) {
      expect(selectors, `missing ${selector}`).toContain(selector);
    }
    expect(result.css).toContain("font-family: 'Barlow'");
    expect(result.css).toContain('--pr-accent: #fdd238');
  });

  it('keeps the adaptive theme and every public component through a Tailwind v3 build', async () => {
    const consumerEntry = join(__dirname, 'tailwind-v3-adaptive-consumer.css');
    const result = await postcss([
      postcssImport(),
      tailwindcss({
        content: [{ raw: '<html class="dark"><div class="px-2"></div></html>', extension: 'html' }],
      }),
    ]).process(
      [
        '@import "../styles/theme.css";',
        '@tailwind base;',
        '@tailwind components;',
        '@tailwind utilities;',
      ].join('\n'),
      { from: consumerEntry },
    );

    const selectors = new Set<string>();
    postcss.parse(result.css).walkRules((candidate) => {
      for (const selector of candidate.selectors) selectors.add(selector);
    });

    for (const selector of PUBLIC_COMPONENT_SELECTORS) {
      expect(selectors, `missing ${selector}`).toContain(selector);
    }
    expect(result.css).toContain('.dark');
    expect(result.css).toContain('--pr-bg: #0e0e10');
  });

  it('does not leak unscoped element rules into a consumer', () => {
    postcss.parse(css).walkRules((candidate) => {
      if (candidate.parent?.type === 'atrule' && candidate.parent.name.endsWith('keyframes')) return;
      for (const selector of candidate.selectors) {
        expect(
          selector.includes('.pr-') || selector.includes("[class^='pr-']"),
          `unscoped selector: ${selector}`,
        ).toBe(true);
      }
    });
  });

  it('never watches every CSS property for changes', () => {
    postcss.parse(css).walkDecls(/^transition/, (declaration) => {
      expect(declaration.value, `${declaration.prop}: ${declaration.value}`).not.toMatch(
        /(^|[,\s])all([,\s]|$)/,
      );
    });
  });
});

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  const body = match?.[1];
  if (body === undefined) throw new Error(`no rule for ${selector}`);
  return body;
}

function exactRule(selector: string): string {
  let body: string | undefined;
  postcss.parse(css).walkRules((candidate) => {
    if (candidate.selector === selector) body = candidate.toString();
  });
  if (body === undefined) throw new Error(`no exact rule for ${selector}`);
  return body;
}

describe('the card header type scale', () => {
  it('contains positioned children inside the card', () => {
    expect(rule('.pr-card')).toContain('position: relative');
  });

  it('keeps the shared hierarchy stable during adoption', () => {
    expect(rule('.pr-card__title')).toContain('font-size: 16px');
    expect(rule('.pr-card__description')).toContain('font-size: 14px');
  });
});

describe('the card adoption surfaces', () => {
  it('builds glass from the glass tokens and blurs at half the chrome amount', () => {
    const glass = rule('.pr-card--glass');
    expect(glass).toContain('background: var(--pr-glass-bg)');
    expect(glass).toContain('border-color: var(--pr-glass-border)');
    expect(glass).toContain('backdrop-filter: blur(calc(var(--pr-glass-blur, 24px) / 2)) saturate(120%)');
  });

  it('uses a semantic matched border without changing the borderless tone default', () => {
    expect(exactRule('.pr-card--rose')).toContain('border-color: transparent');
    expect(exactRule('.pr-card--tone-border.pr-card--rose')).toContain(
      'border-color: var(--pr-tone-rose-border)',
    );
    expect(themeCss).toContain('--pr-tone-rose-border: rgba(225, 29, 72, 0.35)');
    expect(themeCss).toContain('--pr-tone-rose-border: rgba(251, 113, 133, 0.45)');
  });
});

describe('the stat tile trend chip', () => {
  it('keeps «+4 pp» on one line and lets the footer truncate instead', () => {
    const trend = exactRule('.pr-stat-tile__trend');
    expect(trend).toContain('white-space: nowrap');
    expect(trend).toContain('flex-shrink: 0');
  });
});

describe('the compact list variants', () => {
  it('sets the StatTile display figure in the display face from 36px', () => {
    const value = rule('.pr-stat-tile--display .pr-stat-tile__value');
    expect(value).toContain('var(--pr-font-title');
    expect(value).toContain('font-size: 36px');
    expect(value).toContain('tabular-nums');
    expect(exactRule('.pr-stat-tile--display.pr-stat-tile--rose')).toContain(
      'linear-gradient(140deg, var(--pr-surface) 0%, var(--pr-tone-rose-bg) 100%)',
    );
  });

  it('keeps a 28px compact chip on a 40px hit area and tints it by tone when active', () => {
    expect(exactRule('.pr-filter-chip--compact')).toContain('min-height: 28px');
    expect(exactRule('.pr-filter-chip--compact::before')).toContain('inset: -6px 0');
    const tinted = css.slice(
      css.indexOf(".pr-filter-chip--compact.pr-filter-chip--danger[aria-pressed='true']"),
    );
    expect(tinted).toContain('var(--pr-danger)');
    expect(css).not.toContain('.pr-filter-chip--compact.pr-filter-chip--neutral');
  });

  it('gives the compact segmented control 32px options on a 40px track with an ink pill', () => {
    expect(exactRule('.pr-segmented--compact')).toContain('padding: 4px');
    expect(exactRule('.pr-segmented--compact .pr-segmented__option')).toContain('min-height: 32px');
    expect(exactRule('.pr-segmented--compact .pr-segmented__option::before')).toContain(
      'inset: -4px 0',
    );
    const checked = exactRule(".pr-segmented--compact .pr-segmented__option[aria-checked='true']");
    expect(checked).toContain('background: var(--pr-fg)');
    expect(checked).toContain('color: var(--pr-bg)');
  });
});

describe('the StatTile button and the brand segmented option', () => {
  it('rings an active StatTile button and keeps the focus ring visible', () => {
    const ring = exactRule('.pr-stat-tile--active,\n.pr-stat-tile--active:hover');
    expect(ring).toContain('0 0 0 2px var(--pr-bg)');
    expect(ring).toContain('var(--pr-accent) 70%');
    expect(rule('button.pr-stat-tile')).toContain('text-align: start');
    expect(rule('button.pr-stat-tile:focus-visible')).toContain('var(--pr-focus-ring)');
  });

  it('takes the accent gradient, ink and shadow tokens for a checked brand option', () => {
    const brand = exactRule(".pr-segmented__option--brand[aria-checked='true'],\n.pr-segmented__option--brand[aria-checked='true']:hover:not(:disabled),\n.pr-segmented--compact .pr-segmented__option--brand[aria-checked='true']");
    expect(brand).toContain('var(--pr-accent-gradient)');
    expect(brand).toContain('color: var(--pr-accent-ink)');
    expect(brand).toContain('box-shadow: var(--pr-shadow-accent)');
  });

  it('keeps the focus ring with the accent shadow on a focused checked brand option', () => {
    const focus = exactRule(".pr-segmented__option--brand[aria-checked='true']:focus-visible,\n.pr-segmented__option--brand[aria-checked='true']:hover:not(:disabled):focus-visible,\n.pr-segmented--compact .pr-segmented__option--brand[aria-checked='true']:focus-visible");
    expect(focus).toContain('var(--pr-shadow-accent)');
    expect(focus).toContain('var(--pr-focus-ring)');
    expect(css.indexOf(".pr-segmented__option--brand[aria-checked='true']:focus-visible")).toBeGreaterThan(
      css.indexOf(".pr-segmented--compact .pr-segmented__option--brand[aria-checked='true'] {") ,
    );
  });

  it('gives the StatTile text spans block layout inside the button', () => {
    expect(exactRule('button.pr-stat-tile .pr-stat-tile__label,\nbutton.pr-stat-tile .pr-stat-tile__value,\nbutton.pr-stat-tile .pr-stat-tile__hint')).toContain('display: block');
  });
});

describe('the bare input', () => {
  it('carries the border itself, not on a wrapper', () => {
    // `.pr-field__input` is transparent and borderless by design — the composite
    // field draws the box. A bare input has no wrapper to draw it, so if these
    // declarations ever leave `.pr-input` it renders invisible.
    const bare = rule('.pr-field__control,\n.pr-input');
    expect(bare).toContain('background: var(--pr-surface)');
    expect(bare).toContain('border: 1px solid var(--pr-border)');
  });
});

describe('the primary button', () => {
  it('carries the Crystal v2 CTA sweep over the approved flat fallback', () => {
    // Since 2.0 the brand sweep IS the official primary treatment. The flat
    // accent stays as `background` underneath, so an engine that cannot paint
    // the gradient still shows the approved yellow.
    const primary = rule('.pr-btn--primary');
    expect(primary).toContain('background: var(--pr-accent)');
    expect(primary).toContain('background-image: var(--pr-accent-gradient)');
    expect(primary).toContain('box-shadow: var(--pr-shadow-accent)');
  });

  it('uses the canonical 0.96 tactile press scale and supports a static opt-out', () => {
    expect(
      rule(".pr-btn:not(.pr-btn--static):active:not(:disabled):not([aria-disabled='true'])"),
    ).toContain('transform: scale(0.96)');
  });

  it('keeps every size at a real 40px minimum interaction target', () => {
    expect(rule('.pr-btn')).toContain('min-height: 40px');
    expect(rule('.pr-btn--icon')).toContain('width: 40px');
  });
});

describe('the dropdown menu trigger', () => {
  it('keeps the package typeface on raw triggers without painting composed children', () => {
    const trigger = rule('.pr-menu__trigger--raw');
    expect(trigger).toContain('font: inherit');
    expect(trigger).toContain('font-family: var(--pr-font-body, inherit)');
    expect(css).not.toContain(':where(.pr-menu__trigger)');
  });
});

describe('the popover trigger', () => {
  /**
   * The same contract as the menu trigger, and stated separately because it was missed
   * when that one was fixed: two rules with identical bodies, one corrected. An app
   * carried a local repair for this one until now.
   */
  it('keeps the package typeface on raw triggers without painting composed children', () => {
    const trigger = rule('.pr-popover__trigger--raw');
    expect(trigger).toContain('font: inherit');
    expect(trigger).toContain('font-family: var(--pr-font-body, inherit)');
    expect(css).not.toContain(':where(.pr-popover__trigger)');
  });
});

describe('form control targets', () => {
  it('keeps compact native controls and menu actions at least 40px tall', () => {
    expect(rule('.pr-field__control--sm, .pr-input--sm')).toContain('height: 40px');
    expect(rule('.pr-select__control--sm')).toContain('height: 40px');
    expect(rule('.pr-rich-select__trigger--sm,\n.pr-rich-select__trigger--md')).toContain(
      'min-height: 40px',
    );
    expect(rule('.pr-rich-select__item')).toContain('min-height: 40px');
    expect(rule('.pr-calendar__nav,\n.pr-calendar__action')).toContain('min-height: 40px');
    expect(rule('.pr-calendar__day,\n.pr-calendar__day-placeholder')).toContain(
      'min-height: 40px',
    );
    expect(rule('.pr-date-picker__trigger--sm,\n.pr-date-picker__trigger--md')).toContain(
      'min-height: 40px',
    );
    expect(rule('.pr-combobox__clear')).toContain('width: 40px');
    expect(rule('.pr-multiselect__chip-remove')).toContain('width: 40px');
    expect(rule('.pr-combobox__option')).toContain('min-height: 40px');
    expect(rule('.pr-multiselect__option')).toContain('min-height: 40px');
    expect(rule('.pr-choice')).toContain('min-height: 40px');
    expect(rule('.pr-validation-summary__link')).toContain('min-height: 40px');
    expect(rule('.pr-menu__item')).toContain('min-height: 40px');
    expect(rule('.pr-navigation-tabs__link')).toContain('min-height: 40px');
  });

  it('keeps the list composition controls on the same 40px floor', () => {
    expect(rule('.pr-filter-chip')).toContain('min-height: 40px');
    expect(rule('.pr-segmented__option')).toContain('min-height: 40px');
    expect(rule('.pr-segmented--lg .pr-segmented__option')).toContain('min-height: 44px');
    expect(rule('.pr-date-range__trigger')).toContain('min-height: 40px');
    expect(rule('.pr-date-range__preset')).toContain('min-height: 40px');
  });

  it('keeps dialog and sheet dismiss controls at least 40px square', () => {
    expect(rule('.pr-dialog__close')).toContain('height: 40px');
    expect(rule('.pr-dialog__close')).toContain('width: 40px');
    expect(rule('.pr-sheet__close')).toContain('height: 40px');
    expect(rule('.pr-sheet__close')).toContain('width: 40px');
  });

  it('keeps the 2.0 primitives on the same 40px floor', () => {
    expect(rule('.pr-stepper__dot')).toContain('width: 40px');
    expect(rule('.pr-stepper__dot')).toContain('height: 40px');
    expect(rule('.pr-copy-field__button')).toContain('width: 40px');
    expect(rule('.pr-copy-field__button')).toContain('height: 40px');
  });
});

describe('route navigation tabs', () => {
  it('uses semantic warm tokens without a gradient or glow', () => {
    const active = rule(".pr-navigation-tabs__link[data-state='active']");
    expect(active).toContain('var(--pr-surface)');
    expect(active).toContain('var(--pr-tone-yellow-bg)');
    expect(active).not.toContain('gradient');
    expect(active).not.toContain('box-shadow');
    expect(rule('.pr-navigation-tabs__link::after')).toContain(
      'background: var(--pr-accent-strong)',
    );
  });

  it('keeps the route list horizontally scrollable on narrow screens', () => {
    expect(rule('.pr-navigation-tabs__list')).toContain('overflow-x: auto');
    expect(rule('.pr-navigation-tabs__item')).toContain('flex: 0 0 auto');
  });
});

describe('pagination', () => {
  it('keeps controls touch-sized and changing range values stable', () => {
    expect(rule('.pr-pagination__controls .pr-btn')).toContain('min-width: 40px');
    expect(rule('.pr-pagination__summary')).toContain(
      'font-variant-numeric: tabular-nums',
    );
  });

  it('uses icon-only narrow controls without removing their accessible labels', () => {
    expect(css).toContain('@media (max-width: 479px)');
    expect(rule('.pr-pagination__button-label')).toContain('display: none');
  });
});

describe('the MultiSelect filter contract', () => {
  it('uses semantic active tokens and a stable toolbar summary', () => {
    const active = rule('.pr-multiselect--filter .pr-multiselect__trigger--active');
    expect(active).toContain('background: var(--pr-tone-yellow-bg)');
    expect(active).toContain('border-color: var(--pr-tone-yellow-border)');
    expect(rule('.pr-multiselect__summary')).toContain('font-variant-numeric: tabular-nums');
  });

  it('keeps the filter menu usable when its compact trigger is narrow', () => {
    expect(rule('.pr-multiselect__menu--filter')).toContain('min-width: 192px');
  });
});

describe('modal surfaces', () => {
  it('keeps sheets token-driven and responsive without app CSS', () => {
    const sheet = rule('.pr-sheet__panel');
    expect(sheet).toContain('background: var(--pr-elevated)');
    expect(sheet).toContain('color: var(--pr-fg)');
    expect(rule(".pr-sheet__panel[data-width='lg']")).toContain('560px');
  });

  it('honors reduced-motion preferences for every animated surface', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('.pr-dialog__panel--compound,\n  .pr-sheet__panel { animation: none; }');
  });
});

describe('tabs', () => {
  it('keeps every trigger at a 40px interaction target', () => {
    expect(rule('.pr-tabs__trigger')).toContain('min-height: 40px');
  });

  it('uses semantic surfaces and an exact interruptible transition list', () => {
    expect(rule('.pr-tabs__list--default')).toContain('background: var(--pr-surface)');
    expect(rule(".pr-tabs__list--default .pr-tabs__trigger[data-state='active']")).toContain(
      'background: var(--pr-elevated)',
    );
    expect(rule('.pr-tabs__trigger')).not.toContain('transition: all');
  });

  it('turns a vertical tablist into a horizontally scrollable control on mobile', () => {
    expect(css).toContain('@media (max-width: 639px)');
    expect(css).toContain('.pr-tabs--vertical .pr-tabs__list');
    expect(css).toContain('overflow-x: auto');
    expect(css).toContain('box-shadow: inset 0 -1px 0 var(--pr-border)');
    expect(css).toContain('transform: scaleX(1)');
  });
});

describe('the table', () => {
  it('pins its sticky first column against an opaque background', () => {
    // A sticky cell with a transparent background is worse than no sticky cell:
    // the columns scrolling underneath show through the one you pinned.
    expect(rule('.pr-table--sticky-first .pr-table__td:first-child')).toContain(
      'background: var(--pr-surface)',
    );
  });

  it('gives an end-aligned column tabular figures', () => {
    // A money column that changes width as the numbers change is unreadable on a
    // dashboard that polls.
    expect(rule('.pr-table__cell--end')).toContain('font-variant-numeric: tabular-nums');
  });

  it('styles compound captions and footers entirely through semantic tokens', () => {
    expect(rule('.pr-table__scroll--compound')).toContain('background: var(--pr-surface)');
    expect(rule('.pr-table__scroll--compound')).toContain(
      'box-shadow: inset 0 0 0 1px var(--pr-border)',
    );
    expect(rule('.pr-table__caption')).toContain('color: var(--pr-fg-muted)');
    expect(rule('.pr-table__footer')).toContain('border-top: 1px solid var(--pr-border)');
    expect(rule('.pr-table__footer')).toContain('color-mix(in srgb, var(--pr-border)');
  });

  it('distinguishes selected and expanded rows without a consumer repair selector', () => {
    expect(
      rule(".pr-table__row[data-state='selected'] .pr-table__td,\n.pr-table__row[aria-expanded='true'] .pr-table__td"),
    ).toContain('background: var(--pr-tone-yellow-bg)');
    expect(
      rule(
        ".pr-table--sticky-first .pr-table__row[data-state='selected'] .pr-table__td:first-child,\n.pr-table--sticky-first .pr-table__row[aria-expanded='true'] .pr-table__td:first-child",
      ),
    ).toContain('background: var(--pr-tone-yellow-bg)');
  });
});

describe('the rich select', () => {
  it('owns its trigger, portal, and option states through semantic tokens', () => {
    expect(rule('.pr-rich-select__trigger')).toContain('background: var(--pr-surface)');
    expect(rule('.pr-rich-select__content')).toContain('background: var(--pr-elevated)');
    expect(rule('.pr-rich-select__content')).toContain('var(--pr-shadow-elevated)');
    expect(rule('.pr-rich-select__item[hidden]')).toContain('display: none');
    expect(rule('.pr-rich-select__item[data-highlighted],\n.pr-rich-select__item:hover:not([data-disabled])')).toContain(
      'background: var(--pr-surface)',
    );
  });

  it('keeps nested menu radii concentric and transitions only changed properties', () => {
    expect(rule('.pr-rich-select__content')).toContain('var(--pr-radius-md');
    expect(rule('.pr-rich-select__item')).toContain('var(--pr-radius-sm');
    expect(rule('.pr-rich-select__trigger')).toContain(
      'transition-property: border-color, box-shadow',
    );
    expect(rule('.pr-rich-select__trigger')).not.toContain('transition: all');
  });
});

describe('the calendar and date picker', () => {
  it('owns inline and portal surfaces through semantic tokens', () => {
    expect(rule('.pr-calendar')).toContain('background: var(--pr-surface)');
    expect(rule('.pr-calendar')).toContain('border: 1px solid var(--pr-border)');
    expect(rule('.pr-date-picker__trigger')).toContain('background: var(--pr-surface)');
    expect(rule('.pr-date-picker__content')).toContain('background: var(--pr-elevated)');
    expect(rule('.pr-date-picker__content')).toContain('var(--pr-shadow-elevated)');
    expect(rule('.pr-calendar[data-mode=\'single\'] .pr-calendar__day[data-selected],\n.pr-calendar__day[data-range-start],\n.pr-calendar__day[data-range-end]')).toContain(
      'background: var(--pr-accent)',
    );
  });

  it('uses concentric radii and transitions only changed properties', () => {
    expect(rule('.pr-calendar')).toContain('var(--pr-radius-lg');
    expect(rule('.pr-calendar__day,\n.pr-calendar__day-placeholder')).toContain(
      'var(--pr-radius-sm',
    );
    expect(rule('.pr-date-picker__trigger')).toContain(
      'transition-property: border-color, box-shadow',
    );
    expect(rule('.pr-calendar__day')).toContain(
      'transition-property: background-color, color, box-shadow',
    );
    expect(rule('.pr-date-picker__trigger')).not.toContain('transition: all');
  });
});

describe('the field radius', () => {
  it('keeps fields on the medium radius step', () => {
    expect(rule('.pr-field__control,\n.pr-input')).toContain('var(--pr-radius-md');
    expect(rule('.pr-select__control')).toContain('var(--pr-radius-md');
  });

  it('puts buttons on the field step and leaves chips on radius-sm', () => {
    // The Crystal v2 spec puts buttons on the same 14px step as inputs; chips
    // stay one step below.
    expect(rule('.pr-btn')).toContain('var(--pr-radius-md');
    expect(rule('.pr-multiselect__chip')).toContain('var(--pr-radius-sm');
  });

  it('keeps cards on the card step and modals on the top of the scale', () => {
    expect(rule('.pr-card')).toContain('var(--pr-radius-card');
    expect(rule('.pr-dialog__panel')).toContain('var(--pr-radius-xl');
  });
});

describe('brand typography in compact UI', () => {
  it('keeps the sub-24px card and dialog titles on Barlow, not the display face', () => {
    expect(rule('.pr-card__title')).toContain('font-family: var(--pr-font-body, inherit)');
    expect(rule('.pr-dialog__title')).toContain('font-family: var(--pr-font-body, inherit)');
  });

  it('keeps body descriptions at the 14px digital floor', () => {
    expect(rule('.pr-card__description')).toContain('font-size: 14px');
    expect(rule('.pr-dialog__description')).toContain('font-size: 14px');
    expect(rule('.pr-empty__description')).toContain('font-size: 14px');
  });
});

describe('the anchored menu surfaces', () => {
  it('stacks a menu and a popover above the select popup they open from', () => {
    // A row inside a rich-select is one of the places these open from, and that popup
    // sits at 60. Anything lower would render the menu behind the list it came from.
    expect(rule('.pr-rich-select__content')).toContain('z-index: 60');
    expect(rule('.pr-menu__content')).toContain('z-index: 62');
    expect(rule('.pr-popover__content')).toContain('z-index: 62');
    // A tooltip annotates controls inside both, so it is drawn last.
    expect(rule('.pr-tooltip')).toContain('z-index: 70');
  });

  it('owns both surfaces through the elevated token and the same containment', () => {
    for (const selector of ['.pr-menu__content', '.pr-popover__content']) {
      const surface = rule(selector);
      expect(surface, selector).toContain('background: var(--pr-elevated)');
      expect(surface, selector).toContain('color: var(--pr-fg)');
      expect(surface, selector).toContain('var(--pr-shadow-elevated)');
      expect(surface, selector).toContain('inset 0 0 0 1px var(--pr-border)');
      // Both are positioned by the shared hook and can outgrow their space.
      expect(surface, selector).toContain('overscroll-behavior: contain');
    }
  });

  it('keeps nested radii concentric and transitions only changed properties', () => {
    expect(rule('.pr-menu__content')).toContain('var(--pr-radius-md');
    expect(rule('.pr-menu__item')).toContain('var(--pr-radius-sm');
    expect(rule('.pr-menu__item')).toContain('transition-property: background-color, color');
    expect(rule('.pr-menu__item')).not.toContain('transition: all');
  });

  it('gives hover and keyboard focus one highlight, so arrowing looks like hovering', () => {
    // Two different highlights is the bug this pins: rows take real DOM focus, so a
    // separate `:focus-visible` treatment would show two active rows at once.
    expect(
      rule('.pr-menu__item:hover:not([data-disabled]),\n.pr-menu__item:focus-visible'),
    ).toContain('background: var(--pr-surface)');
  });

  it('tints a destructive row instead of putting solid-fill copy on it', () => {
    // `--pr-danger-fg` is the colour that sits *on* solid danger. Using it over a
    // tint inverts the contrast it was chosen for, so the row keeps `--pr-danger`.
    expect(rule('.pr-menu__item--destructive')).toContain('color: var(--pr-danger)');
    const active = rule(
      '.pr-menu__item--destructive:hover:not([data-disabled]),\n.pr-menu__item--destructive:focus-visible',
    );
    expect(active).toContain('color-mix(in srgb, var(--pr-danger) 14%, transparent)');
    expect(active).not.toContain('--pr-danger-fg');
  });

  it('reserves the checkbox indicator whether or not the row is ticked', () => {
    // Otherwise ticking one row shifts the labels of every row beside it.
    expect(rule('.pr-menu__indicator')).toContain('flex: 0 0 20px');
  });

  it('keeps a menu group announceable rather than collapsing it away', () => {
    // `display: contents` drops the accessibility role in several browsers, which
    // would remove the grouping the element exists to convey.
    expect(rule('.pr-menu__group')).toContain('display: block');
    expect(rule('.pr-menu__group')).not.toContain('display: contents');
  });
});

describe('the popover inset', () => {
  it('keeps padding on a modifier so a call site can opt out of it', () => {
    // These rules are unlayered, so they beat a consumer's Tailwind utility at any
    // specificity — measured: `className="p-0"` leaves the computed padding at 12px.
    // That is right for the surface itself but wrong for an inset a list panel has to
    // remove, so the inset has to be absent rather than zero. Same split as `Card`.
    expect(rule('.pr-popover__content')).not.toContain('padding:');
    expect(rule('.pr-popover__content--pad-md')).toContain('padding: 12px');
    expect(css).not.toContain('.pr-popover__content--pad-none');
  });
});

describe('the tooltip surface', () => {
  it('inverts against the page instead of sitting on elevated', () => {
    // A hint has to read as an annotation over the UI rather than as another panel of
    // it, and inverting the semantic pair is the one treatment that stays legible in
    // both modes without introducing a second value.
    const tip = rule('.pr-tooltip');
    expect(tip).toContain('background: var(--pr-fg)');
    expect(tip).toContain('color: var(--pr-bg)');
    // It must never eat the pointer events of whatever it is floating over.
    expect(tip).toContain('pointer-events: none');
  });
});

describe('the loading placeholder', () => {
  it('pulses opacity rather than sliding a gradient that needs a per-mode value', () => {
    expect(rule('.pr-skeleton')).toContain('animation: pr-skeleton-pulse');
    expect(css).not.toContain('pr-skeleton-shimmer');
  });

  it('fills with the text colour at 1.4:1 to 1.6:1 contrast, not the border colour', () => {
    // 17% of the text colour is 1.42:1 on the light surfaces; 14% is 1.43:1 on the dark page.
    const light = 'background: color-mix(in srgb, var(--pr-fg) 17%, transparent)';
    const dark = 'background: color-mix(in srgb, var(--pr-fg) 14%, transparent)';
    expect(rule('.pr-skeleton')).toContain(light);
    expect(rule(':where(.dark) .pr-skeleton')).toContain(dark);
    expect(rule('.pr-table__skeleton-cell')).toContain(light);
    expect(rule(':where(.dark) .pr-table__skeleton-cell')).toContain(dark);
    expect(rule('.pr-skeleton')).not.toContain('var(--pr-border)');
  });

  it('keeps the dark fill at the specificity of the base rule so an app fill wins', () => {
    expect(css).not.toContain('.dark .pr-skeleton {');
    expect(css).not.toContain('.dark .pr-table__skeleton-cell {');
    expect(css.indexOf(':where(.dark) .pr-skeleton {')).toBeGreaterThan(
      css.indexOf('.pr-skeleton {'),
    );
  });

  function reducedMotionSkeletonBlock(): postcss.AtRule {
    let found: postcss.AtRule | undefined;
    const start = css.indexOf('.pr-skeleton__group');
    postcss.parse(css).walkAtRules('media', (at) => {
      if (
        found === undefined &&
        at.params === '(prefers-reduced-motion: reduce)' &&
        (at.source?.start?.offset ?? 0) > start
      ) {
        found = at;
      }
    });
    if (found === undefined) throw new Error('no reduced-motion block after the skeleton');
    return found;
  }

  function reducedMotionSkeletonRule(): string {
    let body: string | undefined;
    reducedMotionSkeletonBlock().walkRules((candidate) => {
      if (candidate.selector === '.pr-skeleton') body = candidate.toString();
    });
    if (body === undefined) throw new Error('no .pr-skeleton rule in the reduced-motion block');
    return body;
  }

  it('keeps at least 1.3:1 contrast under reduced motion', () => {
    expect(reducedMotionSkeletonRule()).toContain('opacity: 0.9');
  });

  it('stops animating under reduced motion instead of pulsing forever', () => {
    // A placeholder that never resolves is a permanent animation on a page a user
    // may be stuck on, which is exactly what the preference is for.
    expect(reducedMotionSkeletonRule()).toContain('animation: none');
  });
});

describe('the separator', () => {
  it('stretches vertically to its neighbours rather than declaring a height', () => {
    // Every use of it is a divider between toolbar controls, so the rule should be as
    // tall as whatever sits beside it, not as tall as a number chosen here.
    const vertical = rule('.pr-separator--vertical');
    expect(vertical).toContain('align-self: stretch');
    expect(vertical).toContain('width: 1px');
    expect(rule('.pr-separator--horizontal')).toContain('height: 1px');
    expect(rule('.pr-separator')).toContain('background: var(--pr-border)');
  });
});

describe('field states: warning, read-only, affix, resize', () => {
  it('uses the warning token for the border and a tone ink for the text', () => {
    expect(exactRule('.pr-field--warning .pr-field__control')).toContain('border-color: var(--pr-warning)');
    expect(exactRule('.pr-field--warning .pr-select__control')).toContain('border-color: var(--pr-warning)');
    expect(exactRule('.pr-field--warning .pr-textarea')).toContain('border-color: var(--pr-warning)');
    expect(exactRule('.pr-field__message--warning')).toContain(
      'color: color-mix(in srgb, var(--pr-warning) 75%, var(--pr-fg))',
    );
  });

  it('tints a read-only field without dimming the text', () => {
    for (const selector of ['.pr-input--readonly', '.pr-field__control--readonly', '.pr-textarea--readonly']) {
      const body = exactRule(selector);
      expect(body).toContain('background: color-mix(in srgb, var(--pr-border) 40%, var(--pr-surface))');
      expect(body).toContain('cursor: default');
      expect(body).not.toContain('opacity');
    }
  });

  it('draws the affix box and the textarea resize none', () => {
    const affix = exactRule('.pr-field__control--affix-box .pr-field__affix');
    expect(affix).toContain('align-self: stretch');
    expect(affix).toContain('color: var(--pr-fg-muted)');
    expect(exactRule('.pr-textarea--resize-none')).toContain('resize: none');
  });
});

describe('the pinned table header', () => {
  const stickyHeaderRules = css.slice(css.indexOf('.pr-table--sticky-header'));

  it('paints an opaque background, or the rows show through as they pass under', () => {
    // `position: sticky` alone leaves the header transparent, so scrolled rows render
    // straight through it. The token is read explicitly rather than inherited because
    // a `bare` table sits on the page with no surface of its own to inherit.
    expect(stickyHeaderRules).toMatch(/background:\s*var\(--pr-surface\)/);
  });

  it('draws its bottom edge with a shadow, not a border', () => {
    // `border-collapse: collapse` hands cell borders to the table grid, which scrolls
    // away with the body — the sticky header would lose its edge on scroll. A shadow
    // is painted by the cell, so it travels with it.
    expect(stickyHeaderRules).toMatch(/box-shadow:\s*inset 0 -1px 0 var\(--pr-border\)/);
  });

  it('caps the scroll region so the body scrolls under the header', () => {
    expect(css).toMatch(/\.pr-table__scroll--capped\s*\{[^}]*overflow-y:\s*auto/);
  });

  it('orders the capped rule after the compound one that hides vertical overflow', () => {
    // `.pr-table__scroll--compound` sets `overflow-y: hidden`. Same specificity, so
    // source order is the only thing making a capped compound table scroll at all.
    expect(css.indexOf('.pr-table__scroll--capped')).toBeGreaterThan(
      css.indexOf('.pr-table__scroll--compound'),
    );
  });
});

describe('Button element icon default size', () => {
  it('scopes a low specificity rule to the icon slot', () => {
    expect(css).toContain('.pr-btn__icon {\n  display: contents;\n}');
    expect(css).toContain(
      ".pr-btn__icon > :where(svg[width='24'][height='24']:not([class*='size-']):not([class*=' w-']):not([class*=' h-']):not([class^='w-']):not([class^='h-']):not([class*=':w-']):not([class*=':h-'])) {\n  width: var(--pr-btn-icon-size);\n  height: var(--pr-btn-icon-size);",
    );
    expect(css).not.toContain('.pr-btn > svg');
  });
});

describe('Button tone and alignment, and the SegmentedControl active mark', () => {
  it('colours outline and ghost by tone, with the plain token on the outline border', () => {
    const danger = exactRule('.pr-btn--outline.pr-btn--tone-danger');
    expect(danger).toContain('border-color: var(--pr-danger)');
    expect(danger).toContain('color: color-mix(in srgb, var(--pr-danger) 75%, var(--pr-fg))');
    const success = exactRule('.pr-btn--outline.pr-btn--tone-success');
    expect(success).toContain('border-color: var(--pr-success)');
    expect(exactRule('.pr-btn--ghost.pr-btn--tone-danger')).not.toContain('border-color');
    expect(exactRule('.pr-btn--ghost.pr-btn--tone-success')).toContain('var(--pr-success) 75%');
  });

  it('aligns a start button to the start edge', () => {
    const start = exactRule('.pr-btn--align-start');
    expect(start).toContain('justify-content: flex-start');
    expect(start).toContain('text-align: start');
  });

  it('does not size an icon inside a button, so an app size class can win', () => {
    expect(css).not.toMatch(/\.pr-btn\s+svg/);
  });

  it('aligns an Input to the end with tabular figures, only on the modifier', () => {
    const end = exactRule('.pr-input.pr-input--align-end,\n.pr-field__input.pr-input--align-end');
    expect(end).toContain('text-align: end');
    expect(end).toContain('font-variant-numeric: tabular-nums');
    expect(rule('.pr-input')).not.toContain('text-align');
    expect(rule('.pr-field__input')).not.toContain('text-align');
  });

  it('keeps the TableEmpty padding in compact and ledger, and puts the DataTable empty block at the visible width', () => {
    const cell = exactRule('.pr-table .pr-table__td.pr-table__empty');
    expect(cell).toContain('padding: 0');
    expect(cell).toContain('height: auto');
    const block = rule('.pr-table__empty-block');
    expect(block).toContain('position: sticky');
    expect(block).toContain('inset-inline-start: 0');
    expect(block).toContain('width: 100%');
  });

  it('rings the checked md and lg option and keeps compact and brand as they are', () => {
    const checked = exactRule(".pr-segmented__option[aria-checked='true']");
    expect(css).toMatch(/\.pr-segmented__option \{[^}]*font-weight: 600;/);
    expect(checked).not.toContain('font-weight');
    expect(checked).toContain('var(--pr-shadow-sm)');
    expect(checked).toContain(
      'inset 0 0 0 1px color-mix(in srgb, var(--pr-fg) 55%, transparent)',
    );
    expect(
      exactRule(".pr-segmented--compact .pr-segmented__option[aria-checked='true']"),
    ).toContain('box-shadow: var(--pr-shadow-sm)');
  });
});

describe('a bleeding card body', () => {
  it('cancels exactly the card padding, read from a variable', () => {
    // Hardcoding 16px would be silently wrong on `sm` (12px) and `lg` (24px), so the
    // amount is published as --pr-card-pad and cancelled by reference.
    expect(css).toMatch(/\.pr-card--pad-sm \{ --pr-card-pad: 12px;/);
    expect(css).toMatch(/\.pr-card--pad-lg \{ --pr-card-pad: 24px;/);
    expect(css).toMatch(
      /\.pr-card__content--bleed \{[^}]*margin-inline:\s*calc\(-1 \* var\(--pr-card-pad, 0px\)\)/,
    );
  });

  it('falls back to zero, so bleeding an unpadded card is a no-op', () => {
    // With `padding="none"` no --pr-card-pad is set. Without the fallback the calc
    // would be invalid and the declaration dropped — or worse, resolve against an
    // inherited value and pull the body outside the card.
    const rule = css.slice(css.indexOf('.pr-card__content--bleed'));
    expect(rule).toContain('var(--pr-card-pad, 0px)');
  });

  it('clips the card, so a bled table cannot overhang the border radius', () => {
    expect(css).toMatch(/\.pr-card:has\(> \.pr-card__content--bleed\) \{ overflow: hidden; \}/);
  });
});

describe('the spinner tone', () => {
  it('keeps the base free of any colour declaration', () => {
    // `tone="inherit"` emits no class, so the base must not override a caller's
    // colour utility.
    const base = /\.pr-spinner \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(base).not.toMatch(/(^|[;\s])color\s*:/);
  });

  it('puts the muted colour on its own modifier', () => {
    expect(css).toMatch(/\.pr-spinner--muted \{[^}]*color:\s*var\(--pr-fg-muted\)/);
  });
});

describe('the file dropzone', () => {
  it('owns a warm token-driven surface without a gradient or glow', () => {
    const surface = rule('.pr-file-dropzone');
    expect(surface).toContain('background: var(--pr-surface)');
    expect(surface).toContain('border: 1px dashed var(--pr-border-strong)');
    expect(surface).toContain('border-radius: var(--pr-radius-lg)');
    expect(surface).not.toContain('gradient');
    expect(surface).not.toMatch(/(^|\n)\s*box-shadow\s*:/);

    const active = rule(".pr-file-dropzone[data-state='drag-active']");
    expect(active).toContain('background: var(--pr-tone-yellow-bg)');
    expect(active).toContain('border-color: var(--pr-tone-yellow-border)');
  });

  it('keeps the native input over the complete 40px-plus target', () => {
    const input = rule('.pr-file-dropzone__input');
    expect(input).toContain('position: absolute');
    expect(input).toContain('inset: 0');
    expect(input).toContain('opacity: 0');
    expect(rule('.pr-file-dropzone')).toContain('min-height: 160px');
  });

  it('shows native keyboard focus and semantic invalid and disabled states', () => {
    expect(rule('.pr-file-dropzone:has(.pr-file-dropzone__input:focus-visible)')).toContain(
      'box-shadow: var(--pr-focus-ring)',
    );
    expect(rule(".pr-file-dropzone[data-state='invalid']")).toContain(
      'border-color: var(--pr-danger)',
    );
    expect(rule(".pr-file-dropzone[data-state='disabled']")).toContain('cursor: not-allowed');
  });

  it('transitions only the surface properties it changes', () => {
    const surface = rule('.pr-file-dropzone');
    expect(surface).toContain('transition:');
    expect(surface).not.toContain('transition: all');
  });
});

describe('the list composition set', () => {
  it('lifts the checked segment onto the surface and keeps the track a quiet mix', () => {
    const track = rule('.pr-segmented');
    expect(track).toContain('background: color-mix(in srgb, var(--pr-fg) 6%, transparent)');
    // Flush with the row: the option is the whole height, so the control lines up
    // with the 40px inputs and filter triggers beside it.
    expect(track).toContain('padding: 0');
    expect(track).toContain('gap: 0');
    expect(rule('.pr-segmented__option')).toContain('border-radius: var(--pr-radius-md, 0.75rem)');
    const checked = rule(".pr-segmented__option[aria-checked='true']");
    expect(checked).toContain('background: var(--pr-surface)');
    expect(checked).toContain('border-color: var(--pr-border)');
    expect(checked).toContain('box-shadow:');
    expect(rule('.pr-segmented__option')).not.toContain('transition: all');
  });

  it('inverts the active chip against the page and counts in tabular figures', () => {
    const active = rule(".pr-filter-chip[aria-pressed='true']");
    expect(active).toContain('background: var(--pr-fg)');
    expect(active).toContain('color: var(--pr-bg)');
    const pressedHover = rule(".pr-filter-chip[aria-pressed='true']:hover:not(:disabled)");
    expect(pressedHover).toContain('color: var(--pr-bg)');
    expect(pressedHover).toContain('border-color: var(--pr-fg)');
    expect(rule('.pr-filter-chip__count')).toContain('font-variant-numeric: tabular-nums');
    expect(rule('.pr-filter-chip')).toContain('var(--pr-radius-md');
  });

  it('shares the filter trigger box and active tint with the MultiSelect filter', () => {
    const trigger = rule('.pr-date-range__trigger');
    expect(trigger).toContain('min-height: 40px');
    expect(trigger).toContain('background: var(--pr-surface)');
    expect(trigger).toContain('var(--pr-radius-md');
    expect(trigger).toContain('transition-property: border-color, box-shadow, background-color');
    const active = rule('.pr-date-range__trigger--active');
    expect(active).toContain('background: var(--pr-tone-yellow-bg)');
    expect(active).toContain('border-color: var(--pr-tone-yellow-border)');
    expect(rule('.pr-date-range__calendar')).toContain('box-shadow: none');
    expect(rule('.pr-date-range__preset:disabled')).toContain('cursor: not-allowed');
  });

  it('resolves dot, tile and avatar colours from the same tone tokens as Badge', () => {
    expect(rule('.pr-status-dot--rose')).toContain('background: var(--pr-tone-rose-fg)');
    expect(rule('.pr-status-dot--danger')).toContain('background: var(--pr-danger)');
    expect(rule('.pr-icon-tile--green')).toContain('background: var(--pr-tone-green-bg)');
    expect(rule('.pr-icon-tile--green')).toContain('color: var(--pr-tone-green-fg)');
    expect(rule('.pr-icon-tile--warning')).toContain(
      'color-mix(in srgb, var(--pr-warning) 14%, transparent)',
    );
    expect(rule('.pr-avatar--purple')).toContain('background: var(--pr-tone-purple-bg)');
    expect(rule('.pr-avatar--purple')).toContain('color: var(--pr-tone-purple-fg)');
  });

  it('keeps the table frame a clipping card whose inner table drops its own surface', () => {
    expect(rule('.pr-card.pr-table-frame')).toContain('overflow: clip');
    expect(rule('.pr-table-frame .pr-table__shell')).toContain('border: 0');
    expect(rule('.pr-table-frame .pr-table__scroll--compound')).toContain('box-shadow: none');
    expect(rule('.pr-table__scroll--bare')).toContain('box-shadow: none');
    expect(css.indexOf('.pr-table__scroll--bare')).toBeGreaterThan(
      css.indexOf('.pr-table__scroll--compound {'),
    );
    const footer = rule('.pr-table-frame__footer');
    expect(footer).toContain('margin-inline: calc(-1 * var(--pr-card-pad, 0px))');
    expect(footer).toContain('border-top: 1px solid var(--pr-border)');
  });

  it('keeps the page and section rhythm on the Crystal steps', () => {
    expect(rule('.pr-page')).toContain('gap: 24px');
    // The page gap is the rhythm; a header directly inside drops its own margin.
    expect(rule('.pr-page > .pr-page-header')).toContain('margin-block-end: 0');
    expect(rule('.pr-page-header')).toContain('margin-block-end: 24px');
    expect(rule('.pr-page')).toContain('max-width: 1280px');
    expect(rule('.pr-page--narrow')).toContain('max-width: 768px');
    expect(rule('.pr-section-heading__title')).toContain('font-size: 18px');
    expect(rule('.pr-section-heading__title')).toContain(
      'font-family: var(--pr-font-body, inherit)',
    );
    expect(rule('.pr-stat-grid--cols-4')).toContain('repeat(4, minmax(0, 1fr))');
  });

  it('puts the search width on the field wrapper, not the input', () => {
    expect(rule('.pr-search-field')).toContain('width: 100%');
    expect(rule('.pr-search-field:not(.pr-search-field--block)')).toContain('width: 16rem');
    expect(css).not.toMatch(/\.pr-search-field[^{]*\{[^}]*\.pr-field__input/);
  });
});

describe('the second Ventas gaps round', () => {
  it('sizes the IconButton icon from a variable that defaults to 18px', () => {
    const icon = exactRule('.pr-icon-btn svg');
    expect(icon).toContain('width: var(--pr-icon-btn-icon-size, 18px)');
    expect(icon).toContain('height: var(--pr-icon-btn-icon-size, 18px)');
  });

  it('draws the invalid FilterChipRow ring as an outline in the error colour', () => {
    const ring = exactRule('.pr-filter-chip-row--invalid');
    expect(ring).toContain('outline: 1px solid var(--pr-danger)');
    expect(ring).toContain('outline-offset');
  });

  it('paints a subtle TableRow as the foreground at 5% over the surface, with hover and selected winning', () => {
    const subtle = exactRule(
      `.pr-table__row--subtle .pr-table__td,
.pr-table--sticky-first .pr-table__row--subtle .pr-table__td:first-child`,
    );
    expect(subtle).toContain('background: color-mix(in srgb, var(--pr-fg) 5%, var(--pr-surface))');
  });

  it('truncates a StatTile label on one line, like the display variant', () => {
    const label = exactRule(`.pr-stat-tile--display .pr-stat-tile__label,
.pr-stat-tile--truncate-label .pr-stat-tile__label`);
    expect(label).toContain('text-overflow: ellipsis');
    expect(label).toContain('white-space: nowrap');
  });

  it('pulls a TableFrame body with no header over the card top padding', () => {
    expect(exactRule('.pr-table-frame--no-header > .pr-table-frame__body')).toContain(
      'margin-top: calc(-1 * var(--pr-card-pad, 0px))',
    );
  });
});

describe('the empty table row', () => {
  it('lets the empty state own the cell padding', () => {
    expect(exactRule('.pr-table .pr-table__td.pr-table__empty')).toContain('padding: 0');
  });
});

/** The body of `selector` inside the `@media` whose params are `media`. */
function mediaRule(media: string, selector: string): string {
  let body: string | undefined;
  postcss.parse(css).walkAtRules('media', (atRule) => {
    if (atRule.params !== media) return;
    atRule.walkRules((candidate) => {
      if (candidate.selector === selector) body = candidate.toString();
    });
  });
  if (body === undefined) throw new Error(`no ${selector} in @media ${media}`);
  return body;
}

describe('Tabs brand and compact, FileDropzone compact, Notice actions', () => {
  it('gives the active brand tab the brand SegmentedControl treatment and a visible focus ring', () => {
    const active = exactRule(".pr-tabs__list--brand .pr-tabs__trigger[data-state='active']");
    expect(active).toContain('background: var(--pr-accent)');
    expect(active).toContain('background-image: var(--pr-accent-gradient)');
    expect(active).toContain('color: var(--pr-accent-ink)');
    expect(active).toContain('box-shadow: var(--pr-shadow-accent)');
    expect(
      exactRule(".pr-tabs__list--brand .pr-tabs__trigger[data-state='active']:focus-visible"),
    ).toContain('0 0 0 2px var(--pr-surface), 0 0 0 4px var(--pr-fg)');
    expect(exactRule('.pr-tabs__list--brand')).toContain('inset 0 0 0 1px var(--pr-border)');
  });

  it('keeps a compact pill track at 40px with 32px tabs and a 40px hit area, and leaves line alone', () => {
    expect(exactRule('.pr-tabs__list--compact:not(.pr-tabs__list--line)')).toContain(
      'min-height: 40px',
    );
    const trigger = exactRule('.pr-tabs__list--compact:not(.pr-tabs__list--line) .pr-tabs__trigger');
    expect(trigger).toContain('min-height: 32px');
    expect(trigger).toContain('font-size: 12px');
    expect(
      exactRule('.pr-tabs__list--compact:not(.pr-tabs__list--line) .pr-tabs__trigger::before'),
    ).toContain('inset: -4px 0');
  });

  it('sizes a bare trigger icon from a variable at (0,1,0), only in brand and compact lists', () => {
    expect(exactRule('.pr-tabs__list--brand')).toContain('--pr-tabs-icon-size: 16px');
    const scope = ':where(.pr-tabs__list--brand, .pr-tabs__list--compact:not(.pr-tabs__list--line))';
    expect(css).toContain(`${scope} .pr-tabs__trigger > :where(svg[width='24'][height='24']:not([class*='size-'])`);
    expect(exactRule(`${scope} .pr-tabs__trigger > svg`)).toContain('flex: none');
  });

  it('adds a subtle ledger row rule after the stripe, before hover and selected', () => {
    const subtle = '.pr-table--ledger tbody > .pr-table__row.pr-table__row--subtle > .pr-table__td';
    expect(exactRule(subtle)).toContain('color-mix(in srgb, var(--pr-fg) 5%, var(--pr-surface))');
    const at = (needle: string) => css.indexOf(needle);
    expect(at(subtle)).toBeGreaterThan(at('.pr-table--ledger tbody > .pr-table__row:nth-child(even) > .pr-table__td'));
    expect(at(subtle)).toBeLessThan(at(".pr-table--ledger tbody > .pr-table__row[data-state='selected'] > .pr-table__td,"));
  });

  it('contains the truncated StatTile label only, not the display variant', () => {
    expect(exactRule('.pr-stat-tile--truncate-label .pr-stat-tile__label')).toContain('contain: inline-size');
    expect(exactRule(`.pr-stat-tile--display .pr-stat-tile__label,
.pr-stat-tile--truncate-label .pr-stat-tile__label`)).not.toContain('contain');
  });

  it('keeps the md FileDropzone and lays compact out as a 96px row', () => {
    const md = rule('.pr-file-dropzone');
    expect(md).toContain('min-height: 160px');
    expect(md).toContain('padding: 24px');
    expect(exactRule('.pr-file-dropzone__text')).toContain('display: contents');
    const compact = rule('.pr-file-dropzone--compact');
    expect(compact).toContain('min-height: 96px');
    expect(compact).toContain('padding: 16px');
    expect(exactRule('.pr-file-dropzone--compact .pr-file-dropzone__content')).toContain(
      'flex-direction: row',
    );
    expect(mediaRule('(max-width: 480px)', '.pr-file-dropzone--compact')).toContain(
      'padding: 12px',
    );
  });

  it('centres Notice actions on the first line only on a wide screen', () => {
    const actions = mediaRule('(min-width: 640px)', '.pr-notice__actions');
    expect(actions).toContain('min-height: 40px');
    expect(actions).toContain('margin-block: calc((1.45em - 40px) / 2)');
    const withActions = mediaRule('(min-width: 640px)', '.pr-notice--has-actions');
    expect(withActions).toContain('row-gap: 10px');
    expect(withActions).toContain('padding-block: 14px');
    expect(
      mediaRule('(min-width: 640px)', '.pr-notice--sm.pr-notice--has-actions'),
    ).toContain('padding-block: 12px');
    expect(rule('.pr-notice')).toContain('align-items: flex-start');
  });
});
