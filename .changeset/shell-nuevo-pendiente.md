---
'@partrunner-ai/shell': minor
---

Add «Nuevo pendiente» to the Pendientes tray: a short form in the same popover that creates a manual pendiente for another person of the team (person search, text up to 140 characters, urgency). The host turns it on with `pendientes.canCreate: true` plus two new optional context callbacks, `loadPendingPeople` and `createPendiente`; new exported types `StaffPendingPerson`, `StaffPendingUrgency`, `StaffPendingCreateInput` and `StaffPendingCreateResult`. `normalizePendientes` and `parseStaffShellSnapshot` keep `canCreate` only when it is `true`. With the button on, «Ver todos en Inicio» moves from the header to the footer link. A host on the old contract sees no change.
