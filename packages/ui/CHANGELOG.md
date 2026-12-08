# @partrunner-ai/ui

## 2.13.0

### Minor Changes

- Optional props from the lot 5 gaps. An app that does not pass them renders the same as in 2.12.
  Table: sortable columns. Column `sortable`, `sortDefaultDir` (default `asc`) and `headerTooltip`; table `sort`
  (`{ key, dir }`) and `onSortChange`. The table is controlled and never sorts rows: the app sorts from `sort`. A click
  cycles the default direction, the opposite, then `null`; the `th` carries `aria-sort`. `onRetry` adds a "Reintentar"
  button to the `error` state. `TableSortHead` (with `nextTableSort`) is the same header cell for custom table bodies.
  StatTile: `tone="inverse"` (ink tile, brand yellow figure, white 50% label), `trendData` (a `Sparkline` under the
  value) and `trendAsBackground` (the line behind the content at low opacity). `Sparkline` is exported.
  NavigationTabs: item `matches` (extra route prefixes that mark the tab current) and `badgeTone` (`default` or `alert`).
  Tabs: the active tab scrolls into view in a narrow track, with the code `NavigationTabs` already used.

## 2.12.0

### Minor Changes

- Optional props from the lot 4 gaps. An app that does not pass them renders the same as in 2.11.
  Dialog: `size` also takes `3xl` (1220px) and `5xl` (1480px); the default stays `md` (520px). `zIndex` sets the lowest stack level of
  the dialog (also `DialogLayer zIndex`, an inline style on the layer root); a dialog opened over another is still raised 20 above its parent,
  so `zIndex` never puts it below. Focus goes to the dialog on top and Escape closes only that one. The sizes are the package scale, not the
  Tailwind `max-w-*` rem widths of an app modal. PageHeader: `density="compact"` (12px under the header, the eyebrow chip inline before a 24px
  title, a 12px subtitle under 640px); the eyebrow chip already took any node. Avatar: `referrerPolicy` (passed to the photo, not set by default)
  and `colorSeed` (picks the tint instead of `name`; `tone` still wins). ProgressBar: `tone` (`default`, `danger`, `warning`, `success`) and `max`
  (default 100; `aria-valuemax`, `aria-valuenow` and the fill follow it; an invalid `max` falls back to 100; a non-default `tone` replaces the
  automatic green at 100%). Disclosure: `headerAction`, a slot at the end of the header, beside the toggle button and not inside it, so a
  click on it does not open or close the panel (without it, the markup is unchanged).

## 2.11.0

### Minor Changes

- Ventas gaps. Button: `tone` (danger, success) for outline and ghost, `align="start"`, and a CSS default size (16px, 14px on xs) only for
  a bare 24x24 SVG passed as the `icon` element (wrapped in a `display: contents` slot, specificity (0,1,0)); SVG children
  are not touched, also inside `asChild` (`<Button asChild icon={<Plus />}>` gets the slot and the default), nor are Toast actions. Element icons now
  sit inside `span.pr-btn__icon`, so a direct-child selector (`[&>svg]:…`, `.pr-btn > svg`, a test query `button > svg`) no longer matches
  them: use a descendant selector (`[&_svg]`). Size it with the `size` prop, `size-*` or `w-*`/`h-*`; `md:size-5` alone turns the
  default off at every width. An explicit `size={24}` looks like the default, so use `className="size-6"` for 24px. Input, Select, Textarea: `warning` (amber, no alert), a
  read-only look driven by `readOnly`, Input `affix="box"`, Textarea `resize="none"`, Input `align="end"` (right-aligned tabular figures for amounts). SegmentedControl: clearer active option for
  md and lg, `onReselect`. Table: `stickyHeader` for an app-owned scroll box, `TableEmpty`, and an empty DataTable keeps its
  headers. FileDropzone: Spanish default text and a reason per rejected file. Dialog: the default first focus skips fields
  inside `.sr-only` or `.pr-visually-hidden`.
