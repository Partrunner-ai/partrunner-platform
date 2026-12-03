---
'@partrunner-ai/ui': patch
---

RichSelect: typing a letter on a closed trigger no longer replaces the chosen value. It opens the list and highlights the first match (or, with `RichSelectSearch`, opens it with the letter as the query), and Enter confirms. This replaces the Ventas app patch of 2.10. That seeded letter now also reaches `RichSelectSearch` `onQueryChange`, once, with the letter as the value; closing and reopening still report nothing.
