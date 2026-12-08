---
'@partrunner-ai/ui': minor
---

Optional props from the lot 5 gaps. An app that does not pass them renders the same as in 2.12.
Table: sortable columns. Column `sortable`, `sortDefaultDir` (default `asc`) and `headerTooltip`; table `sort`
(`{ key, dir }`) and `onSortChange`. The table is controlled and never sorts rows: the app sorts from `sort`. A click
cycles the default direction, the opposite, then `null`; the `th` carries `aria-sort`. `onRetry` adds a "Reintentar"
button to the `error` state. `TableSortHead` (with `nextTableSort`) is the same header cell for custom table bodies.
StatTile: `tone="inverse"` (ink tile, brand yellow figure, white 50% label), `trendData` (a `Sparkline` under the
value) and `trendAsBackground` (the line behind the content at low opacity). `Sparkline` is exported.
NavigationTabs: item `matches` (extra route prefixes that mark the tab current) and `badgeTone` (`default` or `alert`).
Tabs: the active tab scrolls into view in a narrow track, with the code `NavigationTabs` already used.
