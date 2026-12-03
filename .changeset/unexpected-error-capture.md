---
'@partrunner-ai/api-core': minor
---

Add `@partrunner-ai/api-core/observability/server` (Node only: `installServerErrorCapture`, `rememberError`) and `@partrunner-ai/api-core/observability/client` (browser-safe: `createUnexpectedErrorReporter`, `installApiJsonParseCapture`). They send unexpected server 5xx responses, logged errors and screen programming errors to Sentry without editing each route. Sentry is injected, events keep passing the app's `beforeSend` and the shared scrubbers, and the existing entries do not change. Options: `getWaitUntil`, `ignore`, `reportTextLogs`, `staticSegments`. Aborts and broken pipes are ignored only when the client left. Route templates keep plain-word slugs; name slugs go in `staticSegments`.