- More Ventas gaps, all additive except the last. SegmentedControl: `aria-describedby` reaches the `radiogroup`. FilterChipRow: `invalid` draws an error ring (outline, no layout shift) in the Input error colour (the ring is as wide as the row and draws 5px outside the row box, so a parent that clips overflow must leave that room; a dialog or card with its normal padding does); link the error text with `aria-describedby`. TableRow: `tone="subtle"` for a totals row (foreground at 5% over the surface, visibly different from body rows in light and dark; hover and selected win). EmptyState: `titleAs` (`h2`, `h3`, `h4`, `p`; default `p`). StatTile: `truncateLabel` (one line, ellipsis, `title` for a string label); a truncated label no longer widens its tile or an auto-sized parent (`contain: inline-size` on the label; `variant="display"` is unchanged). IconButton: `iconSize` in px (default 18). Visible default change: a TableFrame with no title, description or actions no longer leaves the 16px top padding of its card above the rows; the rows now start at the card edge.
- RichSelect: typing a letter on a closed trigger no longer replaces the chosen value. It opens the list and highlights the first match (or, with `RichSelectSearch`, opens it with the letter as the query), and Enter confirms. This replaces the Ventas app patch of 2.10. That seeded letter now also reaches `RichSelectSearch` `onQueryChange`, once, with the letter as the value; closing and reopening still report nothing.
- Ventas gaps 2, visual. Tabs: `TabsList variant="brand"` (bordered surface track; the active tab takes the accent gradient,
  `--pr-accent-ink` text and the accent shadow, at least 4.5:1 in light and dark) and `size="compact"` (32px tabs on a 40px list, for
  `default` and `brand`; `line` keeps its size). In a `brand` or `compact` list a bare 24x24 SVG child of a tab is 16px (14px in compact), specificity (0,1,0); `default` and `line` lists keep their icons as before.
  FileDropzone: `size="compact"`, a 96px row with the icon at the start; the default `md` does not change. Visible default change,
  Notice: from 640px up, a notice with `actions` centres the action row on the first text line (the title, or the only line). A
  one-line notice with an action is shorter (md 66 to 50px, sm 58 to 46px) and the action moves up about 10px. The block padding of a
  notice with actions is now 14px (md) and 12px (sm), was 12 and 8, so a multi-line notice with actions is 4px (md) or 8px (sm) taller;
  its action moves up about 10px to the title line. A 48px action grows the notice and keeps about 5px from the border in md and about 3px in sm. Under 640px, a notice with real actions does not change; a notice whose `actions` is `false` or an empty string (for example from `cond && <Button/>`) no longer renders an empty actions row, so under 640px it is 8px shorter (4px in `size="sm"`). A notice without actions does not change. Remove app negative margins (`-my-1`) on Notice action buttons.
  Default markup changes without a visual change: every `TabsList` and `FileDropzone` now has a `data-size` attribute, and the FileDropzone text is wrapped in `span.pr-file-dropzone__text` (`display: contents` in the default size). An app snapshot or a child selector on that markup must be updated.

## 2.10.0

### Minor Changes

- `StatTile` as a button, and two `SegmentedControl` option props. New optional props, no breaking change.
  
  - `StatTile`: `onSelect?: () => void` renders the tile as `<button type="button" aria-pressed>`; `active?: boolean` adds a 2px accent ring. Without `onSelect` the markup is unchanged. `onSelect` now has the `() => void` type, not the DOM `select` event handler. Not on `@partrunner-ai/ui/server`.
  - `SegmentedControl`: option `title` (native tooltip on the option button) and option `brand`, which gives the checked option the accent gradient, ink and accent shadow instead of the ink pill, in all sizes.
  - `StatTile variant="display"`: the label stays on one line and ends in an ellipsis, so a long label no longer pushes the figure down. The size, padding, figure and wash of the display tile do not change. The default variant does not change.

## 2.9.0

### Minor Changes

- Compact variants for dense desktop lists. Defaults do not change.
  
  - `StatTile`: `variant="display"` (new type `StatTileVariant = 'default' | 'display'`) sets the figure in Bebas Neue at 36px (40px from 640px up), tabular. A toned display tile takes the `Card tone gradient` wash. The same prop works on `@partrunner-ai/ui/server`.
  - `FilterChip`: `size="compact"` (new type `FilterChipSize = 'md' | 'compact'`) is a 28px pill with a 40px hit area. When active, a chip with a non-neutral `tone` takes that tone's tint; a neutral chip stays ink.
  - `SegmentedControl`: `size="compact"` (`SegmentedControlSize` adds `'compact'`) has 32px options on a bordered 40px track with a black active pill.

