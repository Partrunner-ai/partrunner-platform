---
'@partrunner-ai/ui': minor
---

Ventas gaps. Button: `tone` (danger, success) for outline and ghost, `align="start"`, and a CSS default size (16px, 14px on xs) for a bare lucide SVG
passed as an element; the element itself is rendered as given, and a `size` prop or an app size class keeps its size. Limit: an
explicit `size={24}` looks like the default, so use `className="size-6"` for 24px. Input, Select, Textarea: `warning` (amber, no alert), a
read-only look driven by `readOnly`, Input `affix="box"`, Textarea `resize="none"`, Input `align="end"` (right-aligned tabular figures for amounts). SegmentedControl: clearer active option for
md and lg, `onReselect`. Table: `stickyHeader` for an app-owned scroll box, `TableEmpty`, and an empty DataTable keeps its
headers. FileDropzone: Spanish default text and a reason per rejected file. Dialog: the default first focus skips fields
inside `.sr-only` or `.pr-visually-hidden`.
