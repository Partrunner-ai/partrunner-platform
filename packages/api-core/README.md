# @partrunner-ai/api-core

Framework-agnostic Node backend primitives shared by PartRunner applications.

## Install

```bash
pnpm add @partrunner-ai/api-core @supabase/supabase-js
```

Install Vercel's request types when using the `./vercel` adapter:

```bash
pnpm add @vercel/node
```

## Entries

```ts
import {
  configureNexusClient,
  logger,
  rpcOn,
  tbl,
} from '@partrunner-ai/api-core';

import {
  extractBearerOrCookie,
  signJwt,
  verifyJwt,
} from '@partrunner-ai/api-core/auth';

import {
  applyRateLimit,
  withApiKeyAuth,
  withHandler,
} from '@partrunner-ai/api-core/vercel';

import {
  getCurrentIsoWeekCdmx,
  shiftIsoWeek,
} from '@partrunner-ai/api-core/week';
```

The root entry is server-only because it can create a service-role database
client. The `./vercel` entry is for Vercel's Node request/response types.

## Feature flag decisions

Use `evaluateFlagDecision` when a host already owns the Nexus row loader and
cache. The function owns only pure row semantics: archive and master-switch
state, strict targeting, actor matching, variant, payload, and row-level
reasons.

```ts
import { evaluateFlagDecision } from '@partrunner-ai/api-core/feature-flags';

const decision = evaluateFlagDecision(
  { value_bool: row.value_bool, value_json: row.value_json, archived_at: row.archived_at },
  {
    flotilleroId: actor.flotilleroId,
    flotilleroRfc: actor.flotilleroRfc,
    email: actor.email,
    permissions: actor.effectivePermissions,
  },
);
```

An `allowlist` flag matches a listed flotillero id or RFC, a listed admin
email, or an admin who holds any code in `admin_permissions` (Nexus permission
codes such as `supply.fleets.read`; `'*'` matches any non-empty list). The host
passes the effective permissions it already loaded. `admin_roles` is retired:
it is not matched and normalization drops it.

The host still owns missing keys, invalid host context, provider failures,
database access, cache policy, and exposure events. `evaluateFlag` remains the
compatible boolean API for existing callers. `parseTargetingResult` exposes
the same strict parser to admin forms and import checks. The `./feature-flags`
entry is browser-safe and has no database, logger, or environment imports.

## Error reporting

`./observability` is the shared privacy policy for error tracking. Every app
sends crashes, exceptions and traces to Sentry through these options, so the
same scrubbers run in every app. The guarantee covers what passes through the
SDK hooks; the consumer contract below covers the rest. The entry is
browser-safe, has no SDK dependency, and fits `@sentry/react`, `@sentry/nextjs`
and `@sentry/node` 10.

```ts
import * as Sentry from '@sentry/react';
import {
  createErrorReportingOptions,
  dynamicSamplingContextScrubber,
  withoutUnsafeIntegrations,
  type ErrorReportingConfig,
} from '@partrunner-ai/api-core/observability';

const config = {
  app: 'sube-tu-factura', // app registry id
  surface: 'fleet', // fleet | backoffice | client
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.VITE_VERCEL_ENV,
  release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA,
  // Optional: app token routes, added to DEFAULT_TOKEN_ROUTE_PREFIXES.
  // tokenRoutePrefixes: ['/portal'],
  surfaceForPath: (path: string) => (path.startsWith('/admin') ? 'backoffice' : undefined),
} satisfies ErrorReportingConfig;

Sentry.init({
  ...createErrorReportingOptions(config),
  integrations: defaults => [
    ...withoutUnsafeIntegrations(defaults),
    Sentry.browserTracingIntegration(),
    dynamicSamplingContextScrubber(config),
  ],
});
Sentry.setUser({ id: session.userId }); // id only: the scrubber drops everything else
```

What the options guarantee:

- `sendDefaultPii: false`, and the SDK stays disabled without a DSN.
- Every event and transaction gets the `app` and `surface` tags. An explicit
  `surface` tag wins; otherwise `surfaceForPath` classifies the raw page or
  route path; otherwise the configured default applies.