## 2.8.1

### Patch Changes

- `StatTile`: the trend chip stays on one line (`white-space: nowrap`, `flex-shrink: 0`). A «+4 pp» chip no longer wraps in a narrow tile; the footer next to it truncates instead.

## 2.8.0

### Minor Changes

- Add `trendUnit` to `StatTile` (client and server entries). It is the text after the trend number, default `'%'`. Use `' pp'` for a change in percentage points.

## 2.7.0

### Minor Changes

- Add the `@partrunner-ai/ui/server` entry for Next Server Components.
  
  The main entry is one `"use client"` bundle, so from a Server Component every part is a
  Client Component and its props cross the RSC boundary. A component function prop such as
  `icon={Truck}` on `StatTile` or `EmptyState` cannot cross it, and Next can drop one
  `Card asChild` from a list on the Flight path.
  
  The new entry has no `"use client"` directive and exports only parts with no hooks:
  `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `Slot`,
  `StatTileGrid`, and server variants of `StatTile` and `EmptyState`. In the server
  variants `icon` is an element (`icon={<Truck />}`). They share one markup function with
  the client components, so the HTML and the classes are the same.
  
  Existing imports from `@partrunner-ai/ui` do not change. Builds on #34.

### Patch Changes

- Make every toast 440 px wide (it was 356 px), so a typical error with an action button wraps in two lines, not four. The action stays beside the text. On a screen narrower than 472 px the toast keeps a 16 px gutter on each side.
  
  A line break in a toast title or description (for example `"No pude crear la factura:\n<detalle>"`) now shows as a line break instead of collapsing into a space.

## 2.6.0

### Minor Changes

- Add `Toaster` and `toast` for the result of an action the person just did. Mount one `Toaster` in the app root; call `toast.success`, `toast.info`, `toast.warning`, `toast.error`, `toast.loading`, `toast.promise` and `toast.dismiss`. Each toast takes `description`, one `action` (for example «Reintentar» or «Deshacer»), `id`, `duration` and `onClose`. Toasts show at the bottom right, at most 3 at once, in package tokens for light and dark mode. Success and info close after 5 s, warning after 8 s, an error stays until the person closes it and is announced as an alert, and a toast with an action stays so a keyboard user can reach it. The package wraps `sonner` as a regular dependency, so apps import everything from `@partrunner-ai/ui` and do not install or import `sonner`.
  
  Add `useConfirm`, a promise-based `ConfirmDialog` for an event handler that used to call `window.confirm`: `const { confirm, dialog } = useConfirm()`, render `dialog` once, and `await confirm({ title, description, confirmLabel, destructive })` resolves `true` or `false`. It needs no provider. Apps can delete their local confirm helpers.
  
  Add `density="ledger"` to `Table` and `TableRoot` for a full-page operational table (36 px rows, 13 px text, a 32 px header, stripes on even rows, and an accent bar on the selected row), and `isRowSelected` to the data-driven `Table`, which marks a row with `data-state="selected"`.
  
  `Skeleton` takes `groupClassName` (classes for the group when `lines` > 1; `className` stays on each bar), and a single `Skeleton` that gets a `role`, `aria-label` or `aria-labelledby` is no longer `aria-hidden`.
  
  `DESIGN.md` has a new section «Feedback: choose one channel» (FormField, Notice, toast, ConfirmDialog) and a new recipe, `recipes/feedback.md`.
  
  Migration for an app that uses `sonner` directly: replace `import { toast, Toaster } from 'sonner'` with `@partrunner-ai/ui`, mount the package `Toaster` once in place of the app one (remove `richColors` and `position`), use `toast.info` in place of `toast.message` and plain `toast()`, and move a `cancel` button into `action` or into a `ConfirmDialog`. No `--pr-*` variable changes meaning.

## 2.5.3

### Patch Changes

- Fix `FilterChip`: a pressed chip under the pointer no longer paints its label
  and count in the same ink as its background. The hover rule now keeps the
  inverted colors of the pressed state.

## 2.5.2

### Patch Changes

- The loading placeholder (`Skeleton`, `PageSkeleton` and the table loading rows) is easier to see. Its fill was the border colour, about 1.2:1 against the surface. It is now a translucent mix of the text colour: 17% in the light theme and 14% in the dark theme, which gives 1.42:1 to 1.51:1 on the page, card and elevated surfaces. Under `prefers-reduced-motion` the fixed opacity is 0.9 (it was 0.7), so the fill still holds at least 1.36:1. Size, shape and pulse do not change. An app does not need local CSS for the fill. An app's own one-class fill on the skeleton still wins in both themes.

## 2.5.1

### Patch Changes

- `ItemList density="compact"` rows are denser, for a dense work queue: a three-line row is 59 px (it was 68 to 72 px), with fixed line heights of 18 px (title), 16 px (description) and 15 px (meta and footer), a row padding of 5 px (block), 14 px (start) and 12 px (end), and a 10 px gap. The avatar aligns to the top of a three-line row. Short compact rows (one or two lines) stay vertically centred. A footer that starts with a `Badge` grows to the badge height: a three-line row with a `sm` badge is 62 px (a `md` badge: 64 px). A browser test pins these heights (add 1 px for the divider). The unread dot is now the accent darkened toward the text colour, so it has at least 3:1 contrast on the row (it was 1.4:1 in the light theme). `comfortable` does not change. A `<strong>` in the row description is semibold and uses the full text colour, so «**Flota:** text» marks who spoke last. Every `ItemRow` part carries a `data-slot` (`item-row-leading`, `item-row-title`, `item-row-meta`, `item-row-description`, `item-row-footer`, `item-row-trailing`, `item-row-dot`) for tests. An app does not need local CSS for the row parts.

## 2.5.0

### Minor Changes

- Add `Notice`, `DetailList`, `ItemList`, `SplitView`, `Stack` (a flex container with a fixed gap scale) and `Disclosure` (an accessible section that opens and closes). `TableCell` and `TableHead` take `align` and `numeric`, and the data-driven `TableColumn` takes `numeric`. Ship the design manual for agents (`DESIGN.md`) and its recipe examples (`recipes/*.md`) in the package. `ItemRow` takes `tone` (a start-edge accent bar for urgency; pair it with a `Badge`) and `footer` (a third line of meta text that can start with a `Badge`), and `unreadLabel` (hidden text for a screen reader on an unread row; it defaults to `No leído`). `TableCell` and `TableHead` still pass the native `align="justify"` and `align="char"` through as the attribute.
  
  Two visual fixes: `SegmentedControl` now hugs its content by default (use `fullWidth` to stretch it), and `ValidationSummary` is more compact, with one tight line per error.
  
  Migration: a `SegmentedControl` that relied on stretching to the full width of its container now needs the `fullWidth` prop. `ValidationSummary` is shorter (less padding, one tight line per error); no code change is necessary. `align="left"`, `"center"` and `"right"` on `TableCell` and `TableHead` are now a class and no longer a DOM `align` attribute (`left` and `right` use the same classes as `start` and `end`, which set `text-align: left` and `right`, so the look is the same; `right` also gives tabular figures).

## 2.4.4

### Patch Changes

- Pin the new `@partrunner-ai/shell` patch («Pendientes» tray buttons and counter colors). No change to the ui components.

## 2.4.3

### Patch Changes

- Pin the new `@partrunner-ai/shell` minor («Pendientes» tray and pending counts). No change to the ui components.

## 2.4.2

### Patch Changes

- Pin the new `@partrunner-ai/shell` minor (preconnect to the target app on hover). No change to the ui components.

## 2.4.1

### Patch Changes

- Pin the new `@partrunner-ai/shell` minor (stable sidebar on first paint). No change to the ui components.

## 2.4.0

### Minor Changes

- Add `PageSkeleton`, a full-page loading placeholder with `table`, `dashboard`, `detail`, `cards` and `chat` variants. It is one busy status region (`aria-busy`, `data-pr-loading`) with a hidden label, fades in after a short delay and stops all motion under `prefers-reduced-motion`.

## 2.3.3

### Patch Changes

- Republish with the new `@partrunner-ai/shell` version pinned in `package.json` (a development dependency). No runtime change.

## 2.3.2

### Patch Changes

- Republish with the new `@partrunner-ai/shell` version pinned in `package.json` (a development dependency). No runtime change.

## 2.3.1

### Patch Changes

- Republish UI with its packed shell development dependency resolved to the shell
  release that restores the header theme toggle. UI runtime code and styles are
  unchanged.

## 2.3.0

### Minor Changes

- Add `CommentThread`, a chat-style thread of internal comments: bubbles, quoted
  replies, reactions, image and file attachments, `@mentions` with suggestions and
  AI-agent messages that stream in (`pending` → `streaming` → `sent`). It is
  controlled and transport-free: the app passes `messages` and callbacks
  (`onSend`, `onEdit`, `onDelete`, `onReact`, `onSearchMentions`, `onUpload`,
  `onFollowChange`, `onLoadOlder`) and serves files through `attachmentHref`.
  
  Bodies are plain text with `<@u:UUID>` / `<@a:handle>` mention tokens.
  `parseCommentBody`, `serializeCommentDraft`, `commentDraftFromBody`,
  `commentPlainText`, `activeMentionQuery` and `mergeCommentMessages` convert
  between stored bodies, drafts and polling deltas; `prepareCommentFile` shrinks
  large photos in the browser before upload. Styles ship in `ui.css` under
  `.pr-comments*`.

## 2.2.5

### Patch Changes

- Republish UI with its packed shell development dependency resolved to the
  shell release that adds the bell sounds. UI runtime code and styles are
  unchanged; the shell version bump only changes UI package metadata, and the
  release integrity checks reject a published version whose rebuilt tarball no
  longer matches.

## 2.2.4

### Patch Changes

- `RichSelect` and `MultiSelect` search now match every word of the query, in any order, and ignore
  repeated spaces. Before, the whole query had to appear as one contiguous substring of the item's
  `textValue` (`RichSelect`) or `searchText ?? label` (`MultiSelect`), so a driver stored as
  `GERMAN  ALEJANDRO CERVANTES GARCIA` (double space) was hidden when typed with a single space, and
  `GERMAN CERVANTES` hid anyone with a middle name. Apps that search on the server per word (the
  place-unit driver picker) had the server return the row and the client filter drop it.
  `MultiSelect` search also ignores accents now, like `RichSelect` already did.
  
  Every query that matched before still matches; only queries that skip, reorder, re-space or
  un-accent words now match more items. The first match is still the active option after typing.

## 2.2.3

### Patch Changes

- Keep the muted sidebar ink AA-legible over the darkest sidebar stop: crystal
  sidebar-fg-muted moves rgba(26,26,26,0.6)->0.7 (3.68:1 -> 4.77:1 over #ecb800)
  and nexus rgba(0,0,0,0.55)->0.6 (4.32:1 -> 5.10:1 over #fdd238). Found by the
  dark-catalog accessibility audit; a new tokens test holds the contract. ui
  republishes only to rebundle theme.css/light.css with the corrected value.
- Updated dependencies:
  - @partrunner-ai/tokens@2.0.2

## 2.2.2

### Patch Changes

- Republish so the registry matches the retained artifact ledger. Rebuilding
  ui@2.2.1 at current main no longer reproduces its registry bytes, so the
  fail-closed publish preflight rejects it and blocks the pending shell 2.2.0
  release. No source change.

## 2.2.1

### Patch Changes

- Republish UI with its packed shell development dependency resolved to 2.1.0. The shell version bump changes UI package metadata even though its runtime code and styles are unchanged. This patch gives the updated artifact a new version while preserving the release integrity checks for already-published versions.

## 2.2.0

### Minor Changes

- Add the list and page composition set, and the "one job, one component" decision table
  (`docs/crystal-guide.md` § 5b, mirrored in the package README) so an agent never chooses
  between two components for one job. Styling is package-owned plain CSS over `--pr-*` tokens;
  every new control keeps the 40px interaction floor.
  
  New runtime exports: `Page`, `SectionHeading`, `StatTileGrid`, `SearchField`, `ToolbarGroup`,
  `ToolbarSpacer`, `FilterChip`, `FilterChipRow`, `SegmentedControl` (radiogroup, roving focus,
  40px options flush with the toolbar row), `TableFrame` (a strict assembly of `Card`, `CardHeader`
  and a bleeding `CardContent` with a count badge and a footer slot), `TableSkeleton`,
  `DateRangeFilter` (preset-first date window over the package `Calendar`; presets and controlled
  values that fail the range invariant or the limits render disabled and are never committed),
  `EMPTY_DATE_RANGE`, `isSameDateRange`, `isValidDateRange`, `formatDateRange`, `StatusDot`,
  `IconTile`, `Avatar`, `avatarInitials`, `toneFromString`, `TINT_TONES`.
  
  New type exports: `PageProps`, `PageWidth`, `SectionHeadingProps`, `SectionHeadingLevel`,
  `StatTileGridProps`, `StatTileGridColumns`, `SearchFieldProps`, `ToolbarGroupProps`,
  `ToolbarSpacerProps`, `FilterChipProps`, `FilterChipRowProps`, `SegmentedControlProps`,
  `SegmentedControlSize`, `SegmentedOption`, `TableFrameProps`, `TableSkeletonProps`,
  `DateRangeFilterProps`, `DateRangeFilterLabels`, `DateRangeFilterSize`, `DateRangePreset`,
  `DateRange`, `StatusDotProps`, `StatusDotSize`, `IconTileProps`, `IconTileSize`, `AvatarProps`,
  `AvatarSize`, `TintTone`.
  
  Additive changes to existing components, defaults unchanged: the compound `Table` accepts
  `bare` (`TableRootProps.bare`, class `.pr-table__scroll--bare`), `Popover` accepts
  `minimumSpace`, and a `PageHeader` rendered directly inside `Page` drops its bottom margin so
  the page's 24px gap is the only rhythm.

## 2.1.0

### Minor Changes

- Add the shared page-chrome components both staff apps carried as forks: `PageHeader`
  (eyebrow chip, display-tracked title, subtitle, end-aligned actions), `StatTile`
  (KPI tile with tone wash, icon chip, and trend chip), `Toolbar` (glass filter
  surface), `IconButton` (accessible icon-only button with a 44px touch-target
  contract), and `ConfirmDialog` (standard confirm flow over `Dialog`, Spanish
  labels by default, `destructive` and `loading` modes). Styling is package-owned
  plain CSS over `--pr-*` tokens; no Tailwind required.

## 2.0.1

### Patch Changes

- Publish the first routine npm release through Trusted Publishing with registry provenance.
- Updated dependencies:
  - @partrunner-ai/tokens@2.0.1

## 2.0.0

### Major Changes

- Partrunner Crystal v2 is the official design system and the default theme.

  The `crystal` theme becomes canonical: `theme.css`/`light.css` bundles and the
  shell's inline theme now ship Crystal v2 surfaces, radii (10/14/22px), the
  crystal easing, the gradient sidebar, and the brand-sweep primary button with
  its glow. Typography stays on the approved pair (Bebas Neue display, Barlow
  body). The semantic contract gains the Crystal v2 expressive layer — accent
  family (`accent-hover/deep/tint/tint-faint`), five-step slate shadow scale,
  brand glows, glass surfaces, page/card gradients, noise texture, display
  tracking, `radius-card`/`radius-xl` — plus new primitives extracted from the
  onboarding prototype: `Stepper`, `ProgressDots`, `OtpInput`, `ProgressRing`,
  `ProgressBar`, `CopyField`, and `AmbientBackground`.

  BREAKING: default visuals change on upgrade (see `docs/migration-2.0.md` for
  the full token table). Crystal's `accent-strong` moves `#ecb800 → #f0bc00`;
  the sidebar's deep stop moves to the new `sidebar-bg-strong`. The pre-2.0
  `nexus` theme is deprecated to a compatibility export (`nexus.css`), removed
  in 3.0.

### Patch Changes

- Updated dependencies:
  - @partrunner-ai/tokens@2.0.0
