---
'@partrunner-ai/shell': minor
---

Pendientes: read-only detail for a row that is not a manual pendiente. All new fields are optional.

- `StaffPendingItem.opensDetail`: with `canAttach` and `loadPendiente`, the row title opens the detail. The row keeps «Abrir».
- `StaffPendienteDetail.readOnly` hides «Hecho», «Cancelar», the close form and the state and urgency tags. A missing `createdBy` is allowed and «Lo pidió» is hidden.
- `StaffPendienteDetail.blocks` (text and message blocks, plain text) and `links` (safe hrefs only, the first is primary).
- New exported types: `StaffPendienteBlock`, `StaffPendienteMessage`, `StaffPendienteLink`.
