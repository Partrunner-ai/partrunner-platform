# @partrunner-ai/shell

## 2.13.0

### Minor Changes

- Pendientes: read-only detail for a row that is not a manual pendiente. All new fields are optional.
  
  - `StaffPendingItem.opensDetail`: with `canAttach` and `loadPendiente`, the row title opens the detail. The row keeps «Abrir».
  - `StaffPendienteDetail.readOnly` hides «Hecho», «Cancelar», the close form and the state and urgency tags. A missing `createdBy` is allowed and «Lo pidió» is hidden.
  - `StaffPendienteDetail.blocks` (text and message blocks, plain text) and `links` (safe hrefs only, the first is primary).
  - New exported types: `StaffPendienteBlock`, `StaffPendienteMessage`, `StaffPendienteLink`.

## 2.12.0

### Minor Changes

- Pendientes: «Detalle», files and a close note, shown only when the tray payload has `canAttach: true`.
  
  - «Nuevo pendiente» gets an optional «Detalle» (≤2000) and up to 3 files (JPG, PNG, WebP, PDF; pick, paste or drop). Photos shrink to 1600 px; HEIC turns into JPEG when the browser can open it.
  - Rows show a clip with `fileCount`. A manual row (`manual: true` or files) opens a detail panel: title, detail, people, urgency, due date, state, files and the close note.
  - «Hecho» takes an optional note and 1 file; «Cancelar pendiente» an optional note.
  - New optional context callbacks: `uploadPendienteFile`, `loadPendiente`, `closePendiente`, `pendienteFileHref`. `createPendientesHttpClient` gives all of them over `/api/staff-shell/pendientes`.
  - New exports for reuse: `PendienteAttachments`, `PendienteDetailPanel`, `preparePendienteFile`, payload builders and Spanish error mappers.
  
  Without `canAttach` the shell looks and acts like 2.11.

## 2.11.1

### Patch Changes

- Fix two visual defects in the «Nuevo pendiente» form. The «Para quién» list now has its own scroll (about 4.5 rows, `overscroll-behavior: contain`) and shows every match, not only the first 6, so the next field stays reachable and every person can be picked; arrow keys scroll the active row into view inside the list. The search input no longer shows a second focus ring when the host app has a base `input:focus-visible` rule with a `box-shadow` (`.pr-pendientes__input` now sets `box-shadow: none` and `border-radius: 0` on focus).

## 2.11.0

### Minor Changes

- Add «Nuevo pendiente» to the Pendientes tray: a short form in the same popover that creates a manual pendiente for another person of the team (person search, text up to 140 characters, urgency). The host turns it on with `pendientes.canCreate: true` plus two new optional context callbacks, `loadPendingPeople` and `createPendiente`; new exported types `StaffPendingPerson`, `StaffPendingUrgency`, `StaffPendingCreateInput` and `StaffPendingCreateResult`. `normalizePendientes` and `parseStaffShellSnapshot` keep `canCreate` only when it is `true`. With the button on, «Ver todos en Inicio» moves from the header to the footer link. A host on the old contract sees no change.

## 2.10.1

### Patch Changes

- Match the approved «Pendientes» design. Counters use one look everywhere (tray button, menu badges, app tiles, «Mis apps»): «te toca» is a black circle with a yellow number (dark gray on the active menu row), team-only is a light gray circle with a dark number, and the bell stays red. In dark mode the tray button and the app-grid tiles flip to a yellow circle with a black number. The tray gets a «Ver todos en Inicio» link in the header, headings like «Te toca · 3» and «De Finanzas, sin tomar · 2», rows with a bold `verb · title` line, a muted `queue · subtitle · age` line and a button («Abrir», or «Lo tomo» for team rows), the first button in primary style, and an «Abrir Inicio» footer. New optional `teamLabel` on `StaffPendientesState` and the snapshot block (short non-empty string, else ignored). New optional `claimPendiente(id)` on `StaffShellContextValue`: «Lo tomo» disables the button («Tomando…»), refreshes the pendientes on success and keeps the tray open, and shows «No se pudo tomar. Intenta otra vez.» on failure. Without `claimPendiente`, team rows show «Abrir». A host on 2.10.0 that passes neither works unchanged.

## 2.10.0

### Minor Changes

