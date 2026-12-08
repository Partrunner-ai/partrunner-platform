---
'@partrunner-ai/shell': minor
---

Pendientes: «Detalle», files and a close note, shown only when the tray payload has `canAttach: true`.

- «Nuevo pendiente» gets an optional «Detalle» (≤2000) and up to 3 files (JPG, PNG, WebP, PDF; pick, paste or drop). Photos shrink to 1600 px; HEIC turns into JPEG when the browser can open it.
- Rows show a clip with `fileCount`. A manual row (`manual: true` or files) opens a detail panel: title, detail, people, urgency, due date, state, files and the close note.
- «Hecho» takes an optional note and 1 file; «Cancelar pendiente» an optional note.
- New optional context callbacks: `uploadPendienteFile`, `loadPendiente`, `closePendiente`, `pendienteFileHref`. `createPendientesHttpClient` gives all of them over `/api/staff-shell/pendientes`.
- New exports for reuse: `PendienteAttachments`, `PendienteDetailPanel`, `preparePendienteFile`, payload builders and Spanish error mappers.

Without `canAttach` the shell looks and acts like 2.11.
