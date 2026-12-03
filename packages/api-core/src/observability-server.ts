/**
 * Node-only capture of the unexpected server errors of a Next (or any `node:http`)
 * app, with no edit in any route. Sentry is injected: this entry has no SDK
 * dependency. Its own subpath keeps `node:diagnostics_channel` and
 * `node:async_hooks` out of every browser and edge bundle.
 *
 * Per request it keeps a record (a `WeakMap` by request, and an
 * `AsyncLocalStorage` so code inside the handler finds it). When the response
 * finishes it reports by status:
 *
 *   >= 500  the last remembered error as an error (else a synthetic
 *           `HandledServerError`), the other distinct ones as warnings, 3 at most;
 *   < 400   up to 3 distinct remembered errors, as warnings;
 *   4xx     nothing.
 *
 * What is remembered from a `console.error` call: Error objects (also one level
 * inside a plain object), error-shaped objects (only `message` and `code`) and,
 * when the call holds no error at all, its first string argument as a
 * `LoggedError`. Text goes through the shared redaction and is cut short; every
 * other argument is never read. Events go through the SDK, so the app's
 * `beforeSend` and the shared scrubbers still run, and each capture carries its
 * own level, tags and fingerprint, so nothing leaks from one event to the next.
 * Nothing here throws into, delays or changes a response.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import dc from 'node:diagnostics_channel';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { scrubText, type UrlScrubOptions } from './errorReporting';
import {
  CAPTURE_WINDOW_MS,
  createReportLimiter,
  routeTemplate,
  stableMessage,
  type CaptureHintLike,
  type ReportLimiter,
} from './errorCaptureShared';

/** A Sentry event, reduced to what the processor reads. */
export interface ServerEventLike {
  level?: 'fatal' | 'error' | 'warning' | 'log' | 'info' | 'debug';
  exception?: { values?: Array<{ mechanism?: { type: string } }> };
}
export interface ServerEventHintLike {
  originalException?: unknown;
}
/** An event processor that keeps or drops (`null`) the event, whatever its full type. */
export type ServerEventProcessor = <E extends ServerEventLike>(
  event: E,
  hint: ServerEventHintLike
) => E | null;

/** The part of a Sentry SDK (`@sentry/nextjs`, `@sentry/node`) that this entry calls. */
export interface ServerErrorCaptureSentry {
  captureException(error: unknown, hint?: CaptureHintLike): unknown;
  flush(timeout?: number): PromiseLike<unknown>;
  /** Used when `getClient()` is absent or returns no client. */
  addEventProcessor?(processor: ServerEventProcessor): unknown;
  getClient?(): { addEventProcessor?(processor: ServerEventProcessor): unknown } | null | undefined;
}

/** A response that is an expected state, such as a 503 for a feature that is off. */
export interface IgnoredResponse {
  /** Upper case HTTP method. Any method when absent. */
  method?: string;
  /** Route template (`/api/weeks/:id/close`), exact text or a regular expression. */
  route: string | RegExp;
  /** Any status of 500 or more when absent. */
  status?: number;
}

export interface ServerErrorCaptureOptions extends UrlScrubOptions {
  sentry: ServerErrorCaptureSentry;
  /** Wrap `console.error` to remember errors. Default true. */
  hookConsole?: boolean;
  /** Path prefixes that are never reported. Default `/_vercel` and `/_next`. */
  ignorePathPrefixes?: readonly string[];
  /**
   * Responses that are expected, so a 5xx there is not reported. The channel
   * sees the status and the route but never the body, so an expected 503 (a
   * feature that is off) must be listed here.
   */
  ignore?: readonly IgnoredResponse[];
  /** Errors: one report per key in this window. Default 60 000 ms. */
  windowMs?: number;
  /** Warnings: one report per key in this window. Default 3 600 000 ms (60 minutes). */
  warningWindowMs?: number;
  /** Flush bound in ms. Default 2000. */
  flushTimeoutMs?: number;
  /** How long an error logged after the response waits for a late report of the same Error. Default 250 ms. */
  lateErrorDelayMs?: number;
  /**
   * Returns the platform `waitUntil`, read at finish time (the request context is not there at install
   * time). On Vercel: `() => globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil`
   * bound to its context, or `waitUntil` from `@vercel/functions`. Without it the flush still runs.
   */
  getWaitUntil?: () => WaitUntil | undefined;
  /** Clock, for tests. */
  now?: () => number;
}