- Add the «Pendientes» tray and pending counts. A host that passes `pendientes` in the staff shell context gets a tray next to the bell in `GlobalHeader` (what the person must do or approve: «Te toca» and «De tu equipo, sin tomar», a «y N más» link and «Ver todo en Inicio»). The same data paints counts on the app tiles (launcher grid and «Mis apps») through `pendientes.byApp`, and `NavItem` gets `badgeTone` (`'mine'` default, `'team'` gray; a closed group rolls up the strongest tone). The snapshot gets an optional `pendientes` block (version stays 1; a malformed block is dropped, never rejects the snapshot), normalized by the new `normalizePendientes`. Links in the tray must be `https://`, `http://localhost` or a same-origin path. Opening the tray calls `refreshPendientes`, or `refreshNotifications` when the host passes none (a host that refreshes the whole snapshot gets both). A host that passes no `pendientes` renders exactly as before.

## 2.9.0

### Minor Changes

- Preconnect to the target app on hover. In the app grid, «Mis apps» and the Nexus link, a mouse or pen hover (or keyboard focus) of about 100 ms on a link to another app opens a connection (DNS, TCP, TLS) to that app, so the click starts faster. It runs once per origin per page, never on touch, never with `saveData`, and never for the current app. It fetches no document. In-app links are unchanged.

## 2.8.0

### Minor Changes

- Keep the sidebar still on first paint. `AppShellInitialState` now carries `favoriteApps` from one shared cookie (`<collapseStorageKey>:favs`, written with `collapseStorage="cookie"`), and the new server helper `readAppShellInitialState(await cookies())` (from `@partrunner-ai/shell/preferences`) returns collapsed state, open groups and «Mis apps» for the first render. «Mis apps» draws its rows from the cookie before the staff snapshot arrives (read-only, «Editar» disabled); the snapshot wins and refreshes the cookie. A stored collapsed state read on the client applies without the width transition. No change for apps that do not pass the new state.

## 2.7.0

### Minor Changes

- Polish the unified staff navigation. In `navigation="unified"` the apps grid shows Nexus as «Nexus», like «Mis apps» and the search (launcher mode still shows the registry label). The shell treats `www.<host>` and `<host>` as the same app origin when it compares origins (way back from the referrer, registry-origin checks, host page index), so the fleet portal at `www.partrunner.app` matches the registry origin `partrunner.app`; `staging.` is not treated as `www.`. New `GlobalHeader` prop `showThemeToggle` (default `true`): `false` hides the theme button, for an app with one theme.

## 2.6.0

### Minor Changes

- Add the staff navigation as an opt-in mode of `AppShell`: `navigation="unified"` (the default `'launcher'` is unchanged). The header shows a way back («← App») to the page you left in the app you came from, the host `start`, a «Buscar o ir a…» search field (⌘K / Ctrl+K, or «/» when focus is not in a field), and the apps grid where it sits in launcher mode. The sidebar shows «Mis apps» under the brand, fed by the new optional `preferences.favoriteApps` and `setFavoriteApps` of the staff-shell context (hidden when the host provides neither); the staff-shell snapshot gains an optional `preferences.favoriteApps`. A grid tile or a «Mis apps» row opens the last page used in that app and carries the way back. The mode makes the brand open the start page of the current app, drops the pinned Nexus item, remembers your last page per app in two small cookies, and reports moves through the new `onNavigate` prop (`source`: `'launcher' | 'favorites' | 'goto' | 'wayback' | 'brand' | 'menu'`). New `appSub` and `navMemoryIgnore` props, a `useShellNavigation()` hook, an optional `pages` index on the staff-shell context, and `APP_NAV_APPS` re-exported from the registry.

### Patch Changes

- Updated dependencies:
  - @partrunner-ai/app-registry@1.5.0

## 2.5.0

### Minor Changes

- `GlobalHeader` shows the theme toggle again (light → dark → system), driven by
  `preferences.theme` and `setTheme`, with a localized label. It was removed from
  the compact header in July; Nexus kept its own copy, so every other app lost
  the only quick way to switch themes.
  
  The bell now stays current by itself: a host that exposes the new optional
  `refreshNotifications` on the staff-shell context gets it called every
  `NOTIFICATION_REFRESH_MS` (60 s) while the tab is visible and when it comes back
  into view. `NotificationCenter` takes it as `onRefresh` for custom headers.
  Without it nothing changes.

## 2.4.0

### Minor Changes

- The notification bell can play sounds: one when the unseen count goes up, and
  one with each shake of the ring animation. Hosts pass the configuration as
  `notifications.sound` on the staff-shell context (and the snapshot); without it
  the bell stays silent, as before. The shake sound stops after `ringLimit`
  shakes, skips the shake right after an arrival sound, follows reduced motion
  (no animation, no shake sound) and only plays in the visible tab. New exports:
  `playBellSound`, `isStaffBellSound`, `DEFAULT_BELL_SOUND`,
  `BELL_ARRIVAL_SOUND_IDS`, `BELL_RING_SOUND_IDS` and their types, also
  available without React from the new `@partrunner-ai/shell/bell-sound` subpath.

