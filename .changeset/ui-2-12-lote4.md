---
'@partrunner-ai/ui': minor
---

Optional props from the lot 4 gaps. An app that does not pass them renders the same as in 2.11.
Dialog: `size` also takes `3xl` (1220px) and `5xl` (1480px); the default stays `md` (520px). `zIndex` sets the lowest stack level of
the dialog (also `DialogLayer zIndex`, an inline style on the layer root); a dialog opened over another is still raised 20 above its parent,
so `zIndex` never puts it below. Focus goes to the dialog on top and Escape closes only that one. The sizes are the package scale, not the
Tailwind `max-w-*` rem widths of an app modal. PageHeader: `density="compact"` (12px under the header, the eyebrow chip inline before a 24px
title, a 12px subtitle under 640px); the eyebrow chip already took any node. Avatar: `referrerPolicy` (passed to the photo, not set by default)
and `colorSeed` (picks the tint instead of `name`; `tone` still wins). ProgressBar: `tone` (`default`, `danger`, `warning`, `success`) and `max`
(default 100; `aria-valuemax`, `aria-valuenow` and the fill follow it; an invalid `max` falls back to 100; a non-default `tone` replaces the
automatic green at 100%). Disclosure: `headerAction`, a slot at the end of the header, beside the toggle button and not inside it, so a
click on it does not open or close the panel (without it, the markup is unchanged).
