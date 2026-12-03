---
'@partrunner-ai/ui': minor
---

Ventas gaps 2, visual. Tabs: `TabsList variant="brand"` (bordered surface track; the active tab takes the accent gradient,
`--pr-accent-ink` text and the accent shadow, at least 4.5:1 in light and dark) and `size="compact"` (32px tabs on a 40px list, for
`default` and `brand`; `line` keeps its size). A bare 24x24 SVG child of a tab is 16px (14px in compact), specificity (0,1,0).
FileDropzone: `size="compact"`, a 96px row with the icon at the start; the default `md` does not change. Visible default change,
Notice: from 640px up, a notice with `actions` centres the action row on the first text line (the title, or the only line). A
one-line notice with an action is shorter (md 66 to 50px, sm 58 to 46px) and the action moves up about 10px; with a
multi-line body the height does not change and the action moves up about 10px to the title line. Under 640px, and a notice
without actions, do not change. Remove app negative margins (`-my-1`) on Notice action buttons.
