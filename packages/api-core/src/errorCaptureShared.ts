/**
 * Small pure helpers that the server and client capture entries share: a route
 * template without ids or tokens, a message stable enough to group on, and a
 * bounded one-report-per-window limiter. Browser-safe: no `node:` import.
 */
import { sanitizePath, scrubText, type UrlScrubOptions } from './errorReporting';

/** The same key is reported at most once in this window, per instance or per page. */
export const CAPTURE_WINDOW_MS = 60_000;

/** The limiter forgets old keys past this size, so a long-lived instance stays small. */
const MAX_TRACKED_KEYS = 500;

/** Longest route template that reaches an event. */
const MAX_TEMPLATE_LENGTH = 160;

/** What the server and client entries need from a Sentry SDK: nothing else. */
export interface CaptureContextLike {
  level?: 'fatal' | 'error' | 'warning' | 'info' | 'debug';
  tags?: Record<string, string>;
  fingerprint?: string[];
}

export interface CaptureHintLike {
  mechanism?: { type: string; handled: boolean };
  captureContext?: CaptureContextLike;
}

export interface RouteTemplateOptions extends UrlScrubOptions {
  /**
   * The route words that are code, not data. When given, every other segment becomes `:id`.
   * Without it a heuristic masks what looks like an id, a token, a file or a slug.
   */
  staticSegments?: readonly string[];
}

/** A word of a route: `weeks`, `corteDeCaja`, `oauth2`. */
const WORD = /^[A-Za-z][a-z]*(?:[A-Z][a-z]+)*\d?$/;
/** A short version: `v1`, `v12`. */
const VERSION = /^v\d{1,2}$/i;

/**
 * True when the segment looks like an id or a token. A segment made of plain words
 * (`cuentas-por-pagar`, `corte_de_caja`, `corteDeCaja`, `v1`) is code and stays: two
 * different static routes must never share a template. A name inside a slug is the job of
 * `staticSegments` and `tokenRoutePrefixes`, not of this heuristic.
 */
function isIdLike(segment: string): boolean {
  if (/[%@.~+=:]/.test(segment)) return true;
  if (/^[0-9a-f]{8,}$/i.test(segment)) return true;
  const parts = segment.split(/[-_]/);
  if (parts.every(part => VERSION.test(part) || WORD.test(part))) {
    // One long run of letters with no separator or capital is a token, not a word.
    return parts.length === 1 && /^[a-z]{20,}$/.test(segment);
  }
  return true;
}

/**
 * The path of a URL without query, hash, host, ids or tokens:
 * `/api/admin/clients/9f3c…/weeks?x=1` becomes `/api/admin/clients/:id/weeks`.
 * Token routes (`/conductor/<token>`) become `/conductor/[token]` through the
 * shared scrubber. Never throws.
 */
export function routeTemplate(url: string | undefined, options: RouteTemplateOptions = {}): string {
  try {
    const { staticSegments, ...scrub } = options;
    const known = staticSegments ? new Set(staticSegments) : undefined;
    const raw = typeof url === 'string' ? url : '';
    const pathname = new URL(raw, 'https://local.invalid').pathname;
    const segments = pathname.split('/');
    const templated = segments
      .map(segment => {
        if (segment === '') return segment;
        if (known) return known.has(segment) ? segment : ':id';
        return isIdLike(segment) ? ':id' : segment;
      })
      .join('/');
    // Token routes (`/conductor/<token>`) are masked by position, whatever the segment looks like.
    const masked = sanitizePath(templated, scrub);
    return masked.length > MAX_TEMPLATE_LENGTH ? `${masked.slice(0, MAX_TEMPLATE_LENGTH)}…` : masked;
  } catch {
    return '/:unknown';
  }
}

/**
 * A message cut short for grouping: UUIDs and hex ids are replaced, then the
 * shared redaction runs (so an e-mail, RFC, CURP, token route or URL is masked
 * as a whole), then the digits. One group for the same failure, whatever the record.
 */
export function stableMessage(message: unknown, options: UrlScrubOptions = {}): string {
  const text = typeof message === 'string' ? message : '';
  // UUIDs and hex ids go first: the shared redaction would cut them into pieces.
  const withoutIds = text
    .slice(0, 500)
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '#')
    .replace(/\b(?=[0-9a-f]*\d)[0-9a-f]{8,}\b/gi, '#');
  let redacted: string;
  try {
    redacted = scrubText(withoutIds, options);
  } catch {
    redacted = '';
  }
  return redacted.replace(/\d+/g, '#').slice(0, 80);
}

export interface ReportLimiter {
  /** True when this key was not reported in the window; it then counts as reported. */
  claim(key: readonly string[]): boolean;
  clear(): void;
}

export function createReportLimiter(
  windowMs: number = CAPTURE_WINDOW_MS,
  now: () => number = Date.now
): ReportLimiter {
  const lastAt = new Map<string, number>();
  return {
    claim(key) {
      const id = key.join('\u0000');
      const at = now();
      const last = lastAt.get(id);
      if (last !== undefined && at - last >= 0 && at - last < windowMs) return false;
      if (lastAt.size >= MAX_TRACKED_KEYS) {
        for (const [k, t] of lastAt) {
          if (at - t >= windowMs || at < t) lastAt.delete(k);
        }
        if (lastAt.size >= MAX_TRACKED_KEYS) lastAt.clear();
      }
      lastAt.set(id, at);
      return true;
    },
    clear() {
      lastAt.clear();
    },
  };
}