export interface ServerErrorCaptureHandle {
  /** Removes the subscribers and the console hook. Meant for tests. */
  uninstall(): void;
}

interface RequestRecord {
  errors: Error[];
  /** An error or fatal exception event was captured in this request. */
  reported: boolean;
  /** Any exception event was captured in this request: flush before the function freezes. */
  captured: boolean;
  /** The response has finished: later logs are reported directly. */
  finished: boolean;
}

/** A request that logs more distinct errors than this keeps the first ones. */
const MAX_REMEMBERED_ERRORS = 20;
/** Reports of one request: the error plus warnings. */
const MAX_REPORTS_PER_REQUEST = 3;
const MAX_LOGGED_TEXT = 300;
const DEFAULT_IGNORED_PREFIXES: readonly string[] = ['/_vercel', '/_next'];
const WARNING_WINDOW_MS = 60 * 60_000;
const OWN_MECHANISMS = ['auto.http.handled-5xx', 'auto.http.logged-error'];

interface State {
  als: AsyncLocalStorage<RequestRecord>;
  remember(error: unknown, fromText?: boolean): void;
  handle: ServerErrorCaptureHandle;
}

// The state lives on a diagnostics channel object. The channel registry is process-wide, so a second
// copy of this module (HMR, a second bundle) finds the first install. The package artifact check
// rejects `globalThis`, so the registry is the shared place. A no-op subscriber keeps the channel alive.
const STATE_SLOT = Symbol.for('@partrunner-ai/api-core/server-error-capture');
const stateChannel = dc.channel('@partrunner-ai/api-core/server-error-capture') as unknown as Record<symbol, unknown>;
const keepAlive = (): void => undefined;

function getState(): State | undefined {
  return stateChannel[STATE_SLOT] as State | undefined;
}

function newRecord(): RequestRecord {
  return { errors: [], reported: false, captured: false, finished: false };
}

const CONTROL_FLOW_DIGESTS = [
  'NEXT_REDIRECT',
  'NEXT_NOT_FOUND',
  'NEXT_HTTP_ERROR_FALLBACK',
  'DYNAMIC_SERVER_USAGE',
  'BAILOUT_TO_CLIENT_SIDE_RENDERING',
  'NEXT_PRERENDER_INTERRUPTED',
  'HANGING_PROMISE_REJECTION',
];
const DISCONNECT_CODES = new Set([
  'ECONNRESET',
  'ECONNABORTED',
  'EPIPE',
  'ERR_STREAM_PREMATURE_CLOSE',
  'ERR_STREAM_DESTROYED',
  'ABORT_ERR',
]);

/** Next's control-flow errors, aborts and client disconnects are not failures. */
export function isIgnorableServerError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, message, digest, code } = error as {
    name?: unknown;
    message?: unknown;
    digest?: unknown;
    code?: unknown;
  };
  if (name === 'AbortError') return true;
  if (typeof code === 'string' && DISCONNECT_CODES.has(code)) return true;
  if (typeof digest === 'string' && CONTROL_FLOW_DIGESTS.some(d => digest.startsWith(d))) return true;
  if (typeof message === 'string') {
    if (CONTROL_FLOW_DIGESTS.some(d => message === d)) return true;
    if (message === 'aborted' || message === 'The operation was aborted') return true;
  }
  return false;
}

