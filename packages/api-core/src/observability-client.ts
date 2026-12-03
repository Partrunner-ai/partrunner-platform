/**
 * Browser-safe capture of the failures a screen's `catch` block would hide:
 *
 *  - `createUnexpectedErrorReporter` reports programming and contract failures
 *    (`TypeError`, `SyntaxError`, `RangeError`, `ReferenceError`, zod errors) as
 *    warnings, and ignores network failures, aborts and our own business errors;
 *  - `installApiJsonParseCapture` reports a 2xx answer of our own `/api/` that is
 *    not JSON, once, at `Response.prototype.json()`, and marks the parse failure of
 *    a 4xx page or a login redirect as expected, so `reportUnexpected` ignores it.
 *
 * Sentry is injected: this entry has no SDK dependency and no `node:` import.
 * Both reports go through the SDK, so the app's `beforeSend` and the shared
 * scrubbers still run. Neither function throws, and neither changes what the
 * caller of `json()` or of a `catch` block sees.
 */
import type { UrlScrubOptions } from './errorReporting';
import {
  CAPTURE_WINDOW_MS,
  createReportLimiter,
  routeTemplate,
  stableMessage,
  type CaptureHintLike,
} from './errorCaptureShared';

/** The part of a Sentry browser SDK that this entry calls. */
export interface ClientErrorCaptureSentry {
  captureException(error: unknown, hint?: CaptureHintLike): unknown;
}

/** A lazy capture function: the app queues the call until its SDK has loaded. */
export type LazyCapture = (error: unknown, hint: CaptureHintLike) => void;

export interface UnexpectedErrorReporterOptions {
  /**
   * The SDK, or a getter that returns it (or nothing while it loads). Reports
   * made while the getter returns nothing wait in a small queue (at most 20)
   * and go out on the next call, or on `flushPending()`.
   */
  sentry?: ClientErrorCaptureSentry | (() => ClientErrorCaptureSentry | null | undefined);
  /** Used instead of `sentry` when the app already queues calls until its SDK is ready. */
  capture?: LazyCapture;
  /** One report per key in this window. Default 60 000 ms. */
  windowMs?: number;
  /** At most this many reports per page load. Default 20. */
  maxPerPageLoad?: number;
  /** Extra rule: return true for an error that is expected (never reported). */
  isExpected?: (error: unknown) => boolean;
  /** Clock, for tests. */
  now?: () => number;
}

export interface ReportOptions {
  /** A short name of the screen or flow: it becomes the `scope` tag. */
  scope?: string;
}

export interface UnexpectedErrorReporter {
  /** First statement of a catch block. Never throws; returns true when it reported. */
  reportUnexpected(error: unknown, options?: ReportOptions): boolean;
  /** Reports an Error that the caller already knows is a failure, with its own key. */
  reportFailure(
    error: Error,
    options: { level: 'warning' | 'error'; fingerprint: string[]; tags?: Record<string, string>; mechanism: string }
  ): boolean;
  /** Sends the reports that waited for the SDK, when it is ready now. */
  flushPending(): void;
}

const PROGRAMMING_ERROR_NAMES = new Set([
  'TypeError',
  'SyntaxError',
  'RangeError',
  'ReferenceError',
  'ZodError',
]);

/**
 * Network failures of Chrome, Safari and Firefox, and cancelled requests, as WHOLE messages. A search
 * inside the text would hide real bugs ("reading 'cancelled'", `order.canceled_at`).
 */
const NETWORK_FAILURE_MESSAGE = new RegExp(
  '^(' +
    [
      'failed to fetch',
      'fetch api cannot load \\S+ due to access control checks',
      'load failed',
      'networkerror when attempting to fetch resource',
      'network request failed',
      'network error',
      'the network connection was lost',
      'the internet connection appears to be offline',
      'fetch failed',
      'error in input stream',
      'the request timed out',
      'could not connect to the server',
      'a server with the specified hostname could not be found',
      'importing a module script failed',
      'failed to fetch dynamically imported module:.*',
      'error loading dynamically imported module:.*',
      'cancell?ed',
      'cancelado',
      'se ha perdido la conexi[oó]n de red',
      'aborted',
      'request aborted',
      '(the )?(operation|user) (was )?aborted( a request)?',
      'signal is aborted without reason',
    ].join('|') +
    ')( \\(.*\\))?\\.?$',
  'i'
);

function isNetworkFailureMessage(message: string): boolean {
  return NETWORK_FAILURE_MESSAGE.test(message.trim());
}

const MAX_PENDING = 20;

/** Errors that `installApiJsonParseCapture` reported, or knows are expected: the catch block must not report them. */
const settledParseErrors = new WeakSet<object>();

function errorName(error: unknown): string {
  if (error && typeof error === 'object') {
    const name = (error as { name?: unknown }).name;
    if (typeof name === 'string') return name;
  }
  return '';
}

