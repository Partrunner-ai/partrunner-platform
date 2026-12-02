---
'@partrunner-ai/ui': minor
---

`StatTile` as a button, and two `SegmentedControl` option props. New optional props, no breaking change.

- `StatTile`: `onSelect?: () => void` renders the tile as `<button type="button" aria-pressed>`; `active?: boolean` adds a 2px accent ring. Without `onSelect` the markup is unchanged. `onSelect` now has the `() => void` type, not the DOM `select` event handler. Not on `@partrunner-ai/ui/server`.
- `SegmentedControl`: option `title` (native tooltip on the option button) and option `brand`, which gives the checked option the accent gradient, ink and accent shadow instead of the ink pill, in all sizes.
- `StatTile variant="display"`: the label stays on one line and ends in an ellipsis, so a long label no longer pushes the figure down. The size, padding, figure and wash of the display tile do not change. The default variant does not change.