- `scrubEvent` runs on every error and transaction:
  - It pattern-redacts JWTs, authorization values, cookie headers, credential assignments
    (`token=…`, `"accessToken":"…"`), emails, CURP, RFC, IP addresses, amounts, phones, CLABE
    and 10+ digit runs.
  - It sanitises URLs and paths inside text. URLs lose their query and hash, IP-literal hosts
    become `[ip]`, ids become `[id]`, and token-route secrets become `[token]`. On every host, and
    in a path without a host, a document or media file becomes `[file]` plus its extension
    (`/uploads/Juan%20Perez.pdf` → `/uploads/[file].pdf`), because people write names in file names.
    In a Supabase storage URL the bucket stays and every folder of the key becomes `[redacted]`.
    Punctuation after a file name stays (`….pdf: 409` → `[file].pdf: 409`). Code files (`.js`, `.css`,
    `.json`) stay. A folder name in another object store is not masked. A path over 4000 characters
    keeps its first segments, and the rest becomes one `[redacted]`.
    Limit: inside a longer sentence a URL ends at a raw space, a quote, `<`, `>` or a backtick. A file
    name with one of them (`O'Brien.pdf`) is not masked there. It is masked when the text is only the
    URL, with or without a method, and has no raw space.
  - It masks the piece of the response body that a JSON parse error quotes
    (`Unexpected token 'J', "[redacted]"... is not valid JSON`, and the identifier in Safari's text).
    The first character that V8 names, `undefined`, `[object Object]`, and the `<!DOCTYPE` or `<html`
    of an HTML answer stay.
  - Key rules apply whatever the value type. Credential and raw-request keys (`token`, `session`,
    `cookie`, `authorization`, `apiKey`, `body`, `query`) are dropped. Money and identity keys
    (`amount`, `rfc`, `curp`, `clabe`, `phone`, `email`, `name` variants, `address`, `ip`,
    `placa`/`plate`)
    become `[redacted]`. Numbers with 10+ digits become `[redacted]` unless the key names a time.
    Keys that are data themselves are masked.
  - The request keeps its method, URL and allowlisted headers, with scrubbed values. The user
    keeps only `id`. User-agent product versions stay; its comments, URLs and IPs are scrubbed.
  - It scrubs tags set by app code, fingerprints, mechanism data, breadcrumbs (message, category,
    data; DOM click and input breadcrumbs keep only the element path before the first `[`,
    because the SDK appends unescaped `aria-label`/`title`/`alt`/`name` values; console
    breadcrumbs are removed from outgoing events, in the browser and on the server, because log
    text and arguments are free-form), `extra`, spans and every context field by field. Every
    string that goes through `scrubText` is cut at the first SDK DOM attribute selector
    (`[aria-label=`, `[type=`, `[name=`, `[title=`, `[alt=`; `[placeholder=` is defensive):
    browser tracing writes these, with unescaped labels, into INP span names and the
    `lcp.element` and `cls.source.N` attributes. `response` keeps only its status code
    and body size. Unknown top-level fields such as `server_name` are scrubbed too.
  - It keeps exception types, stack frames, trace ids, version strings, debug ids and other SDK
    metadata, so grouping, source maps and runtime facts still work. It drops frame local
    variables. Frame file names and `debug_meta` image files lose only their query, IP host and
    token-route secret.
- Token routes: the segment right after a token-route prefix becomes `[token]`
  (`/conductor/<token>/docs` → `/conductor/[token]/docs`). Matching ignores case, URL encoding
  and trailing slashes.
  - `DEFAULT_TOKEN_ROUTE_PREFIXES` (`/conductor`, `/afiliacion`, the STF public links) apply in
    every app without config, in every scrubber and in `dynamicSamplingContextScrubber`. A link
    can reach any app through a redirect, a `Referer` or a pasted URL.
  - `tokenRoutePrefixes` adds app routes to the defaults. Each prefix counts once, so an app
    that already passes `['/conductor', '/afiliacion']` keeps working and gets the same output.
    When two prefixes match one path (`/conductor` and `/conductor/perfil`), each one masks its
    own next segment.
  - The defaults mask the next segment of every `/afiliacion/...` path, also in an app whose own
    `/afiliacion/[collection]` page is not secret. That removes data and never leaks it. To keep
    such a segment, opt out explicitly with `includeDefaultTokenRoutes: false` and list the
    prefixes the app needs in `tokenRoutePrefixes`.
  - `resolveTokenRoutePrefixes(config)` returns the prefixes that apply.
- `beforeSendSpan` scrubs standalone spans the same way. Tracing stays static
  (`traceLifecycle: 'static'`): streamed spans use another callback shape.
- `dynamicSamplingContextScrubber` (an SDK-free integration) scrubs the transaction name in
  the dynamic sampling context, which the SDK copies into the envelope header and the
  `baggage` header before any hook runs. A standalone INP span is named after the clicked
  element; without this integration its label leaves the app there when no pageload context
  is frozen (`instrumentPageLoad: false`, or a click before the first pageload ends). In
  browser SDKs it covers both headers. On `@sentry/node` an OpenTelemetry handler sets the raw
  name again after it, so there it covers the envelope header only, not outgoing `baggage`:
  keep server span names free of personal data. Give it the same `tokenRoutePrefixes` and
  `includeDefaultTokenRoutes` as `createErrorReportingOptions` (passing the same config object
  works).
- Sentry Logs and Metrics stay off (`enableLogs: false`, `enableMetrics: false`, and both
  `beforeSendLog` and `beforeSendMetric` drop everything). The SDK merges scope attributes into
  a log or metric after those hooks run, so no hook can scrub them.
- Shared noise (`ResizeObserver`, aborted requests, browser extensions) is
  ignored. Network failures stay visible.
- The entry contains no lookbehind regex, so it parses on iOS Safari before 16.4.

### Unexpected errors without editing each route

Two entries catch the failures that routes and screens hide. Both take Sentry as an
argument (no SDK dependency), and every event still passes the app's `beforeSend`
and the scrubbers above.

`@partrunner-ai/api-core/observability/server` is Node-only (it uses
`node:diagnostics_channel` and `node:async_hooks`, so it never enters a browser or
edge bundle). Call it once in `sentry.server.config.ts`, on the line after `Sentry.init`.
It is idempotent across hot reloads and repeated `register()` calls.

```ts
// sentry.server.config.ts: static imports only
import * as Sentry from '@sentry/nextjs';
import { installServerErrorCapture } from '@partrunner-ai/api-core/observability/server';

Sentry.init({ /* ... */ });
installServerErrorCapture({
  sentry: Sentry,
  getWaitUntil: () => {
    const c = (globalThis as any)[Symbol.for('@vercel/request-context')]?.get?.();
    return c?.waitUntil?.bind(c);
  },
  // A 5xx that is an expected state: the channel sees the status, never the body.
  ignore: [{ method: 'POST', route: '/api/feature/:id/run', status: 503 }],
});
```

```ts
// instrumentation.ts
import * as Sentry from '@sentry/nextjs';

export async function register() {
  // No other `await` before this line.
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./sentry.server.config');
  if (process.env.NEXT_RUNTIME === 'edge') await import('./sentry.edge.config');
}
export const onRequestError = Sentry.captureRequestError;
```

The order matters on a serverless cold start. Next does not wait for `register()` before
the first request, so each `await` before `Sentry.init` is a gap in which a route can run
with no Sentry client: its `captureException` is lost, and only the synthetic error arrives.
An `await` between `Sentry.init` and the install loses the `console.error` of that request.

- Each request gets a record. When the response finishes: status 500 or more and no
  error event captured yet sends the last remembered error (else a synthetic
  `HandledServerError: HTTP <status> <METHOD> <route template>`) at level `error`,
  and the other distinct remembered errors as warnings, 3 reports at most. Status
  below 400 sends up to 3 distinct remembered errors as warnings. 4xx sends nothing.
  An error captured earlier in the request (a minor one, a level other than `error`) does not hide the real cause:
  the remembered errors still go as warnings. A real Error wins over a text-only log as
  the main error. A client that leaves (no `finish`) settles when its socket closes: one listener
  for each socket, none on the response. A process warning (`MaxListenersExceededWarning`,
  `DeprecationWarning`), as text or as an object, is never remembered. A cause that only quotes one is. `/_next` and
  `/_vercel` are ignored. The query, body, headers and raw ids never
  leave: the route is a template (`/api/weeks/:id/close`).
- What `console.error` remembers: Error objects (also one level inside a plain
  object such as `{ err }`), error-shaped objects (only `message` and `code`, for
  example a Supabase error) and, when the call has no error at all, its first string
  argument as an Error named `LoggedError`. Text goes through the shared redaction
  and is cut to 300 characters; every other argument is never read. Free text can hold
  names, so a text-only log of an answer below 400 is not sent unless you set
  `reportTextLogs: true`. Output is
  unchanged and the hook never throws. Text alone is only reported inside a live
  request. For a logger that skips `console` (pino), call `rememberError(err)`.
- An error logged outside a request, or after the response finished, is reported
  directly as a warning (with `waitUntil` when it exists). A late log of an Error that
  Sentry already took is skipped, and a later event for an Error this module sent is
  dropped, so nothing is sent twice.
- The `preprocessEvent` hook of the SDK client (it runs inside `captureException`)
  marks the request as reported when an `error` or `fatal` exception event is captured
  in it (`onRequestError`, a route wrapper, a manual `captureException`), and marks the
  Error as sent. It never drops an event: when in doubt a duplicate is sent. An SDK
  without that hook gets an event processor that marks later. A request that began
  before the install has no record: its logs wait `lateErrorDelayMs` like a log after
  the response. Its 5xx sends the synthetic event unless an error-level event of the same method and
  path was captured (see the limits below).
- `ECONNRESET` and `EPIPE` are real causes when they come from an upstream or the
  database. They are ignored only in a request whose client left. The same rule holds
  for an `AbortError` or `ResponseAborted` of `req.signal` and for an `EPIPE` logged after
  `close`: expected only when the client left. An abort from your own timeout on a live
  request is reported.
- Text-only logs are never extra warnings on a 5xx that has a real Error, unless
  `reportTextLogs: true`. Text is the cause only when there is no Error.
- The level of a capture is read from the event, the capture context (object or Scope),
  then the current and isolation scope. A callback form (`captureException(e, s =>
  s.setLevel('warning'))`) is never run twice: its level is known only at
  `beforeSendEvent`, and until then a 5xx may add one duplicate error-level event
  instead of losing it. A 5xx always has one error-level event, within the limits below
  (`ignore`, and one error per key per 60 s per instance).
- Limits of what Sentry does after the module marked an event: `beforeSend`,
  `ignoreErrors` or a processor that drops the captured error drop it after the mark, so
  the 5xx sends nothing more. The same
  is true for `sampleRate` below 1: the SDK samples after the mark, so a sampled-out
  exception leaves its 5xx with no event. Keep `sampleRate` at 1 for errors. Drop rules
  belong in `ignore` of this module.
- With HTTP/1.1 pipelining (several requests on one socket) the second event can carry
  the URL of the first request. Browsers and proxies do not pipeline.
- A request that began before the install has no record (on a serverless cold start this
  is often the first request of an instance). Its logs wait `lateErrorDelayMs` and go as
  warnings; a `console.error(err)` followed by a 500 gives the synthetic error plus that
  warning, because the log cannot be tied to the request. A 5xx of a request without a
  record sends the synthetic error-level event (subject to `ignore` and the 60 s limit), except
  when an error-level event with its method and path was captured before it ended (the SDK scope
  has them in `onRequestError` and in an instrumented request). One captured error stops one
  synthetic event, so of two cold requests with the same method and path one can stand for the
  other. A capture without method and path, with a callback, or after the response still gives
  one duplicate. A cold `console.error(err)` followed by a 4xx sends a warning; a
  warm one sends nothing.
- The route template keeps segments made of plain words (`cuentas-por-pagar`,
  `corte_de_caja`, `corteDeCaja`, `v1`) so two static routes never share a key. It masks
  what looks like an id or a token: digits, UUIDs, hex, mixed or high-entropy strings,
  emails, `%` and `@`, and everything after a `tokenRoutePrefixes` prefix. A name inside a
  slug (`/clientes/juan-perez-lopez`) is not found by this check: list the code words in
  `staticSegments` (every other segment becomes `:id`) and the token routes in
  `tokenRoutePrefixes`. Every route with a secret token in its path must be in
  `tokenRoutePrefixes`: a short random token can look like a plain word.
- Limits per instance: errors once per 60 s per key, warnings once per 60 minutes per
  key (bounded maps). A repeat of the same failure in that time sends no new event, so the
  number of events is not the number of 5xx answers. The key holds the cause (name and a stable, redacted message),
  so two different failures of one route are two issues.
- Next control flow (`NEXT_REDIRECT`, `NEXT_NOT_FOUND`, `DYNAMIC_SERVER_USAGE` and
  similar digests), `AbortError` and client disconnects are not errors.
- After any capture the function stays alive to flush. Pass `getWaitUntil` so the
  module reads the platform `waitUntil` at finish time (the request context does not
  exist at install time). Without it the module just flushes. On Vercel:
  `getWaitUntil: () => { const c = globalThis[Symbol.for('@vercel/request-context')]?.get?.(); return c?.waitUntil?.bind(c); }`.
- Every capture passes its own level, tags and fingerprint in its capture context, so
  nothing leaks to the next event.

`@partrunner-ai/api-core/observability/client` is browser-safe (no `node:` import).

```ts
// instrumentation-client.ts
import * as Sentry from '@sentry/nextjs';
import {
  createUnexpectedErrorReporter,
  installApiJsonParseCapture,
} from '@partrunner-ai/api-core/observability/client';

export const reporter = createUnexpectedErrorReporter({
  sentry: { captureException: Sentry.captureException }, // or () => lazySdk, or { capture }
});
installApiJsonParseCapture({ reporter });
```

Pass the one function, not the whole `Sentry` namespace: the namespace keeps every SDK export
in the browser bundle (about +114 KB gzip in FDS).

```ts
// a screen
try { await save(); } catch (error) { reporter.reportUnexpected(error, { scope: 'weeks' }); /* show the message */ }
```

- `reportUnexpected` is the first statement of a catch block. It reports only
  `TypeError`, `SyntaxError`, `RangeError`, `ReferenceError` and zod errors, as a handled
  warning. It ignores network failures (`Failed to fetch`, `Load failed`,
  `NetworkError when attempting…`, Safari's `Fetch API cannot load <url> due to access control checks`,
  `cancelled`), `AbortError` and every other error
  class, so our own business errors never reach Sentry. One report per key per 60 s,
  20 per page load; it never throws. Pass a getter (`sentry: () => sdk`) or a `capture`
  function when the SDK loads lazily: calls made before it is ready wait in a queue of 20
  (`reporter.flushPending()` sends them).
- `installApiJsonParseCapture` reports a same-origin `/api/` answer with a 2xx status
  whose `Response.json()` fails with a `SyntaxError`:
  `API answer is not JSON: <METHOD if known> <route template> <status>`. The caller
  gets the original rejection unchanged; aborts, empty 204 answers and other origins are
  ignored; the body text is never read. A `SyntaxError` it reported is not reported again
  by `reportUnexpected`. The `SyntaxError` of a 4xx answer, or of a redirect that ends outside
  `/api/` (a login page), is expected: `reportUnexpected` ignores it too. A 404 or 405 page of
  our own `/api/` is a missing route, so `reportUnexpected` reports it. The method is known because it wraps `fetch` to note it
  (`trackFetchMethod: false` turns that off). It returns an uninstall function.

Vercel Node functions built on `withHandler` report the exceptions that the
500 envelope hides through `configureErrorReporter`. The reporter runs before
the 500 is written, because Vercel can freeze a function once its response
ends, and it may delay that response by at most 2 seconds:

```ts
import * as Sentry from '@sentry/node';
import { configureErrorReporter } from '@partrunner-ai/api-core/vercel';

configureErrorReporter(async ({ err, ctx }) => {
  Sentry.captureException(err, { tags: { handler: ctx } });
  await Sentry.flush(1500);
});
```

### Consumer contract

The hooks scrub event, transaction, span and breadcrumb bodies. They cannot
reach every channel the SDK sends, so an app that adopts these options also
accepts these rules:

- **Transaction and span names** come from sanitised or parameterised paths
  (`sanitizeUrl`, router patterns). The SDK copies a custom transaction name
  into the envelope header (dynamic sampling context) before any hook runs.
  Add `dynamicSamplingContextScrubber` to `integrations`: web-vital spans are
  named after DOM elements, not paths.
- **No personal data in DOM ids or class names.** The element path (`tag#id.class`)
  is kept, and the SDK also sends the raw LCP element id as `lcp.id`.
- **No attachments, no Session Replay, no screenshots, no user-feedback
  widget, no Sentry Logs or Metrics, no span streaming, no session
  tracking, no profiling.** Their payloads (including `profile` and
  `profile_chunk` items, which carry their own frame paths) bypass these
  hooks. Do not override
  `enableLogs`, `enableMetrics` or `traceLifecycle`. Build `integrations`
  with `withoutUnsafeIntegrations(defaults)`: it removes `BrowserSession`
  and `ProcessSession`, whose session envelopes carry the raw user agent.
- **`setUser({ id })` only.** Never set email, username or IP on the scope.
- **No `includeLocalVariables`** on Node. Frame variables are dropped, but
  they should not be collected at all.
- **Organization settings** in Sentry: data scrubber and default scrubbers on,
  "Prevent storing IP addresses" on. This is defence in depth, not proof:
  data that reaches Sentry has already left the app.
- **Proof before rollout:** `src/errorReporting.envelope.test.ts` runs the
  real SDK with a capturing transport and asserts that no fixture secret
  appears anywhere in the serialized envelopes. Each app's pilot repeats this
  check with its own integrations before it turns on its DSN.

Redaction is pattern- and key-based. Personal data in free text with no
recognisable shape (for example a person's name inside an exception message)
can still pass. Keep such data out of error messages.

`configureErrorReporter` state lives in the loaded module instance. Register it
from the same module format (ESM or CJS) and package copy that `withHandler`
uses. The 2-second bound limits asynchronous waiting only; a reporter that
blocks synchronously still blocks the response.

The app still owns SDK initialisation, integrations, source-map upload, user
identity, and any business context it adds. `redactSensitiveText`,
`sanitizeUrl` and `sanitizePath` are exported for apps that need the same rules
elsewhere, such as analytics `before_send` hooks.

## Security boundaries

- API keys are accepted only through `X-API-Key`.
- `withHandler` requires an explicit exact-origin allowlist.
- Rate limiting should run before API-key lookup.
- Each JWT caller supplies its own secret and audience policy.
- Password hashing requires the host to install `bcryptjs`.
- Exported Nexus schema and table identifiers are public runtime contracts;
  credentials and tenant data never belong in this package.

```ts
const report = withApiKeyAuth(async (_req, res) => {
  res.status(200).json({ success: true });
}, 'export');

export default withHandler(
  {
    ctx: 'api/reports',
    methods: ['GET'],
    allowedOrigins: ['https://app.example.com'],
  },
  async (req, res) => {
    if (!applyRateLimit(req, res)) return;
    return report(req, res);
  },
);
```

## Compatibility

The package targets Node runtimes and exposes both ESM and CommonJS builds.
`@supabase/supabase-js` is a peer dependency so the host owns the client
version.

Licensed under MIT. See `TRADEMARKS.md` for trademark terms.
