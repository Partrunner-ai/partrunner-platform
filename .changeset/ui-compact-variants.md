---
'@partrunner-ai/ui': minor
---

Compact variants for dense desktop lists. Defaults do not change.

- `StatTile`: `variant="display"` (new type `StatTileVariant = 'default' | 'display'`) sets the figure in Bebas Neue at 36px (40px from 640px up), tabular. A toned display tile takes the `Card tone gradient` wash. The same prop works on `@partrunner-ai/ui/server`.
- `FilterChip`: `size="compact"` (new type `FilterChipSize = 'md' | 'compact'`) is a 28px pill with a 40px hit area. When active, a chip with a non-neutral `tone` takes that tone's tint; a neutral chip stays ink.
- `SegmentedControl`: `size="compact"` (`SegmentedControlSize` adds `'compact'`) has 32px options on a bordered 40px track with a black active pill.
