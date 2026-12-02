---
'@partrunner-ai/ui': minor
---

Ventas gaps. Button: `tone` (danger, success) for outline and ghost, `align="start"`, and a CSS default size (16px, 14px on xs) only for
a bare 24x24 SVG passed as the `icon` element (wrapped in a `display: contents` slot, specificity (0,1,0)); children SVGs,
asChild links and Toast actions are not touched. Size it with the `size` prop, `size-*` or `w-*`/`h-*`; `md:size-5` alone turns the
default off at every width. An explicit `size={24}` looks like the default, so use `className="size-6"` for 24px. Input, Select, Textarea: `warning` (amber, no alert), a
read-only look driven by `readOnly`, Input `affix="box"`, Textarea `resize="none"`, Input `align="end"` (right-aligned tabular figures for amounts). SegmentedControl: clearer active option for
md and lg, `onReselect`. Table: `stickyHeader` for an app-owned scroll box, `TableEmpty`, and an empty DataTable keeps its
headers. FileDropzone: Spanish default text and a reason per rejected file. Dialog: the default first focus skips fields
inside `.sr-only` or `.pr-visually-hidden`.
