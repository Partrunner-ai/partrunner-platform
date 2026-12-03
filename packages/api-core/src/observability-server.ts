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
import type { Socket } from 'node:net';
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
  captureContext?: unknown;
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
  /** Read for the level that a scope will give to an event (`withScope(s => s.setLevel(...))`). */
  getCurrentScope?(): { getScopeData?(): { level?: unknown } } | undefined;
  getIsolationScope?(): { getScopeData?(): { level?: unknown } } | undefined;
  getClient?():
    | {
        addEventProcessor?(processor: ServerEventProcessor): unknown;
        /** `preprocessEvent` runs inside `captureException`, before any async processor. */
        // The SDK types `on` as overloads per hook; this entry calls it with 'preprocessEvent' only.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        on?(hook: any, callback: any): unknown;
      }
    | null
    | undefined;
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
  /**
   * Report a text-only log (no Error, no error-shaped object) of a request that ended below 400.
   * Default false: free text can hold names. A 5xx still uses text as the error when nothing else exists.
   */
  reportTextLogs?: boolean;
  /** The route words that are code. When set, every other path segment is masked as `:id`. */
  staticSegments?: readonly string[];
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
  /** The response has finished or closed: later logs are reported directly. */
  finished: boolean;
  /** The client left before the response finished. */
  disconnected: boolean;
}

/** A request that logs more distinct errors than this keeps the first ones. */
const MAX_REMEMBERED_ERRORS = 20;
/** Reports of one request: the error plus warnings. */
const MAX_REPORTS_PER_REQUEST = 3;
const MAX_LOGGED_TEXT = 300;
/** Captured errors that wait for their request without a record: only a cold start makes them. */
const MAX_UNLINKED_CAPTURES = 50;
const DEFAULT_IGNORED_PREFIXES: readonly string[] = ['/_vercel', '/_next'];
const WARNING_WINDOW_MS = 60 * 60_000;
const OWN_MECHANISMS = ['auto.http.handled-5xx', 'auto.http.logged-error'];

interface State {
  als: AsyncLocalStorage<RequestRecord>;
  remember(error: unknown, rank?: number): void;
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
  return { errors: [], reported: false, captured: false, finished: false, disconnected: false };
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
// Stream codes that only a closed request or response produces.
const STREAM_CLOSE_CODES = new Set(['ERR_STREAM_PREMATURE_CLOSE', 'ERR_STREAM_DESTROYED']);
const RESET_CODES = new Set(['ECONNRESET', 'ECONNABORTED', 'EPIPE']);

/** A socket reset or a broken pipe: a client disconnect only when the client left this request. */
export function isConnectionResetError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' && RESET_CODES.has(code);
}

/**
 * What a client that left leaves behind: a reset, a broken pipe, an abort of `req.signal`
 * (`AbortError`, Next's `ResponseAborted`). Expected only when the client left: an abort from our
 * own timeout on a live request is a real failure.
 */
export function isClientLeftError(error: unknown): boolean {
  if (isConnectionResetError(error)) return true;
  if (!error || typeof error !== 'object') return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === 'AbortError' || name === 'ResponseAborted') return true;
  return message === 'aborted' || message === 'The operation was aborted';
}

/** Next's control-flow errors and stream closes are not failures. */
export function isIgnorableServerError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { message, digest, code } = error as { message?: unknown; digest?: unknown; code?: unknown };
  if (typeof code === 'string' && STREAM_CLOSE_CODES.has(code)) return true;
  if (typeof digest === 'string' && CONTROL_FLOW_DIGESTS.some(d => digest.startsWith(d))) return true;
  return typeof message === 'string' && CONTROL_FLOW_DIGESTS.some(d => message === d);
}

/**
 * The whole text is a warning: `(node:4) [DEP0169] DeprecationWarning: …`, as Node prints it, or a
 * warning's stack. A real cause can quote one on a later line.
 */
const PROCESS_WARNING_TEXT =
  /^\(node:\d+\) (?:\[[^\]\s]+\] )?(?!UnhandledPromiseRejectionWarning)[^\s:]+: |^(?!UnhandledPromiseRejection)[A-Z]\w*Warning: /;

/**
 * A process warning (`MaxListenersExceededWarning`, `DeprecationWarning`). Node prints it through
 * `console.error` in the context of whichever request triggered it: it is never the cause of a 5xx.
 */
function isProcessWarning(error: Error): boolean {
  if (error.name === 'LoggedError') return PROCESS_WARNING_TEXT.test(error.message);
  return /^\w*Warning$/.test(error.name) && error.name !== 'UnhandledPromiseRejectionWarning';
}

/** The open requests of each socket, with what to run when the client leaves. */
const openRequests = new WeakMap<object, Map<object, () => void>>();