## 2.3.1

### Patch Changes

- Updated dependencies:
  - @partrunner-ai/app-registry@1.4.1

## 2.3.0

### Minor Changes

- The expanded sidebar brand block now renders the canonical PARTRUNNER
  wordmark (black cut, embedded byte-identical) with the app lettering under
  it, instead of the isotype plus a lettered brand name. The isotype remains
  the collapsed rail's mark, and an app-supplied `logo` or custom `brandName`
  keeps rendering as before. New export: `BrandWordmark`.

### Patch Changes

- `theme.css` now inlines `@partrunner-ai/tokens@2.0.2`, so the muted sidebar
  ink (`--pr-sidebar-fg-muted`) is AA-legible over the darkest sidebar stop.

## 2.2.0

### Minor Changes

- Ring the notification bell while something has arrived since the last open.
  
  The bell swings only on `unseenCount`, never on the `unseenCount ?? unreadCount`
  fallback the badge uses: unread only falls by marking, so a host that does not
  report unseen yet would get a bell shaking forever. It also stops the moment the
  panel opens, and holds still under `prefers-reduced-motion` — where the count
  remains, since that is what carries the information.

## 2.1.0

### Minor Changes

- Make the notification badge count what is NEW since the last open, not what is unread.

  Until now the only way to lower the badge was to destroy content: the panel offers "mark all as
  read" and nothing else, so the number stayed put and stopped reading as a signal. In production
  that is exactly what happened — of 219 reads, 185 came from three "mark all" clicks, and only 7
  notifications were ever read one at a time. The full inbox got 5 visits in 45 days while the shell
  snapshot was loaded 6,357 times.

  Seeing is not reading. Opening the panel now clears the badge and leaves the unread inbox intact,
  so the person can still work through it — the pattern GitHub, Linear and Slack all settled on.

  New API, all additive and all optional:

  - `StaffNotificationsState.unseenCount` — unread notifications that also arrived after this
    person's last open. The badge prefers it and falls back to `unreadCount` when a host does not
    report it, so an app on this version talking to a backend that predates it keeps the old meaning
    instead of showing a zero nobody computed.
  - `StaffShellContextValue.markNotificationsSeen` — fired once per open, on the closed → open edge.
    It must never touch read state.
  - `NotificationCenter` gains the matching `unseenCount` and `onOpen` props.
  - `StaffShellSnapshot.notifications.unseenCount` is accepted and validated when present, rejected
    when malformed, and absent is still valid.

  `STAFF_SHELL_SNAPSHOT_VERSION` deliberately stays at 1. Consumers reject a snapshot version they
  do not know, so bumping it would break every satellite the moment the producer deploys — including
  the ones still on shell 1.x. A new optional field, by contrast, older consumers simply ignore.

  "Mark all as read" is still governed by `unreadCount`, not by the badge. Tying it to the badge
  would make the button vanish the moment someone opens the panel, leaving no way to empty an inbox
  that still has unread items in it.

## 2.0.2

### Patch Changes

- Updated dependencies:
  - @partrunner-ai/app-registry@1.4.0

## 2.0.1

### Patch Changes

- Publish the first routine npm release through Trusted Publishing with registry provenance.
- Updated dependencies:
  - @partrunner-ai/app-registry@1.3.1

## 2.0.0

### Major Changes

- Partrunner Crystal v2 is the official design system and the default theme.

  The `crystal` theme becomes canonical: `theme.css`/`light.css` bundles and the
  shell's inline theme now ship Crystal v2 surfaces, radii (10/14/22px), the
  crystal easing, the gradient sidebar, and the brand-sweep primary button with
  its glow. Typography stays on the approved pair (Bebas Neue display, Barlow
  body). The semantic contract gains the Crystal v2 expressive layer — accent
  family (`accent-hover/deep/tint/tint-faint`), five-step slate shadow scale,
  brand glows, glass surfaces, page/card gradients, noise texture, display
  tracking, `radius-card`/`radius-xl` — plus new primitives extracted from the
  onboarding prototype: `Stepper`, `ProgressDots`, `OtpInput`, `ProgressRing`,
  `ProgressBar`, `CopyField`, and `AmbientBackground`.

  BREAKING: default visuals change on upgrade (see `docs/migration-2.0.md` for
  the full token table). Crystal's `accent-strong` moves `#ecb800 → #f0bc00`;
  the sidebar's deep stop moves to the new `sidebar-bg-strong`. The pre-2.0
  `nexus` theme is deprecated to a compatibility export (`nexus.css`), removed
  in 3.0.
