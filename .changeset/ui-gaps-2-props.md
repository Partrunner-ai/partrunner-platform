---
'@partrunner-ai/ui': minor
---

More Ventas gaps, all additive except the last. SegmentedControl: `aria-describedby` reaches the `radiogroup`. FilterChipRow: `invalid` draws an error ring (outline, no layout shift) in the Input error colour; link the error text with `aria-describedby`. TableRow: `tone="subtle"` for a totals row (foreground at 5% over the surface, visibly different from body rows in light and dark; hover and selected win). EmptyState: `titleAs` (`h2`, `h3`, `h4`, `p`; default `p`). StatTile: `truncateLabel` (one line, ellipsis, `title` for a string label); a truncated label no longer widens its tile or an auto-sized parent (`contain: inline-size` on the label, which also applies to `variant="display"`). IconButton: `iconSize` in px (default 18). Visible default change: a TableFrame with no title, description or actions no longer leaves the 16px top padding of its card above the rows; the rows now start at the card edge.