/**
 * True for a programming or contract failure: `TypeError`, `SyntaxError`,
 * `RangeError`, `ReferenceError` or a zod error. False for network failures,
 * aborts, anything else (our own business errors included) and non-errors.
 */
export function isUnexpectedProgrammingError(error: unknown): boolean {
  try {
    if (!error || typeof error !== 'object') return false;
    const name = errorName(error);
    if (name === 'AbortError') return false;
    if (!PROGRAMMING_ERROR_NAMES.has(name)) return false;
    if (name === 'ZodError') return true;
    const message = (error as { message?: unknown }).message;
    return !(typeof message === 'string' && isNetworkFailureMessage(message));
  } catch {
    return false;
  }
}

export function createUnexpectedErrorReporter(
  options: UnexpectedErrorReporterOptions
): UnexpectedErrorReporter {
  const {
    sentry,
    capture,
    windowMs = CAPTURE_WINDOW_MS,
    maxPerPageLoad = 20,
    isExpected,
    now,
  } = options;
  const limiter = createReportLimiter(windowMs, now);
  let sent = 0;
  const pending: Array<{ error: unknown; hint: CaptureHintLike }> = [];

  const resolveSdk = (): ClientErrorCaptureSentry | null => {
    if (!sentry) return null;
    const sdk = typeof sentry === 'function' ? sentry() : sentry;
    return sdk ?? null;
  };

  /** Returns false when the SDK is not ready yet. */
  const send = (error: unknown, hint: CaptureHintLike): boolean => {
    if (capture) {
      capture(error, hint);
      return true;
    }
    const sdk = resolveSdk();
    if (!sdk) return false;
    sdk.captureException(error, hint);
    return true;
  };

  const flushPending = (): void => {
    try {
      while (pending.length > 0) {
        const next = pending[0] as { error: unknown; hint: CaptureHintLike };
        if (!send(next.error, next.hint)) return;
        pending.shift();
      }
    } catch {
      pending.length = 0;
    }
  };

  const deliver = (error: Error, hint: CaptureHintLike, key: readonly string[]): boolean => {
    try {
      flushPending();
      if (sent >= maxPerPageLoad) return false;
      if (!limiter.claim(key)) return false;
      sent += 1;
      if (!send(error, hint) && pending.length < MAX_PENDING) pending.push({ error, hint });
      return true;
    } catch {
      return false;
    }
  };

  return {
    reportUnexpected(error, reportOptions = {}) {
      try {
        if (!isUnexpectedProgrammingError(error)) return false;
        if (settledParseErrors.has(error as object)) return false;
        if (isExpected?.(error)) return false;
        const err = error as Error;
        const scope = typeof reportOptions.scope === 'string' ? reportOptions.scope.slice(0, 80) : '';
        return deliver(
          err,
          {
            mechanism: { type: 'auto.ui.unexpected-error', handled: true },
            captureContext: {
              level: 'warning',
              tags: { handled: 'true', unexpected: 'true', ...(scope ? { scope } : {}) },
            },
          },
          ['unexpected-ui', scope, err.name, stableMessage(err.message)]
        );
      } catch {
        return false;
      }
    },
    reportFailure(error, failure) {
      return deliver(
        error,
        {
          mechanism: { type: failure.mechanism, handled: true },
          captureContext: {
            level: failure.level,
            tags: { handled: 'true', ...failure.tags },
            fingerprint: failure.fingerprint,
          },
        },
        failure.fingerprint
      );
    },
    flushPending,
  };
}

// ── Response.json() ─────────────────────────────────────────────────────────

/** The members of the DOM that this entry uses (the package compiles without DOM types). */
interface ResponseLike {
  status: number;
  url: string;
  redirected?: boolean;
  headers?: { get(name: string): string | null };
}
interface ResponseConstructorLike {
  prototype: { json: (this: ResponseLike) => Promise<unknown> };
}
type FetchLike = (input: unknown, init?: unknown) => Promise<unknown>;

export interface ApiJsonParseCaptureOptions extends UrlScrubOptions {
  /** Shares the page-load budget with `reportUnexpected`. Built from `sentry` when absent. */
  reporter?: UnexpectedErrorReporter;
  sentry?: UnexpectedErrorReporterOptions['sentry'];
  capture?: LazyCapture;
  /** Our own origin. Default `location.origin`. Only `<origin>/api/` answers are checked. */
  origin?: string;
  /** Record the method of each `fetch` to name it in the report. Default true. */
  trackFetchMethod?: boolean;
}

const INSTALLED = Symbol.for('@partrunner-ai/api-core/api-json-parse-capture');

