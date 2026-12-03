# @partrunner-ai/api-core

## 1.7.1

### Patch Changes

- Mask the names of uploaded files and Supabase storage keys in the URLs of every host, also before punctuation (`….pdf: 409`), and the piece of a response body that a JSON parse error quotes. A very long path is cut, and its masking cost is linear. The server capture adds no listener to the response, never uses a process warning as the cause of a 5xx, and does not send a second event for a captured error of a request that began before the install. The client capture ignores Safari's `Fetch API cannot load … due to access control checks`.

## 1.7.0

### Minor Changes

- Add `@partrunner-ai/api-core/observability/server` (Node only: `installServerErrorCapture`, `rememberError`) and `@partrunner-ai/api-core/observability/client` (browser-safe: `createUnexpectedErrorReporter`, `installApiJsonParseCapture`). They send unexpected server 5xx responses, logged errors and screen programming errors to Sentry without editing each route. Sentry is injected, events keep passing the app's `beforeSend` and the shared scrubbers, and the existing entries do not change. Options: `getWaitUntil`, `ignore`, `reportTextLogs`, `staticSegments`. Aborts and broken pipes are ignored only when the client left. Route templates keep plain-word slugs; name slugs go in `staticSegments`.

## 1.6.0

### Minor Changes

- Target admin feature flags by Nexus permission. `FeatureFlagTargeting` has a new
  `admin_permissions` list of permission codes (for example `supply.fleets.read`).
  `validateTargeting` accepts only codes of two or more dot-separated lowercase
  segments; one bad code makes the targeting invalid, so the flag stays off.
  `evaluateFlagDecision` takes `actor.permissions` and `evaluateFlag` takes
  `permissions` in the admin context. An allowlist flag matches when the email is
  listed or when the actor holds any listed code. An actor that holds `'*'`
  matches any non-empty permission list. The caller passes the effective
  permissions; the package stays pure.
  
  Behaviour change: role targeting is retired. `admin_roles` is no longer
  validated or matched, and `normalizeTargeting` (so `parseTargetingResult` and
  `mergeTargetingIntoValueJson`) leaves it out. An admin form that saves through
  `mergeTargetingIntoValueJson` drops `admin_roles` from the row. The `roles` and
  `role` actor fields and `FEATURE_FLAG_ADMIN_ROLES` stay for compatibility and
  are deprecated.
  
  This ships as a minor on purpose, like the 1.5.0 behaviour change. Production
  has one row with `admin_roles` (`portal_fleet_opportunity_offers`) and its mode
  is `all`, so no live flag changes. nexus-portal and Supply move to
  `admin_permissions` in the same rollout.

## 1.5.0

### Minor Changes

- Mask the STF public token links in every app by default. `DEFAULT_TOKEN_ROUTE_PREFIXES`
  (`/conductor`, `/afiliacion`) now applies wherever token routes apply: `sanitizePath`,
  `sanitizeUrl`, `stripUrlSecrets`, `scrubText`, the event, span and breadcrumb scrubbers,
  `createErrorReportingOptions` and `dynamicSamplingContextScrubber`. An app's
  `tokenRoutePrefixes` add to the defaults, and each prefix counts once. An app that already passes
  the two prefixes gets the same output as before.
  
  Set `includeDefaultTokenRoutes: false` to leave the defaults out. `resolveTokenRoutePrefixes`
  returns the prefixes that apply. When two prefixes match one path (for example `/conductor` and
  `/conductor/perfil`), each one masks its own next segment.
  
  Behaviour change: calls with no options (`sanitizePath`, `sanitizeUrl`, `stripUrlSecrets`,
  `scrubText`, `scrubEvent`) and configs with `tokenRoutePrefixes: []` now mask `/conductor/<x>` and
  `/afiliacion/<x>`; before, an empty or missing list meant "no token routes". This can change
  grouping keys or analytics for a consumer that uses `sanitizePath` outside Sentry. Set
  `includeDefaultTokenRoutes: false` to keep the old behaviour. A path segment that holds an encoded slash
  (`/conductor%2F<token>`, also double-encoded `%252F` or with a malformed byte) is now masked whole.

## 1.4.0

### Minor Changes

- Cut every string that goes through `scrubText` at the first DOM attribute selector that the
  Sentry SDK writes (`[aria-label=`, `[type=`, `[name=`, `[title=`, `[alt=`; `[placeholder=` is
  defensive). Browser tracing puts these selectors, with unescaped labels, into INP interaction
  span names and the `lcp.element` and `cls.source.N` attributes, not only into click
  breadcrumbs. The text keeps the element path: `div.board > button.ticket-card[…]`.
  
  Add `dynamicSamplingContextScrubber`, an SDK-free integration that scrubs the transaction name
  in the dynamic sampling context. The SDK copies a root span name into the envelope header before
  any hook runs, so a standalone INP span could send its label there. Apps add it to
  `integrations` next to `browserTracingIntegration()`.

## 1.3.0

### Minor Changes

- `./observability`: DOM interaction breadcrumbs (`ui.click`, `ui.input`, …) keep only the element path before the first `[`; the SDK appends `aria-label`, `title`, `alt` and `name` values without escaping, so nothing after it can be trusted. Console breadcrumbs are removed from every outgoing event (browser and server): their text and arguments are free-form. License-plate keys (`placa`, `plate`, `licensePlate`, `matricula`) are redacted like other identity keys. Adds `stripDomAttributeValues` and `DROPPED_BREADCRUMB_CATEGORIES`; existing signatures are unchanged.

## 1.2.0

### Minor Changes

- Add the browser-safe `./observability` entry: the shared error-reporting privacy policy. `createErrorReportingOptions` returns Sentry-compatible options with `app` and `surface` tags, scrubbers for events, transactions, spans and breadcrumbs (tokens, cookies, credentials, RFC, CURP, CLABE, emails, names, amounts, IP addresses and token-route secrets), static tracing, and Sentry Logs and Metrics off. The README states the consumer contract for channels the hooks cannot reach. Add `configureErrorReporter` to `./vercel`: `withHandler` reports a thrown error before it writes the 500 envelope, bounded to 2 seconds.

## 1.1.3

### Patch Changes

- Republish with updated development tooling: Vitest 4.1.11, and Next 15.5.24
  for seamless's own tests. The published package.json lists devDependencies, so
  the tarball changed; runtime code, dependencies, and peer ranges are unchanged.

## 1.1.2

### Patch Changes

- Republish API Core after the dependency sweep changed the packaged
  `@vercel/node` development dependency without changing the package version.
  There is no runtime source change; this patch realigns the verified artifact
  with the npm registry ledger so later releases can pass the fail-closed
  integrity preflight.

## 1.1.1

### Patch Changes

- Accept any valid lower snake-case Nexus role code in feature-flag targeting instead of a fixed role catalog.

## 1.1.0

### Minor Changes

- Add provider-neutral feature flag decision and targeting parse contracts while preserving the existing boolean evaluator.

## 1.0.2

### Patch Changes

- Fail closed when an enabled Nexus feature flag contains malformed targeting.

## 1.0.1

### Patch Changes

- Publish the first routine npm release through Trusted Publishing with registry provenance.
