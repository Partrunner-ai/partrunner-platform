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

/**
 * A route word is lower case and has no digit (`weekly-adjustment-review`);
 * an id, a token, an e-mail or an encoded value is not.
 */
function isIdLike(segment: string): boolean {
  return (
    /\d/.test(segment) ||
    /[A-Z]/.test(segment) ||
    segment.length >= 32 ||
    segment.includes('%') ||
    segment.includes('@')
  );
}

/**
 * The path of a URL without query, hash, host, ids or tokens:
 * `/api/admin/clients/9f3c…/weeks?x=1` becomes `/api/admin/clients/:id/weeks`.
 * Token routes (`/conductor/<token>`) become `/conductor/[token]` through the
 * shared scrubber. Never throws.
 */
export function routeTemplate(url: string | undefined, options: UrlScrubOptions = {}): string {
  try {
    const raw = typeof url === 'string' ? url : '';
    const pathname = new URL(raw, 'https://local.invalid').pathname;
    const templated = pathname
      .split('/')
      .map(segment => (segment !== '' && isIdLike(segment) ? ':id' : segment))
      .join('/');
    // Token routes (`/conductor/<token>`) are masked by position, whatever the segment looks like.
    const masked = sanitizePath(templated, options);
    return masked.length > MAX_TEMPLATE_LENGTH ? `${masked.slice(0, MAX_TEMPLATE_LENGTH)}…` : masked;
  } catch {
    return '/:unknown';
  }
}

/**
 * A message cut short for grouping: the shared redaction runs FIRST (so an
 * e-mail, RFC, CURP or URL is masked as a whole), then ids and digits are
 * replaced. One group for the same failure, whatever the record.
 */
export function stableMessage(message: unknown): string {
  const text = typeof message === 'string' ? message : '';
  let redacted: string;
  try {
    redacted = scrubText(text.slice(0, 500));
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