// The browser globals this entry touches, declared here because the package compiles without DOM
// types. They are bare names on purpose: the package artifact check rejects `globalThis` aliases.
declare let Response: ResponseConstructorLike | undefined;
declare let fetch: FetchLike | undefined;
declare const location: { origin?: string } | undefined;

/**
 * Reports a same-origin `/api/` answer with a 2xx status whose `json()` fails
 * with a `SyntaxError`: `API answer is not JSON: GET /api/x 200`. The original
 * rejection reaches the caller unchanged. The failure of a 4xx page (except a 404 or 405
 * of our own API) or of a login redirect is marked as expected for `reportUnexpected`.
 * Aborts and an empty 204 are ignored,
 * and the body text is never read or sent. Idempotent. Returns an uninstall function.
 */
export function installApiJsonParseCapture(
  options: ApiJsonParseCaptureOptions = {}
): () => void {
  const ResponseCtor = typeof Response === 'undefined' ? undefined : Response;
  if (!ResponseCtor?.prototype || typeof ResponseCtor.prototype.json !== 'function') return () => {};
  const existing = (ResponseCtor.prototype.json as unknown as Record<symbol, unknown>)[INSTALLED];
  if (typeof existing === 'function') return existing as () => void;

  const reporter =
    options.reporter ??
    createUnexpectedErrorReporter({ sentry: options.sentry, capture: options.capture });
  const origin = (options.origin ?? (typeof location === 'undefined' ? undefined : location?.origin) ?? '').replace(/\/+$/, '');
  const methods = new WeakMap<object, string>();

  const originalJson = ResponseCtor.prototype.json;
  const patchedJson = function (this: ResponseLike): Promise<unknown> {
    const result = originalJson.call(this);
    try {
      return result.then(undefined, (error: unknown) => {
        try {
          inspect(this, error);
        } catch {
          /* the capture never replaces the caller's rejection */
        }
        throw error;
      });
    } catch {
      return result;
    }
  };

  const inspect = (response: ResponseLike, error: unknown): void => {
    if (errorName(error) !== 'SyntaxError') return;
    const { status, url, redirected } = response;
    const isOwnApi = !!origin && typeof url === 'string' && url.startsWith(`${origin}/api/`);
    // Expected, not a bug of the screen: a 4xx page (413, 401) or a redirect to the login page.
    // A 404 or 405 page of our own API is a route that does not exist, so the catch block reports it.
    const isMissingRoute = isOwnApi && (status === 404 || status === 405);
    const isExpected4xx = status >= 400 && status <= 499 && !isMissingRoute;
    const isLoginRedirect = redirected === true && !!origin && !isOwnApi && status < 400;
    if (isExpected4xx || isLoginRedirect) {
      settledParseErrors.add(error as object);
      return;
    }
    if (!(status >= 200 && status <= 299) || status === 204 || status === 205) return;
    if (!isOwnApi) return;
    const method = methods.get(response);
    const route = routeTemplate(url, options);
    const message = `API answer is not JSON: ${method ? `${method} ` : ''}${route} ${status}`;
    const failure = new Error(message);
    failure.name = 'ApiNotJsonError';
    failure.stack = `${failure.name}: ${message}`;
    settledParseErrors.add(error as object);
    reporter.reportFailure(failure, {
      level: 'error',
      mechanism: 'auto.http.api-not-json',
      fingerprint: ['api-not-json', method ?? 'UNKNOWN', route, String(status)],
      tags: { status: String(status), route },
    });
  };

  const originalFetch = typeof fetch === 'undefined' ? undefined : fetch;
  let patchedFetch: FetchLike | undefined;
  if (options.trackFetchMethod !== false && typeof originalFetch === 'function') {
    patchedFetch = function (this: unknown, input: unknown, init?: unknown) {
      const result = originalFetch.call(this, input, init);
      try {
        const fromInit = (init as { method?: unknown } | undefined)?.method;
        const fromInput = (input as { method?: unknown } | null | undefined)?.method;
        const raw = typeof fromInit === 'string' ? fromInit : typeof fromInput === 'string' ? fromInput : 'GET';
        const method = raw.toUpperCase();
        if (/^[A-Z]{3,7}$/.test(method)) {
          return result.then(response => {
            try {
              if (response && typeof response === 'object') methods.set(response, method);
            } catch {
              /* method is optional */
            }
            return response;
          });
        }
      } catch {
        /* fall through to the untouched promise */
      }
      return result;
    };
    fetch = patchedFetch;
  }

  ResponseCtor.prototype.json = patchedJson;
  const uninstall = (): void => {
    if (ResponseCtor.prototype.json === patchedJson) ResponseCtor.prototype.json = originalJson;
    if (patchedFetch && fetch === patchedFetch && originalFetch) fetch = originalFetch;
  };
  (patchedJson as unknown as Record<symbol, unknown>)[INSTALLED] = uninstall;
  return uninstall;
}