/** An Error named `LoggedError` that carries redacted, shortened text. */
function loggedError(text: string, scrub: UrlScrubOptions): Error {
  let safe: string;
  try {
    safe = scrubText(text.slice(0, MAX_LOGGED_TEXT * 2), scrub).slice(0, MAX_LOGGED_TEXT);
  } catch {
    safe = '[unreadable]';
  }
  const error = new Error(safe);
  error.name = 'LoggedError';
  // A stack that points into this package would only mislead.
  error.stack = `${error.name}: ${safe}`;
  return error;
}

function isPlain(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** An error-shaped plain object (Supabase `{ message, code }`): only those two fields are read. */
function errorShaped(value: unknown, scrub: UrlScrubOptions): Error | undefined {
  if (!isPlain(value)) return undefined;
  const { message, code } = value;
  if (typeof message !== 'string' || message === '') return undefined;
  if (typeof code !== 'string' && typeof code !== 'number') return undefined;
  const codeText = String(code).slice(0, 40);
  return loggedError(`${message} (code ${codeText})`, scrub);
}

/**
 * What a log call remembers: Error objects, also one level inside a plain
 * object; error-shaped objects; and, when there is none of those, the first
 * string argument (`fromText`).
 */
function rememberables(
  args: readonly unknown[],
  scrub: UrlScrubOptions
): { errors: Error[]; fromText: boolean } {
  const found: Error[] = [];
  for (const arg of args) {
    if (arg instanceof Error) {
      found.push(arg);
      continue;
    }
    if (!isPlain(arg)) continue;
    const shaped = errorShaped(arg, scrub);
    if (shaped) {
      found.push(shaped);
      continue;
    }
    for (const value of Object.values(arg)) {
      if (value instanceof Error) found.push(value);
      else {
        const inner = errorShaped(value, scrub);
        if (inner) found.push(inner);
      }
    }
  }
  if (found.length > 0) return { errors: found, fromText: false };
  const text = args.find((arg): arg is string => typeof arg === 'string' && arg.trim() !== '');
  return text ? { errors: [loggedError(text, scrub)], fromText: true } : { errors: [], fromText: false };
}

type WaitUntil = (promise: Promise<unknown>) => void;

function readWaitUntil(getWaitUntil: (() => WaitUntil | undefined) | undefined): WaitUntil | undefined {
  try {
    const waitUntil = getWaitUntil?.();
    return typeof waitUntil === 'function' ? waitUntil : undefined;
  } catch {
    return undefined;
  }
}

function causeKey(error: Error): string {
  return `${error.name}|${stableMessage(error.message)}`;
}

function isIgnoredResponse(
  rules: readonly IgnoredResponse[],
  method: string,
  route: string,
  status: number
): boolean {
  return rules.some(rule => {
    if (rule.method && rule.method.toUpperCase() !== method) return false;
    if (rule.status !== undefined && rule.status !== status) return false;
    return typeof rule.route === 'string' ? rule.route === route : rule.route.test(route);
  });
}

/**
 * Starts the capture. Idempotent: a second call (a hot reload, a repeated
 * `register()`) returns the handle of the first and changes nothing.
 */
export function installServerErrorCapture(
  options: ServerErrorCaptureOptions
): ServerErrorCaptureHandle {
  const existing = getState();
  if (existing) return existing.handle;

  const {
    sentry,
    hookConsole = true,
    ignorePathPrefixes = DEFAULT_IGNORED_PREFIXES,
    ignore = [],
    windowMs = CAPTURE_WINDOW_MS,
    warningWindowMs = WARNING_WINDOW_MS,
    flushTimeoutMs = 2000,
    lateErrorDelayMs = 250,
    getWaitUntil,
    now = Date.now,
    ...scrub
  } = options;
  const errorLimiter: ReportLimiter = createReportLimiter(windowMs, now);
  const warningLimiter: ReportLimiter = createReportLimiter(warningWindowMs, now);
  const als = new AsyncLocalStorage<RequestRecord>();
  const records = new WeakMap<object, RequestRecord>();
  /** Error objects that Sentry already took, from anyone: nobody sends them twice. */
  const sentErrors = new WeakSet<object>();

  const capture = (error: Error, hint: CaptureHintLike): void => {
    try {
      sentErrors.add(error);
      // Each event carries its own context: nothing leaks from one event to the next.
      sentry.captureException(error, hint);
    } catch {
      /* a report never breaks a request */
    }
  };

  /** Keeps the function alive until the events are sent. Never rejects. */
  const flush = (): void => {
    try {
      const pending = Promise.resolve(sentry.flush(flushTimeoutMs)).catch(() => false);
      readWaitUntil(getWaitUntil)?.(pending);
    } catch {
      /* flush is best effort */
    }
  };

  const hintFor = (
    mechanism: string,
    level: 'error' | 'warning',
    fingerprint: string[],
    tags: Record<string, string>
  ): CaptureHintLike => ({
    mechanism: { type: mechanism, handled: true },
    captureContext: { level, tags: { handled: 'true', ...tags }, fingerprint },
  });

  const warn = (error: Error, key: string[], tags: Record<string, string>): boolean => {
    if (!warningLimiter.claim(key)) return false;
    capture(error, hintFor('auto.http.logged-error', 'warning', key, tags));
    return true;
  };

  let inRemember = false;
  const remember = (error: unknown, fromText = false): void => {
    if (inRemember) return;
    inRemember = true;
    try {
      if (!(error instanceof Error) || isIgnorableServerError(error)) return;
      const record = als.getStore();
      if (record && !record.finished) {
        const key = causeKey(error);
        const known = record.errors.some(e => e === error || (fromText && causeKey(e) === key));
        if (!known && record.errors.length < MAX_REMEMBERED_ERRORS) record.errors.push(error);
        return;
      }
      // Text alone is reported only while a request can still carry it.
      if (fromText) return;
      // Outside any request, or after the response finished: report directly, as a warning.
      const key = ['logged-error-direct', error.name, stableMessage(error.message)];
      const send = (): void => {
        // Next logs an error that onRequestError reports: a late event of the same Error wins.
        if (sentErrors.has(error)) return;
        if (warn(error, key, { scope: record ? 'after-response' : 'outside-request' })) flush();
      };
      if (record && lateErrorDelayMs > 0) {
        const delayed = new Promise<void>(resolve => {
          const timer = setTimeout(() => {
            try {
              send();
            } finally {
              resolve();
            }
          }, lateErrorDelayMs);
          timer.unref?.();
        });
        readWaitUntil(getWaitUntil)?.(delayed);
      } else {
        send();
      }
    } catch {
      /* remembering never breaks logging */
    } finally {
      inRemember = false;
    }
  };

  const processor: ServerEventProcessor = (event, hint) => {
    try {
      if (!event.exception?.values?.length) return event;
      const original = hint?.originalException;
      const ours = event.exception.values.some(v =>
        OWN_MECHANISMS.includes(v.mechanism?.type ?? '')
      );
      // The same Error was already sent by this module: drop the later, duplicate event.
      if (!ours && original && typeof original === 'object' && sentErrors.has(original)) return null;
      const record = als.getStore();
      if (record) {
        record.captured = true;
        if (event.level === undefined || event.level === 'error' || event.level === 'fatal') {
          record.reported = true;
        }
      }
      if (original && typeof original === 'object') sentErrors.add(original);
    } catch {
      /* the processor only observes */
    }
    return event;
  };
  try {
    const client = sentry.getClient?.();
    if (client?.addEventProcessor) client.addEventProcessor(processor);
    else sentry.addEventProcessor?.(processor);
  } catch {
    /* without the processor a thrown error may be reported twice: acceptable */
  }

  const onStart = (message: unknown): void => {
    try {
      const { request } = message as { request?: object };
      if (!request) return;
      const record = newRecord();
      records.set(request, record);
      // The handler runs in this same execution context, right after this call.
      als.enterWith(record);
    } catch {
      /* never break the request */
    }
  };

  const onFinish = (message: unknown): void => {
    try {
      const { request, response } = message as { request?: IncomingMessage; response?: ServerResponse };
      if (!request || !response) return;
      // The first cold request can miss `start`: then there are no remembered errors.
      const record = records.get(request) ?? newRecord();
      records.delete(request);
      record.finished = true;
      const status = response.statusCode;
      const rawUrl = request.url ?? '';
      const rawPath = rawUrl.split('?')[0] ?? '';
      if (ignorePathPrefixes.some(prefix => rawPath.startsWith(prefix))) return;
      const method = /^[A-Z]{3,7}$/.test(request.method ?? '') ? (request.method as string) : 'GET';
      const route = routeTemplate(rawUrl, scrub);
      const tags = { status: String(status), route };
      let didCapture = record.captured;

      // The distinct remembered errors that nobody sent yet, the latest first.
      const fresh: Error[] = [];
      const seen = new Set<string>();
      for (let i = record.errors.length - 1; i >= 0; i -= 1) {
        const error = record.errors[i] as Error;
        const key = causeKey(error);
        if (sentErrors.has(error) || seen.has(key)) continue;
        seen.add(key);
        fresh.push(error);
      }

      let warnings: Error[] = [];
      if (status >= 500) {
        if (!record.reported && !isIgnoredResponse(ignore, method, route, status)) {
          let primary = fresh[0];
          warnings = fresh.slice(1, MAX_REPORTS_PER_REQUEST);
          if (!primary) {
            primary = new Error(`HTTP ${status} ${method} ${route}`);
            primary.name = 'HandledServerError';
            // A stack that points into this package would only mislead.
            primary.stack = `${primary.name}: ${primary.message}`;
          }
          // The cause is part of the key: two failures of one route are two issues.
          const fingerprint = ['handled-5xx', method, route, String(status), causeKey(primary)];
          if (errorLimiter.claim(fingerprint)) {
            capture(primary, hintFor('auto.http.handled-5xx', 'error', fingerprint, tags));
            didCapture = true;
          }
        }
      } else if (status < 400) {
        warnings = fresh.slice(0, MAX_REPORTS_PER_REQUEST);
      }
      for (const error of warnings) {
        if (warn(error, ['logged-error', method, route, causeKey(error)], tags)) didCapture = true;
      }
      if (didCapture) flush();
    } catch {
      /* never break the response */
    }
  };

  dc.subscribe('http.server.request.start', onStart);
  dc.subscribe('http.server.response.finish', onFinish);

  let originalConsoleError: typeof console.error | undefined;
  let hookedConsoleError: typeof console.error | undefined;
  if (hookConsole) {
    originalConsoleError = console.error;
    const original = originalConsoleError;
    hookedConsoleError = function (this: unknown, ...args: unknown[]) {
      try {
        const { errors, fromText } = rememberables(args, scrub);
        for (const error of errors) remember(error, fromText);
      } catch {
        /* never break logging */
      }
      return original.apply(this, args as []);
    };
    console.error = hookedConsoleError;
  }

  const handle: ServerErrorCaptureHandle = {
    uninstall() {
      dc.unsubscribe('http.server.request.start', onStart);
      dc.unsubscribe('http.server.response.finish', onFinish);
      if (hookedConsoleError && console.error === hookedConsoleError && originalConsoleError) {
        console.error = originalConsoleError;
      }
      dc.unsubscribe('@partrunner-ai/api-core/server-error-capture', keepAlive);
      delete stateChannel[STATE_SLOT];
    },
  };
  dc.subscribe('@partrunner-ai/api-core/server-error-capture', keepAlive);
  stateChannel[STATE_SLOT] = { als, remember, handle };
  return handle;
}

/**
 * For loggers that do not write through `console.error` (pino): remember an
 * Error in the current request, or report it as a warning outside any request.
 * Does nothing before `installServerErrorCapture`. Never throws.
 */
export function rememberError(error: unknown): void {
  try {
    getState()?.remember(error);
  } catch {
    /* never break logging */
  }
}