/**
 * Runs `onClose` when the socket closes before `unwatchClose`. One listener for each socket, shared by
 * its keep-alive requests and by every install: a listener on the response would count against the 10
 * that the app and its framework may add there.
 */
function watchClose(socket: Socket, request: object, onClose: () => void): void {
  let open = openRequests.get(socket);
  if (!open) {
    const requests = new Map<object, () => void>();
    open = requests;
    openRequests.set(socket, requests);
    socket.once('close', () => {
      const left = [...requests.values()];
      requests.clear();
      for (const run of left) run();
    });
  }
  open.set(request, onClose);
}

function unwatchClose(request: IncomingMessage): void {
  if (request.socket) openRequests.get(request.socket)?.delete(request);
}

/** `GET /api/x`, without query: links a captured error to a request that has no record. */
function requestKey(method: unknown, url: unknown): string | undefined {
  if (typeof method !== 'string' || typeof url !== 'string' || url === '') return undefined;
  // No `new URL`: it throws for `//`, and a request target can be anything.
  const path = url.replace(/^https?:\/\/[^/?#]*/i, '').split(/[?#]/)[0];
  return `${method.toUpperCase()} ${path || '/'}`;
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

/** How much an entry is worth as the main error: text 0, an error-shaped object 1, an Error 2. */
type Ranked = { error: Error; rank: number };

/**
 * What a log call remembers: Error objects, also one level inside a plain
 * object; error-shaped objects; and, when there is none of those, the first
 * string argument (rank 0).
 */
function rememberables(args: readonly unknown[], scrub: UrlScrubOptions): Ranked[] {
  const found: Ranked[] = [];
  for (const arg of args) {
    if (arg instanceof Error) {
      found.push({ error: arg, rank: 2 });
      continue;
    }
    if (!isPlain(arg)) continue;
    const shaped = errorShaped(arg, scrub);
    if (shaped) {
      found.push({ error: shaped, rank: 1 });
      continue;
    }
    for (const value of Object.values(arg)) {
      if (value instanceof Error) found.push({ error: value, rank: 2 });
      else {
        const inner = errorShaped(value, scrub);
        if (inner) found.push({ error: inner, rank: 1 });
      }
    }
  }
  if (found.length > 0) return found;
  const text = args.find((arg): arg is string => typeof arg === 'string' && arg.trim() !== '');
  return text ? [{ error: loggedError(text, scrub), rank: 0 }] : [];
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
    reportTextLogs = false,
    staticSegments,
    getWaitUntil,
    now = Date.now,
    ...scrub
  } = options;
  const errorLimiter: ReportLimiter = createReportLimiter(windowMs, now);
  const warningLimiter: ReportLimiter = createReportLimiter(warningWindowMs, now);
  const als = new AsyncLocalStorage<RequestRecord>();
  const records = new WeakMap<object, RequestRecord>();
  const ranks = new WeakMap<Error, number>();
  /** Error objects that Sentry already took, from anyone: nobody sends them twice. */
  const sentErrors = new WeakSet<object>();
  let active = true;
  /** True while this module is inside its own `captureException` call. */
  let capturing = false;
  const causeKey = (error: Error): string => `${error.name}|${stableMessage(error.message, scrub)}`;
  const routeOptions = { ...scrub, staticSegments };

  const capture = (error: Error, hint: CaptureHintLike): void => {
    capturing = true;
    try {
      // Each event carries its own context: nothing leaks from one event to the next.
      sentry.captureException(error, hint);
      sentErrors.add(error);
    } catch {
      /* a report never breaks a request */
    } finally {
      capturing = false;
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

  const scopeLevel = (): unknown => {
    try {
      return (
        sentry.getCurrentScope?.()?.getScopeData?.().level ?? sentry.getIsolationScope?.()?.getScopeData?.().level
      );
    } catch {
      return undefined;
    }
  };

  /**
   * Error-level events captured outside any record, by method and path. A request that began before
   * the install takes its entry when it ends, so one captured error stops one synthetic event at most.
   */
  const capturedCold = new Set<string>();
  const markCold = (): void => {
    type ScopeData = {
      contexts?: { nextjs?: { request_path?: unknown } };
      sdkProcessingMetadata?: { normalizedRequest?: { method?: unknown; url?: unknown } };
    };
    let method: unknown;
    let url: unknown;
    for (const scope of [sentry.getCurrentScope?.(), sentry.getIsolationScope?.()]) {
      const data = scope?.getScopeData?.() as ScopeData | undefined;
      const request = data?.sdkProcessingMetadata?.normalizedRequest;
      // `onRequestError` of Next gives the path in its own context, and only the method in the request.
      url ??= data?.contexts?.nextjs?.request_path ?? request?.url;
      method ??= request?.method;
    }
    const key = requestKey(method, url);
    if (key && capturedCold.size < MAX_UNLINKED_CAPTURES) capturedCold.add(key);
  };

  /** Hints of events whose level a callback decides later: the record waits for `beforeSendEvent`. */
  const pendingLevel = new WeakMap<object, RequestRecord>();
  const isErrorLevel = (level: unknown): boolean => level === undefined || level === 'error' || level === 'fatal';

  /**
   * The level the event will have. At `preprocessEvent` the scope is not applied yet, so the event
   * still says `error`: read the capture context (object or Scope), then the current and isolation
   * scope. A callback form is never run here (it may have side effects): its level is unknown.
   */
  const effectiveLevel = (event: ServerEventLike, hint: ServerEventHintLike): { level?: unknown; unknown: boolean } => {
    const context = hint?.captureContext as
      | { level?: unknown; getScopeData?: () => { level?: unknown } }
      | ((...args: never[]) => unknown)
      | null
      | undefined;
    if (typeof context === 'function') return { unknown: true };
    if (context && typeof context === 'object') {
      const fromContext = context.level ?? context.getScopeData?.().level;
      if (fromContext !== undefined) return { level: fromContext, unknown: false };
    }
    const fromScope = scopeLevel();
    return { level: fromScope ?? event.level, unknown: false };
  };

  /**
   * Runs inside `captureException` (the `preprocessEvent` hook), so the record and `sentErrors`
   * are set before the call returns. It only marks: it never drops an event. A level that only a
   * callback knows is corrected at `beforeSendEvent`; until then the record is not "reported", so a
   * 5xx may add a duplicate instead of losing its error-level event.
   */
  const observe = (event: ServerEventLike, hint: ServerEventHintLike): void => {
    try {
      if (!active || !event?.exception?.values?.length) return;
      const original = hint?.originalException;
      if (original && typeof original === 'object') sentErrors.add(original);
      const own = event.exception.values.some(v => OWN_MECHANISMS.includes(v.mechanism?.type ?? ''));
      if (capturing || own) return;
      const record = als.getStore();
      const { level, unknown } = effectiveLevel(event, hint);
      if (!record) {
        // The request began before the install. With no method and path its 5xx always sends.
        if (!unknown && isErrorLevel(level)) markCold();
        return;
      }
      record.captured = true;
      if (unknown) {
        if (hint && typeof hint === 'object') pendingLevel.set(hint, record);
      } else if (isErrorLevel(level)) {
        record.reported = true;
      }
    } catch {
      /* the observer only observes */
    }
  };

  /** The final event: the scope is applied, so the callback form has run. */
  const observeFinal = (event: ServerEventLike, hint: ServerEventHintLike): void => {
    try {
      if (!active || !hint || typeof hint !== 'object') return;
      const record = pendingLevel.get(hint);
      if (!record) return;
      pendingLevel.delete(hint);
      if (isErrorLevel(event?.level)) record.reported = true;
    } catch {
      /* the observer only observes */
    }
  };

  let inRemember = false;
  const remember = (error: unknown, rank = 2): void => {
    if (!active || inRemember) return;
    inRemember = true;
    try {
      if (!(error instanceof Error) || isIgnorableServerError(error) || isProcessWarning(error)) return;
      const record = als.getStore();
      // The client left: what its leaving causes (reset, broken pipe, abort) is expected.
      if (record?.disconnected && isClientLeftError(error)) return;
      if (record && !record.finished) {
        const key = causeKey(error);
        const known = record.errors.some(e => e === error || (rank === 0 && causeKey(e) === key));
        if (!known && record.errors.length < MAX_REMEMBERED_ERRORS) {
          record.errors.push(error);
          ranks.set(error, Math.max(rank, ranks.get(error) ?? 0));
        }
        return;
      }
      // Text alone is reported only while a request can still carry it.
      if (rank === 0) return;
      // Outside any request, or after the response finished: report directly, as a warning.
      const key = ['logged-error-direct', error.name, stableMessage(error.message, scrub)];
      const send = (): void => {
        if (!active) return;
        // Next logs an error that onRequestError reports: a late event of the same Error wins.
        if (sentErrors.has(error)) return;
        if (warn(error, key, { scope: record ? 'after-response' : 'outside-request' })) flush();
      };
      if (lateErrorDelayMs > 0) {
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

  const removers: Array<() => void> = [];
  try {
    const client = sentry.getClient?.();
    if (client?.on) {
      for (const [hook, callback] of [
        ['preprocessEvent', observe],
        ['beforeSendEvent', observeFinal],
      ] as const) {
        const off = client.on(hook, callback);
        if (typeof off === 'function') removers.push(off as () => void);
      }
    } else {
      // Without the sync hook the processor runs later: the marks come late, but nothing is dropped.
      const processor: ServerEventProcessor = (event, hint) => {
        observe(event, hint);
        return event;
      };
      if (client?.addEventProcessor) client.addEventProcessor(processor);
      else sentry.addEventProcessor?.(processor);
    }
  } catch {
    /* without the observer a thrown error may be reported twice: acceptable */
  }

  const onStart = (message: unknown): void => {
    try {
      const { request, response } = message as { request?: IncomingMessage; response?: ServerResponse };
      if (!request) return;
      const record = newRecord();
      records.set(request, record);
      // A client that leaves never fires `finish`: settle when the socket closes.
      if (response && request.socket) {
        watchClose(request.socket, request, () => settle(request, response, true));
      }
      // The handler runs in this same execution context, right after this call.
      als.enterWith(record);
    } catch {
      /* never break the request */
    }
  };

  const settle = (request: IncomingMessage, response: ServerResponse, closedEarly: boolean): void => {
    try {
      if (!active) return;
      const known = records.get(request);
      // A request that began before the install, or a second call after the first settle.
      if (!known && closedEarly) return;
      const record = known ?? newRecord();
      if (!known) {
        const key = requestKey(request.method, request.url);
        if (key && capturedCold.delete(key)) record.reported = true;
      }
      records.delete(request);
      record.finished = true;
      record.disconnected = closedEarly;
      const errors = record.errors;
      record.errors = [];
      const status = response.statusCode;
      const rawUrl = request.url ?? '';
      const rawPath = rawUrl.split('?')[0] ?? '';
      if (ignorePathPrefixes.some(prefix => rawPath.startsWith(prefix))) return;
      const method = /^[A-Z]{3,7}$/.test(request.method ?? '') ? (request.method as string) : 'GET';
      const route = routeTemplate(rawUrl, routeOptions);
      const tags = { status: String(status), route };
      let didCapture = record.captured;

      // The distinct remembered errors that nobody sent yet: a real Error first, the latest first.
      const fresh: Error[] = [];
      const seen = new Set<string>();
      for (let i = errors.length - 1; i >= 0; i -= 1) {
        const error = errors[i] as Error;
        const key = causeKey(error);
        if (sentErrors.has(error) || seen.has(key)) continue;
        if (closedEarly && isClientLeftError(error)) continue;
        seen.add(key);
        fresh.push(error);
      }
      fresh.sort((a, b) => (ranks.get(b) ?? 2) - (ranks.get(a) ?? 2));
      // Free text can hold names: it is the cause only when there is no Error, and never an extra warning.
      if (!reportTextLogs) {
        const real = fresh.filter(error => (ranks.get(error) ?? 2) > 0);
        const textCause = status >= 500 && !record.reported ? fresh.slice(0, 1) : [];
        fresh.splice(0, fresh.length, ...(real.length > 0 ? real : textCause));
      }

      let warnings: Error[] = [];
      if (status >= 500) {
        if (!isIgnoredResponse(ignore, method, route, status)) {
          let budget = MAX_REPORTS_PER_REQUEST;
          if (!record.reported) {
            let primary = fresh[0];
            if (primary) fresh.shift();
            else {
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
            budget -= 1;
          }
          // An earlier captured minor error must not hide the real cause: send the rest as warnings.
          warnings = fresh.slice(0, budget);
        }
      } else if (status < 400) {
        warnings = fresh
          .filter(error => reportTextLogs || (ranks.get(error) ?? 2) > 0)
          .slice(0, MAX_REPORTS_PER_REQUEST);
      }
      for (const error of warnings) {
        if (warn(error, ['logged-error', method, route, causeKey(error)], tags)) didCapture = true;
      }
      if (didCapture) flush();
    } catch {
      /* never break the response */
    }
  };

  const onFinish = (message: unknown): void => {
    const { request, response } = message as { request?: IncomingMessage; response?: ServerResponse };
    if (!request || !response) return;
    unwatchClose(request);
    settle(request, response, false);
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
        if (active) for (const { error, rank } of rememberables(args, scrub)) remember(error, rank);
      } catch {
        /* never break logging */
      }
      return original.apply(this, args as []);
    };
    console.error = hookedConsoleError;
  }

  const handle: ServerErrorCaptureHandle = {
    uninstall() {
      active = false;
      dc.unsubscribe('http.server.request.start', onStart);
      dc.unsubscribe('http.server.response.finish', onFinish);
      if (hookedConsoleError && console.error === hookedConsoleError && originalConsoleError) {
        console.error = originalConsoleError;
      }
      for (const remove of removers) {
        try {
          remove();
        } catch {
          /* the observer is already inert */
        }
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
