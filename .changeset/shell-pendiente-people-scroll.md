---
'@partrunner-ai/shell': patch
---

Fix two visual defects in the «Nuevo pendiente» form. The «Para quién» list now has its own scroll (about 4.5 rows, `overscroll-behavior: contain`) and shows every match, not only the first 6, so the next field stays reachable and every person can be picked; arrow keys scroll the active row into view inside the list. The search input no longer shows a second focus ring when the host app has a base `input:focus-visible` rule with a `box-shadow` (`.pr-pendientes__input` now sets `box-shadow: none` and `border-radius: 0` on focus).
