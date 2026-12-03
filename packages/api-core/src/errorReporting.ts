/**
 * Shared error-reporting policy for PartRunner apps.
 *
 * Every app sends crashes, exceptions and traces to the same error tracker
 * (Sentry). The tracker groups and alerts; this module decides what leaves the
 * app. It is a **shared privacy rule**, not a convenience: fleet pages show
 * RFCs, CURPs, CLABEs, amounts and public links whose path is a secret token,
 * and one app with a weaker filter leaks them for every app.
 *
 * The module is pure and framework-free. It does not import a Sentry SDK: the
 * event types below are structural, so `@sentry/react`, `@sentry/nextjs` and
 * `@sentry/node` events all fit, and the app keeps its own SDK version.
 *
 * Browser support: no lookbehind or other syntax that older Safari (iOS < 16.4)
 * cannot parse. A parse error here would stop the whole app from loading.
 *
 * What is deliberately NOT here: SDK initialisation, user identity and
 * authorization. The app calls `Sentry.init(createErrorReportingOptions(...))`
 * and sets `Sentry.setUser({ id })` from its own session.
 */

// ── Text redaction ──────────────────────────────────────────────────────────

interface SensitivePattern {
  re: RegExp;
  /** The first capture group is a boundary character that stays unmasked. */
  keepsBoundary?: true;
  /** Groups: boundary, key (both kept), value (masked). */
  keepsValueOnly?: true;
}

// Bounded quantifiers only: no unbounded runs that backtrack on long text.
const SENSITIVE_PATTERNS: readonly SensitivePattern[] = [
  // JSON Web Tokens (session cookies, signed links), also cut after the payload.
  { re: /\beyJ[A-Za-z0-9_-]{5,4000}\.[A-Za-z0-9_-]{2,4000}(?:\.[A-Za-z0-9_-]{0,4000})?/g },
  // Authorization header values.
  { re: /\b(?:Bearer|Basic|Digest|Token)\s+[A-Za-z0-9._~+/=-]{1,4000}/gi },
  // Cookie and Authorization headers: everything after the header name
  // (Digest parameters, quoted values and all).
  {
    re: /(^|[^A-Za-z0-9_-])((?:set-)?cookie\s{0,3}:\s{0,3}|(?:proxy-)?authorization\s{0,3}:\s{0,3})([^\r\n]{1,4000})/gi,
    keepsValueOnly: true,
  },
  // Credential assignments in text and serialized JSON: `token=…`,
  // `"accessToken":"…"`, `session: …`, `x-api-key=…`. The key stays readable.
  // Quoted values are masked up to their closing quote, punctuation included.
  {
    re: /(^|[^A-Za-z0-9_])([A-Za-z0-9_-]{0,32}(?:token|secret|password|passwd|api[_-]?key|session|sid|cookie|authorization|credential)[A-Za-z0-9_-]{0,32}"?\s{0,3}[:=]\s{0,3}")((?:[^"\\]|\\.){1,4000})/gi,
    keepsValueOnly: true,
  },
  {
    re: /(^|[^A-Za-z0-9_])([A-Za-z0-9_-]{0,32}(?:token|secret|password|passwd|api[_-]?key|session|sid|cookie|authorization|credential)[A-Za-z0-9_-]{0,32}'?\s{0,3}[:=]\s{0,3}')((?:[^'\\]|\\.){1,4000})/gi,
    keepsValueOnly: true,
  },
  {
    re: /(^|[^A-Za-z0-9_])([A-Za-z0-9_-]{0,32}(?:token|secret|password|passwd|api[_-]?key|session|sid|cookie|authorization|credential)[A-Za-z0-9_-]{0,32}["']?\s{0,3}[:=]\s{0,3})([^\s"',;&}]{1,4000})/gi,
    keepsValueOnly: true,
  },
  // Email address.
  { re: /[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,253}\.[A-Z]{2,24}/gi },
  // CURP (18): 4 letters, date, sex, state, consonants, check digits.
  { re: /\b[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d\b/gi },
  // RFC for companies (12) or people (13), with or without separators. The
  // boundary group replaces `\b` (ASCII-only, misses Ñ and &) and a
  // lookbehind (unsupported before iOS 16.4).
  {
    re: /(^|[^A-Z0-9ÑÁÉÍÓÚÜ&])([A-ZÑ&]{3,4}[\s-]?\d{6}[\s-]?[A-Z0-9]{3})(?![A-Z0-9])/gi,
    keepsBoundary: true,
  },
  // IPv6, compressed (`2001:db8::1`) or full. Clock times never contain `::`.
  {
    re: /\b(?:[0-9A-F]{1,4}:){1,7}:(?:[0-9A-F]{1,4}(?::[0-9A-F]{1,4}){0,6})?(?![0-9A-Z:])|\b(?:[0-9A-F]{1,4}:){7}[0-9A-F]{1,4}\b/gi,
  },
  // IPv6 with leading compression (`::1`, `::ffff:10.0.0.1`). The boundary
  // group keeps `std::vector` and `Foo::bar` readable.
  {
    re: /(^|[^0-9A-F:])(::[0-9A-F]{1,4}(?::[0-9A-F]{1,4}){0,6}(?::(?:\d{1,3}\.){3}\d{1,3})?)(?![0-9A-Z.])/gi,
    keepsBoundary: true,
  },
  // IPv4.
  { re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  // Amounts: $1,234.56 · $ 1234 · 1,234.56 MXN · MXN 1234.
  { re: /(?:\$|MXN)\s?-?\d[\d,]{0,20}(?:\.\d{1,4})?/gi },
  { re: /-?\d[\d,]{0,20}(?:\.\d{1,4})?\s?MXN\b/gi },
  // Phone numbers with separators: +52 55 1234 5678, (55) 1234-5678.
  { re: /\+?\d{1,3}?[\s.-]?\(?\d{2,3}\)?[\s.-]\d{3,4}[\s.-]\d{4}\b/g },
  // CLABE (18), cards, accounts and bare phone numbers: 10+ digits in a row,
  // optionally grouped by spaces or dashes.
  { re: /\b\d(?:[\s-]?\d){9,40}\b/g },
];

/** A string longer than this is masked whole instead of scanned. */
const MAX_REDACT_LENGTH = 4000;

const mask = (match: string) => match.replace(/\S/g, '*');

/**
 * Masks text shaped like a token, email, CURP, RFC, IP address, amount, phone,
 * CLABE or account number. Spaces are kept so the shape of a message stays
 * readable.
 */
export function redactSensitiveText(text: string): string {
  if (!text) return text;
  if (text.length > MAX_REDACT_LENGTH) return mask(text);
  let out = text;
  for (const { re, keepsBoundary, keepsValueOnly } of SENSITIVE_PATTERNS) {
    if (keepsValueOnly) {
      out = out.replace(
        re,
        (_match, boundary: string, key: string, value: string) => `${boundary}${key}${mask(value)}`
      );
      continue;
    }
    out = keepsBoundary
      ? out.replace(re, (_match, boundary: string, value: string) => `${boundary}${mask(value)}`)
      : out.replace(re, mask);
  }
  return out;
}

// ── URLs ────────────────────────────────────────────────────────────────────

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_SEGMENT = /^\d+$/;
/** Long ids and tokens. The digit keeps long kebab-case route names readable. */
const OPAQUE_SEGMENT = /^(?=[0-9a-z_-]*\d)[0-9a-z_-]{20,}$/i;
/** Markers this module writes. Kept as they are so sanitising is idempotent. */
const MARKER_SEGMENT = /^\[(?:id|token|redacted)\]$/;
/**
 * A document or media file: its name is what the person who uploaded it wrote
 * (`Juan Perez INE.pdf`). A list, not any extension: `chat.postMessage`,
 * `main.js` and `orders.json` are routes. The extension ends at anything but a
 * letter, a digit or one more extension. The second group is the punctuation of
 * the sentence around it (`….pdf: 409`), when nothing else follows.
 */
const UPLOADED_FILE =
  /\.(pdf|xml|jpe?g|png|webp|gif|svg|hei[cf]|tiff?|bmp|docx?|xls[xmb]?|pptx?|od[tsp]|rtf|csv|tsv|txt|eml|msg|zip|rar|7z|mp4|mov|avi|webm|3gp|mp3|m4a|ogg|opus|wav|aac|cer|key|p12|pfx)(?![a-z0-9]|\.[a-z0-9])([).,:;!\]]*$)?/i;

/** `Juan Perez.PDF:` → `[file].pdf:`. Undefined when it is not an uploaded file. */
function maskFileName(name: string): string | undefined {
  const match = UPLOADED_FILE.exec(name);
  return match ? `[file].${(match[1] ?? '').toLowerCase()}${match[2] ?? ''}` : undefined;
}

/**
 * A Supabase storage route up to its bucket. What follows is the object key:
 * folders and file name are data, whatever they look like. A base URL that ends
 * in a slash gives `//storage`.
 */
const STORAGE_BUCKET =
  /^\/+storage\/+v1\/+(?:object\/+(?:(?:upload\/+sign|info\/+(?:public|authenticated|sign)|list(?:-v2)?|public|sign|authenticated|info)\/+)?|render\/+image\/+(?:public|sign|authenticated)\/+|s3\/+)[^/]+(?=\/|$)/i;

/**
 * STF public links whose next path segment is a secret token:
 * `/conductor/<token>` and `/afiliacion/<token>`. Every app masks them by
 * default, because such a link can reach any app (a redirect, a `Referer`, a
 * URL pasted into an error message).
 */
export const DEFAULT_TOKEN_ROUTE_PREFIXES: ReadonlyArray<string> = Object.freeze([
  '/conductor',
  '/afiliacion',
]);

export interface UrlScrubOptions {
  /**
   * Public routes whose next path segment is a secret token, such as
   * `/conductor` for `/conductor/<token>`. Matching ignores case and trailing
   * slashes; the segment right after the prefix never leaves the app. These
   * add to `DEFAULT_TOKEN_ROUTE_PREFIXES`: an empty array does not turn the
   * defaults off; use `includeDefaultTokenRoutes: false` for that.
   */
  tokenRoutePrefixes?: readonly string[];
  /**
   * Set `false` to leave out `DEFAULT_TOKEN_ROUTE_PREFIXES`, so that only
   * `tokenRoutePrefixes` apply. Defaults to `true`.
   */
  includeDefaultTokenRoutes?: boolean;
}

/** `/Conductor/` and `/conductor` are one route. */
function normalizeTokenRoutePrefix(prefix: string): string {
  return prefix.toLowerCase().replace(/\/+$/, '');
}

/**
 * The token-route prefixes that apply: `DEFAULT_TOKEN_ROUTE_PREFIXES` (unless
 * `includeDefaultTokenRoutes` is `false`), then `tokenRoutePrefixes`. A prefix
 * that differs only in case or trailing slashes is listed once; empty prefixes
 * are dropped.
 */
export function resolveTokenRoutePrefixes(options: UrlScrubOptions = {}): string[] {
  const candidates = [
    ...(options.includeDefaultTokenRoutes === false ? [] : DEFAULT_TOKEN_ROUTE_PREFIXES),
    ...(options.tokenRoutePrefixes ?? []),
  ];
  const seen = new Set<string>();
  const resolved: string[] = [];
  for (const prefix of candidates) {
    const key = normalizeTokenRoutePrefix(prefix);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    resolved.push(prefix);
  }
  return resolved;
}

/**
 * Merges the defaults into the app's list once, for scrubbers that run on
 * every event, so the defaults are not added a second time. Each path still
 * resolves this short list again (two or three prefixes).
 */
function resolvedUrlOptions(options: UrlScrubOptions): UrlScrubOptions {
  return {
    tokenRoutePrefixes: resolveTokenRoutePrefixes(options),
    includeDefaultTokenRoutes: false,
  };
}

/** `%2F` or `%5C` at any encoding depth (`%252F`, `%25252F`, …). */
const ENCODED_SLASH = /%(?:25)*(?:2f|5c)/i;

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Indexes of the token segments in `path.split('/')`. Every matching prefix
 * masks its own next segment, so a nested prefix never unmasks a shorter one.
 * A segment whose decoded value holds a slash (`conductor%2F<token>`) is masked
 * whole: it can hide a token, and counting it as one segment keeps the other
 * indexes right.
 */
function tokenSegmentIndexes(path: string, options: UrlScrubOptions): Set<number> {
  const indexes = new Set<number>();
  // Match on decoded segments: `/%63onductor/<token>` is the same route.
  const raw = path.split('/');
  const decoded = raw.map(segment => decodeSegment(segment).toLowerCase());
  decoded.forEach((segment, index) => {
    // Also the raw form: a malformed segment does not decode, and a
    // double-encoded slash (`%252F`) only decodes to `%2F`.
    if (segment.includes('/') || segment.includes('\\') || ENCODED_SLASH.test(raw[index] ?? '')) {
      indexes.add(index);
    }
  });
  const lower = decoded.map(segment => segment.replace(/[\\/]/g, '\u0000')).join('/');
  for (const raw of resolveTokenRoutePrefixes(options)) {
    const prefix = normalizeTokenRoutePrefix(raw);
    if (lower === prefix || lower.startsWith(`${prefix}/`)) {
      indexes.add(prefix.split('/').length);
    }
  }
  return indexes;
}

/**
 * Masks ids, tokens and segments with sensitive data. A path over
 * `MAX_REDACT_LENGTH` keeps its first whole segments; the rest becomes one
 * `[redacted]`.
 */
function sanitizeRoute(pathname: string, options: UrlScrubOptions): string {
  if (pathname.length > MAX_REDACT_LENGTH) {
    const cut = pathname.lastIndexOf('/', MAX_REDACT_LENGTH - 1) + 1;
    const head = sanitizeRoute(pathname.slice(0, cut), options);
    return `${head === '/' ? '' : head}/[redacted]`;
  }
  // Not `/\/+$/`: its cost is quadratic on a long run of slashes.
  let end = pathname.length;
  while (end > 0 && pathname[end - 1] === '/') end -= 1;
  const path = pathname.slice(0, end) || '/';
  const tokenIndexes = tokenSegmentIndexes(path, options);
  return path
    .split('/')
    .map((segment, index) => {
      if (!segment || MARKER_SEGMENT.test(segment)) return segment;
      if (tokenIndexes.has(index)) return '[token]';
      if (
        UUID_SEGMENT.test(segment) ||
        NUMERIC_SEGMENT.test(segment) ||
        OPAQUE_SEGMENT.test(segment)
      ) {
        return '[id]';
      }
      const decoded = decodeSegment(segment);
      return redactSensitiveText(decoded) === decoded ? segment : '[redacted]';
    })
    .join('/');
}

/** Masks uploaded file names and the folders of a storage key in a path. */
function maskUploads(path: string): string {
  const bucket = STORAGE_BUCKET.exec(path)?.[0];
  const keyIndex = bucket === undefined ? Infinity : bucket.split('/').length;
  return path
    .split('/')
    .map((segment, index) => {
      if (!segment || MARKER_SEGMENT.test(segment)) return segment;
      return maskFileName(decodeSegment(segment)) ?? (index >= keyIndex ? '[redacted]' : segment);
    })
    .join('/');
}

/**
 * Normalises a pathname: ids become `[id]`, the token of a token route becomes
 * `[token]`, a document or media file becomes `[file].pdf` (its extension), and
 * a segment with sensitive data or a folder of a storage key becomes
 * `[redacted]`. The result also groups errors by route instead of by record.
 * A path over 4000 characters keeps its first segments only.
 */
export function sanitizePath(pathname: string, options: UrlScrubOptions = {}): string {
  return maskUploads(sanitizeRoute(pathname || '/', options));
}

const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:/i;
const IPV4_HOST = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** The origin, with an IP-literal host replaced by `[ip]`. */
function safeOrigin(url: URL): string {
  const host = url.hostname;
  if (!IPV4_HOST.test(host) && !host.startsWith('[')) return url.origin;
  return `${url.protocol}//[ip]${url.port ? `:${url.port}` : ''}`;
}

/** `sanitizeUrl` without the mask of uploaded files and storage keys. */
function sanitizeRouteUrl(raw: string, options: UrlScrubOptions): string {
  try {
    const url = new URL(raw, 'https://invalid.local');
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return `${url.protocol}[redacted]`;
    }
    const isAbsolute = ABSOLUTE_URL.test(raw) || raw.startsWith('//');
    return `${isAbsolute ? safeOrigin(url) : ''}${sanitizeRoute(url.pathname, options)}`;
  } catch {
    // Fail closed: a URL that does not parse could still hold a token route.
    return '[unparsed-url]';
  }
}

/**
 * Scheme and host. The path `//storage/v1/…` reads as a URL whose host is
 * `storage`: there only the scheme matches, so the path keeps its storage route.
 */
const URL_ORIGIN = /^(?:https?:(?:\/\/(?!storage\/+v1\/)[^/]*)?|[^/]*)/i;

/** `maskUploads` on the path of a URL, with or without a scheme and host. */
function maskUrlUploads(url: string): string {
  const origin = URL_ORIGIN.exec(url)?.[0] ?? '';
  return `${origin}${maskUploads(url.slice(origin.length))}`;
}

/**
 * Absolute or relative URL → same origin, sanitised path, no query string and
 * no hash. The query carries RFCs, folios and session tokens; it is dropped
 * whole. A URL that does not parse becomes `[unparsed-url]`.
 */
export function sanitizeUrl(raw: string, options: UrlScrubOptions = {}): string {
  return raw ? maskUrlUploads(sanitizeRouteUrl(raw, options)) : raw;
}

/**
 * Stack-frame file names: drops the query and hash and hides a token-route
 * secret, but keeps every other segment, so hashed bundle names still match
 * their source maps.
 */
export function stripUrlSecrets(raw: string, options: UrlScrubOptions = {}): string {
  if (!raw) return raw;
  const [base = ''] = raw.split(/[?#]/);
  const match = /^([a-z][a-z0-9+.-]*:\/\/[^/]*)?(\/.*)?$/i.exec(base);
  if (!match) return base;
  const origin = (match[1] ?? '')
    // URL credentials (`user:password@`) never leave.
    .replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@]*@/i, '$1')
    .replace(/^([a-z][a-z0-9+.-]*:\/\/)(?:\d{1,3}(?:\.\d{1,3}){3}|\[[^\]]*\])/i, '$1[ip]');
  const path = match[2] ?? '';
  const tokenIndexes = tokenSegmentIndexes(path, options);
  if (tokenIndexes.size === 0) return `${origin}${path}`;
  const segments = path.split('/');
  for (const index of tokenIndexes) {
    if (segments[index]) segments[index] = '[token]';
  }
  return `${origin}${segments.join('/')}`;
}

/**
 * Every length bound in this file covers the whole `MAX_REDACT_LENGTH` input,
 * so a match is never cut short and a value's tail never survives.
 */
const URL_CHARS = `[^\\s"'<>\`]{1,4000}`;
const EMBEDDED_URL = new RegExp(`\\bhttps?:\\/\\/${URL_CHARS}`, 'gi');
/** `app.partrunner.com/conductor/<token>` without a scheme. */
const HOST_PATH = new RegExp(
  `(^|[\\s'"(=,])((?:[a-z0-9-]{1,63}\\.){1,10}[a-z]{2,24}(?::\\d{1,5})?\\/${URL_CHARS.replace('{1,4000}', '{0,4000}')})`,
  'gi'
);
/**
 * A path at the start of the text or after a space, quote, `(`, `=` or `,`:
 * `GET /api/x?y=z`, `Request failed: /conductor/<token>?rfc=…`.
 */
const RELATIVE_PATH = new RegExp(
  `(^|[\\s'"(=,])(\\/(?:[^\\s"'<>\`?#]{1,4000}(?:[?#]${URL_CHARS})?|[?#]${URL_CHARS}))`,
  'g'
);

/**
 * Start of an attribute the Sentry SDK writes into DOM selectors
 * (`htmlTreeAsString`: `aria-label`, `type`, `name`, `title`, `alt`; `placeholder`
 * is defensive). Click breadcrumbs, INP interaction spans and the web-vital
 * attributes `lcp.element` and `cls.source.N` carry them. The values are
 * unescaped labels (names, ticket text), so the text is cut there.
 */
const DOM_SELECTOR_ATTRIBUTE = /\[(?:aria-label|title|alt|name|type|placeholder)=["']/;

/** Cuts a string at the first SDK DOM-attribute selector: `button.x[…]`. */
function cutDomSelectorAttributes(text: string): string {
  const index = text.search(DOM_SELECTOR_ATTRIBUTE);
  return index === -1 ? text : `${text.slice(0, index)}[…]`;
}

/** Runs `clean` on every URL and path inside a text, with or without a scheme or host. */
function replaceUrls(text: string, clean: (url: string) => string): string {
  return text
    .replace(EMBEDDED_URL, clean)
    .replace(HOST_PATH, (_match, boundary: string, hostPath: string) => {
      return `${boundary}${clean(`https://${hostPath}`).replace(/^https:\/\//, '')}`;
    })
    .replace(RELATIVE_PATH, (_match, boundary: string, path: string) => `${boundary}${clean(path)}`);
}

/**
 * A text that is one URL or path, with or without a method (a span
 * description): the method, and the URL without its query. `'` is valid there
 * (`O'Brien.pdf`), but the patterns for URLs inside a sentence stop at it.
 */
const WHOLE_URL = /^((?:[A-Z]{3,7} )?)((?:https?:\/)?\/[^\s?#]*)(?:[?#]\S*)?$/i;

/** Masks uploaded files and storage keys in the URLs of a text. */
function maskTextUploads(text: string): string {
  const whole = WHOLE_URL.exec(text);
  return whole ? `${whole[1] ?? ''}${maskUrlUploads(whole[2] ?? '')}` : replaceUrls(text, maskUrlUploads);
}

// ── JSON parse errors ───────────────────────────────────────────────────────

/** V8 writes `Unexpected token 'J', ..."x": Juan Pe"... is not valid JSON`. */
const NOT_JSON_END = /("(?:\.\.\.)? is not valid JSON)/;
const NOT_JSON_START = /Unexpected token [\s\S]{1,6}?, (?:\.\.\.)?"/;
/** Safari writes `JSON Parse error: Unexpected identifier "Juan"`. */
const JSON_IDENTIFIER = /(JSON Parse error: Unexpected identifier ")[^"]*/g;
/** What a piece may show: a value that is a bug of the caller, or that the body is HTML. */
const READABLE_PIECE = /^(?:undefined|NaN|Infinity|\[object Object\])$|^\s*<(?:!doctype|html)\b/i;

/** Masks the piece of the response body that a JSON parse error quotes. */
function maskJsonPiece(text: string): string {
  // Even items are text, odd items are the end of a message.
  const parts = text.split(NOT_JSON_END);
  return parts
    .map((part, index) => {
      if (index % 2 === 1) return part;
      const start = NOT_JSON_START.exec(part);
      let from = start ? start.index + start[0].length : 0;
      if (!start) {
        // Without its start, a piece needs its end. A message cut short has only its start.
        if (index === parts.length - 1) return part;
        from = part.indexOf('"') + 1;
        if (from === 0) return part;
      }
      const piece = part.slice(from);
      const readable = READABLE_PIECE.exec(piece)?.[0] ?? '';
      return `${part.slice(0, from)}${readable}${readable === piece ? '' : '[redacted]'}`;
    })
    .join('')
    .replace(JSON_IDENTIFIER, '$1[redacted]');
}

/**
 * Cuts the text at the first SDK DOM-attribute selector, sanitises every URL
 * and path inside it (with or without a scheme or host), redacts the rest, and
 * masks the piece of a response body that a JSON parse error quotes.
 */
export function scrubText(text: string, options: UrlScrubOptions = {}): string {
  if (!text) return text;
  const cut = cutDomSelectorAttributes(text);
  if (cut.length > MAX_REDACT_LENGTH) return mask(cut);
  const redacted = redactSensitiveText(replaceUrls(cut, url => sanitizeRouteUrl(url, options)));
  // Last, because these only remove text. Before the redaction they could take
  // the key away (`/a.pdf:token= <value>`) and leave its value readable.
  return maskJsonPiece(maskTextUploads(redacted));
}

// ── Events ──────────────────────────────────────────────────────────────────

/**
 * Structural subset of a Sentry event. Every field is optional and loosely
 * typed so that the SDK's own `ErrorEvent` and `TransactionEvent` fit without
 * an SDK dependency.
 */
export interface ScrubbableEvent {
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  transaction?: string;
  fingerprint?: string[];
  exception?: {
    values?: Array<{
      type?: string;
      value?: string;
      stacktrace?: unknown;
      mechanism?: { data?: Record<string, unknown> };
    }>;
  };
  threads?: { values?: Array<{ stacktrace?: unknown }> };
  request?: {
    method?: string;
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    data?: unknown;
    env?: unknown;
    headers?: Record<string, string>;
  };
  user?: { id?: string | number } & Record<string, unknown>;
  breadcrumbs?: ScrubbableBreadcrumb[];
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  spans?: ScrubbableSpan[];
  debug_meta?: unknown;
}

export interface ScrubbableBreadcrumb {
  category?: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface ScrubbableSpan {
  description?: string;
  data?: Record<string, unknown>;
  links?: Array<{ attributes?: Record<string, unknown> }>;
}

export interface ScrubbableLog {
  message?: unknown;
  attributes?: Record<string, unknown>;
}

/** Request headers that carry no identity. Every other header is dropped. */
const SAFE_HEADERS = new Set([
  'accept',
  'accept-language',
  'content-type',
  'host',
  'referer',
  'user-agent',
]);

/** Tags this module sets. App code tags pass through the scrubber. */
const OWN_TAGS = new Set(['app', 'surface']);

/** `accessToken`, `x-api-key`, `url.full` → `access_token`, `x_api_key`, `url_full`. */
function normalizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .toLowerCase();
}

const keyWords = (words: string) => new RegExp(`(?:^|_)(?:${words})(?:_|$)`);
/** Values that are URLs or paths. */
const URL_KEY = keyWords('url|uri|href|from|to|referrer|referer|target|path|full');
/** Credentials and raw request parts: the whole entry is dropped. */
const SECRET_KEY = keyWords(
  'query|fragment|cookies?|authorization|auth|password|passwd|secret|token|api_?key|session|credentials?|signature|private_key|body'
);
/** Money and identity: the value is replaced whatever its type. */
const SENSITIVE_KEY = keyWords(
  'amount|monto|importe|subtotal|price|precio|salary|salario|balance|saldo|clabe|rfc|curp|phone|telefono|tel|email|correo|mail|account_number|cuenta|card|tarjeta|name|username|nombre|apellidos?|razon_social|address|direccion|ip|ip_address|placa|placas|plate|plates|license_plate|matricula'
);
/** Numbers under these keys are times, not phones or accounts. */
const TEMPORAL_KEY = keyWords(
  'timestamp|time|date|epoch|ms|at|ts|start|end|duration|started|finished'
);
/** Version-like values that pattern redaction would mangle (`129.0.0.0`). */
const VERSION_KEY = keyWords('version|build|kernel_version');
const SAFE_VERSION = /^[\w.+\- ()]{1,64}$/;
/**
 * SDK runtime contexts whose `name` is a product name (`Chrome`, `iOS`,
 * `node`), not a person. `device` is not here: mobile SDKs put the owner's
 * device name there.
 */
const RUNTIME_NAMED_CONTEXTS = new Set(['app', 'browser', 'os', 'runtime', 'cloud_resource']);
const REDACTED = '[redacted]';
const MAX_DEPTH = 8;

function scrubValue(key: string, value: unknown, options: UrlScrubOptions, depth: number): unknown {
  if (typeof value === 'string') {
    return URL_KEY.test(normalizeKey(key))
      ? sanitizeUrl(value, options)
      : scrubText(value, options);
  }
  if (typeof value === 'number') {
    // 10+ integer digits is a phone, CLABE or account unless the key says time.
    return Math.abs(Math.trunc(value)) >= 1e9 && !TEMPORAL_KEY.test(normalizeKey(key))
      ? REDACTED
      : value;
  }
  if (typeof value === 'bigint') return REDACTED;
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (depth >= MAX_DEPTH) return '[depth]';
  if (Array.isArray(value)) return value.map(item => scrubValue(key, item, options, depth + 1));
  return scrubRecord(value as Record<string, unknown>, options, depth + 1);
}

/** Applies the key rules to one entry and writes the result to `out`. */
function scrubEntry(
  out: Record<string, unknown>,
  key: string,
  value: unknown,
  options: UrlScrubOptions,
  depth: number
): void {
  const normalized = normalizeKey(key);
  if (SECRET_KEY.test(normalized)) return;
  // A key can itself be data (`{ 'flota@example.com': true }`).
  const safeKey = scrubText(key, options);
  if (SENSITIVE_KEY.test(normalized) && value !== null && value !== undefined) {
    out[safeKey] = REDACTED;
    return;
  }
  out[safeKey] = scrubValue(key, value, options, depth);
}

function scrubRecord(
  record: Record<string, unknown>,
  options: UrlScrubOptions,
  depth = 0
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) scrubEntry(out, key, value, options, depth);
  return out;
}

/** Trace fields that are ids or enums. Everything else in `trace` is scrubbed. */
const TRACE_KEEP = new Set([
  'trace_id',
  'span_id',
  'parent_span_id',
  'op',
  'status',
  'origin',
  'type',
  'sampled',
]);

/**
 * Contexts are scrubbed field by field. Trace ids and version strings are
 * kept; `response` keeps only its status code and body size (it can carry
 * cookies and `set-cookie` headers); every other field goes through the key
 * rules and pattern redaction.
 */
function scrubContext(name: string, context: unknown, options: UrlScrubOptions): unknown {
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    return scrubValue(name, context, options, 0);
  }
  const record = context as Record<string, unknown>;
  if (name === 'response') {
    const out: Record<string, unknown> = {};
    for (const key of ['type', 'status_code', 'body_size']) {
      if (typeof record[key] === 'number' || key === 'type') out[key] = record[key];
    }
    return out;
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (name === 'trace' && TRACE_KEEP.has(key)) {
      out[key] = value;
    } else if (
      (VERSION_KEY.test(normalizeKey(key)) ||
        (key === 'name' && RUNTIME_NAMED_CONTEXTS.has(name))) &&
      typeof value === 'string' &&
      SAFE_VERSION.test(value)
    ) {
      out[key] = value;
    } else {
      scrubEntry(out, key, value, options, 1);
    }
  }
  return out;
}

/**
 * DOM interaction breadcrumbs (`ui.click`, `ui.input`, …): the SDK appends
 * `aria-label`, `title`, `alt`, `name` and `type` VALUES to the selector
 * without escaping quotes or brackets, so no parser can tell where a value
 * ends, and a value can even imitate more path (`x"] > span.Name[title="y`).
 * Everything before the first `[` is the real element path (tags, ids,
 * classes); everything from the first `[` on is dropped. Idempotent.
 */
export function stripDomAttributeValues(selector: string): string {
  const cut = selector.indexOf('[');
  return cut === -1 ? selector : `${selector.slice(0, cut)}[…]`;
}

/**
 * Breadcrumb categories removed from every outgoing event. Console
 * breadcrumbs carry free-form log text and arguments (tool inputs, names,
 * notes) that no pattern recognises, in the browser and on the server.
 */
export const DROPPED_BREADCRUMB_CATEGORIES: ReadonlySet<string> = new Set(['console']);

/** `beforeBreadcrumb`: URLs normalised, messages and data redacted. */
export function scrubBreadcrumb<B extends ScrubbableBreadcrumb>(
  breadcrumb: B,
  options: UrlScrubOptions = {}
): B {
  const isDomInteraction =
    typeof breadcrumb.category === 'string' && breadcrumb.category.startsWith('ui.');
  return {
    ...breadcrumb,
    ...(breadcrumb.message !== undefined
      ? {
          message: scrubText(
            isDomInteraction ? stripDomAttributeValues(breadcrumb.message) : breadcrumb.message,
            options
          ),
        }
      : {}),
    ...(breadcrumb.category !== undefined
      ? { category: scrubText(breadcrumb.category, options) }
      : {}),
    ...(breadcrumb.data ? { data: scrubRecord(breadcrumb.data, options) } : {}),
  };
}

/** `beforeSendSpan`: description and attributes scrubbed (streamed and standalone spans). */
export function scrubSpan<S extends ScrubbableSpan>(span: S, options: UrlScrubOptions = {}): S {
  return {
    ...span,
    ...(span.description !== undefined
      ? { description: scrubText(span.description, options) }
      : {}),
    ...(span.data ? { data: scrubRecord(span.data, options) } : {}),
    ...(Array.isArray(span.links)
      ? {
          links: span.links.map(link =>
            link?.attributes ? { ...link, attributes: scrubRecord(link.attributes, options) } : link
          ),
        }
      : {}),
  };
}

/** A user agent is printable ASCII without `@`; anything else is dropped. */
const SAFE_USER_AGENT = /^[A-Za-z0-9 .,;:/()+_~-]{1,512}$/;
/** `Chrome/129.0.0.0`: a product token whose version looks like an IPv4 address. */
const PRODUCT_TOKEN = /^[A-Za-z][A-Za-z0-9._-]{0,40}\/\d[\w.+-]{0,40}$/;

/** Product/version tokens stay; everything else (comments, URLs, IPs) is scrubbed. */
function scrubUserAgent(value: string, options: UrlScrubOptions): string {
  return value
    .split(' ')
    .map(token => (PRODUCT_TOKEN.test(token) ? token : scrubText(token, options)))
    .join(' ');
}

function scrubHeaders(headers: Record<string, string>, options: UrlScrubOptions) {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (!SAFE_HEADERS.has(lower) || typeof value !== 'string') continue;
    if (lower === 'referer') {
      out[name] = sanitizeUrl(value, options);
    } else if (lower === 'user-agent') {
      if (SAFE_USER_AGENT.test(value)) out[name] = scrubUserAgent(value, options);
    } else {
      out[name] = scrubText(value, options);
    }
  }
  return out;
}

/** Frames keep everything grouping and source maps need; local variables go. */
function scrubStacktrace(stacktrace: unknown, options: UrlScrubOptions): unknown {
  if (!stacktrace || typeof stacktrace !== 'object') return stacktrace;
  const { frames } = stacktrace as { frames?: unknown };
  if (!Array.isArray(frames)) return stacktrace;
  return {
    ...stacktrace,
    frames: frames.map(frame => {
      if (!frame || typeof frame !== 'object') return frame;
      const rest = { ...(frame as Record<string, unknown>) };
      delete rest.vars;
      for (const key of ['filename', 'abs_path']) {
        const value = rest[key];
        if (typeof value === 'string') rest[key] = stripUrlSecrets(value, options);
      }
      return rest;
    }),
  };
}

/**
 * Debug ids map frames to source maps and stay. The SDK copies each frame's
 * file name into `code_file`, so that URL loses its query and token secret
 * the same way the frame's file name does.
 */
function scrubDebugMeta(debugMeta: unknown, options: UrlScrubOptions): unknown {
  if (!debugMeta || typeof debugMeta !== 'object') return debugMeta;
  const { images } = debugMeta as { images?: unknown };
  if (!Array.isArray(images)) return debugMeta;
  return {
    ...debugMeta,
    images: images.map(image => {
      if (!image || typeof image !== 'object') return image;
      const out = { ...(image as Record<string, unknown>) };
      for (const key of ['code_file', 'debug_file']) {
        const value = out[key];
        if (typeof value === 'string') out[key] = stripUrlSecrets(value, options);
      }
      return out;
    }),
  };
}

/** Fields `scrubEvent` rewrites explicitly. */
const HANDLED_FIELDS = new Set([
  'message',
  'logentry',
  'transaction',
  'fingerprint',
  'exception',
  'threads',
  'request',
  'user',
  'tags',
  'breadcrumbs',
  'extra',
  'contexts',
  'spans',
  'debug_meta',
]);

/**
 * SDK metadata kept as is: ids, times, levels, release, SDK and module
 * versions, debug ids (source maps) and measurements. `server_name`,
 * `logger` and anything unknown are scrubbed.
 */
const STRUCTURAL_FIELDS = new Set([
  'event_id',
  'timestamp',
  'start_timestamp',
  'level',
  'platform',
  'release',
  'dist',
  'environment',
  'type',
  'sdk',
  'modules',
  'measurements',
  'transaction_info',
  'sdkProcessingMetadata',
]);

/** Path of the page or route that produced the event, before sanitising. */
export function eventPath(event: ScrubbableEvent): string | undefined {
  const url = event.request?.url;
  if (url) {
    try {
      return new URL(url, 'https://invalid.local').pathname;
    } catch {
      return undefined;
    }
  }
  const transaction = event.transaction?.replace(/^[A-Z]+\s+/, '');
  return transaction?.startsWith('/') ? transaction.split(/[?#]/)[0] : undefined;
}

/**
 * Removes identity and sensitive text from an error or transaction event.
 *
 * - Messages, exception values, fingerprints, tags set by app code and
 *   exception mechanism data: URLs sanitised, then pattern-redacted.
 *   Exception types and stack frames are kept, so grouping and source maps
 *   still work; frame local variables are dropped and frame file names lose
 *   their query and token-route secret.
 * - Request: URL sanitised; query string, cookies, body and env dropped;
 *   headers reduced to an allowlist.
 * - User: only `id` is kept. No email, name or IP address.
 * - Breadcrumbs, `extra`, spans, `trace` data, `otel` and custom contexts:
 *   scrubbed.
 */
export function scrubEvent<E extends ScrubbableEvent>(event: E, options: UrlScrubOptions = {}): E {
  const out: ScrubbableEvent = { ...event };

  if (event.message !== undefined) out.message = scrubText(event.message, options);
  if (event.logentry) {
    out.logentry = {
      ...event.logentry,
      ...(event.logentry.message !== undefined
        ? { message: scrubText(event.logentry.message, options) }
        : {}),
      ...(event.logentry.params
        ? {
            params: event.logentry.params.map(p => scrubValue('param', p, options, 0)),
          }
        : {}),
    };
  }
  if (event.transaction !== undefined) {
    out.transaction = event.transaction.startsWith('/')
      ? sanitizeUrl(event.transaction, options)
      : scrubText(event.transaction, options);
  }
  if (event.fingerprint) {
    out.fingerprint = event.fingerprint.map(part =>
      typeof part === 'string' ? scrubText(part, options) : part
    );
  }

  if (event.exception?.values) {
    out.exception = {
      ...event.exception,
      values: event.exception.values.map(value => ({
        ...value,
        ...(value.value !== undefined ? { value: scrubText(value.value, options) } : {}),
        ...(value.stacktrace !== undefined
          ? { stacktrace: scrubStacktrace(value.stacktrace, options) }
          : {}),
        ...(value.mechanism?.data
          ? { mechanism: { ...value.mechanism, data: scrubRecord(value.mechanism.data, options) } }
          : {}),
      })),
    };
  }
  if (event.threads?.values) {
    out.threads = {
      ...event.threads,
      values: event.threads.values.map(thread =>
        thread.stacktrace !== undefined
          ? { ...thread, stacktrace: scrubStacktrace(thread.stacktrace, options) }
          : thread
      ),
    };
  }

  if (event.request) {
    const { url, headers, method } = event.request;
    out.request = {
      ...(typeof method === 'string' && /^[A-Z]{3,7}$/.test(method) ? { method } : {}),
      ...(url !== undefined ? { url: sanitizeUrl(url, options) } : {}),
      ...(headers ? { headers: scrubHeaders(headers, options) } : {}),
    };
  }

  if (event.user) {
    out.user = event.user.id !== undefined ? { id: event.user.id } : {};
  }

  if (event.tags) {
    const tags: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(event.tags)) {
      if (OWN_TAGS.has(name)) {
        tags[name] = value;
      } else {
        scrubEntry(tags, name, value, options, 0);
      }
    }
    out.tags = tags;
  }

  if (event.breadcrumbs) {
    // Every outgoing event passes here, including breadcrumbs added straight
    // on a scope (they skip `beforeBreadcrumb`).
    out.breadcrumbs = event.breadcrumbs
      .filter(
        crumb =>
          !(typeof crumb.category === 'string' && DROPPED_BREADCRUMB_CATEGORIES.has(crumb.category))
      )
      .map(crumb => scrubBreadcrumb(crumb, options));
  }
  if (event.extra) out.extra = scrubRecord(event.extra, options);
  if (event.contexts) {
    const contexts: Record<string, unknown> = {};
    for (const [name, context] of Object.entries(event.contexts)) {
      const normalized = normalizeKey(name);
      // A context named after a credential or identity field gets the same
      // key rules as `extra`. SDK context names are never such words.
      if (SECRET_KEY.test(normalized)) continue;
      const safeName = scrubText(name, options);
      contexts[safeName] =
        SENSITIVE_KEY.test(normalized) && !RUNTIME_NAMED_CONTEXTS.has(name)
          ? REDACTED
          : scrubContext(name, context, options);
    }
    out.contexts = contexts;
  }
  if (event.spans) out.spans = event.spans.map(span => scrubSpan(span, options));
  if (event.debug_meta) out.debug_meta = scrubDebugMeta(event.debug_meta, options);

  // Every other top-level field is scrubbed unless it is structural SDK
  // metadata that carries no user content (ids, times, release, debug ids).
  const extraFields = out as Record<string, unknown>;
  for (const [key, value] of Object.entries(event)) {
    if (HANDLED_FIELDS.has(key) || STRUCTURAL_FIELDS.has(key)) continue;
    delete extraFields[key];
    scrubEntry(extraFields, key, value, options, 0);
  }

  return out as E;
}

// ── SDK options ─────────────────────────────────────────────────────────────

/**
 * Who the user of the failing screen is. Alert routing and the weekly digest
 * split by this tag.
 *
 * - `fleet`: flotilleros and drivers (STF `/user`, registration, onboarding).
 * - `backoffice`: PartRunner staff apps and admin screens.
 * - `client`: customer-facing screens.
 */
export type ErrorReportingSurface = 'fleet' | 'backoffice' | 'client';

export interface ErrorReportingConfig extends UrlScrubOptions {
  /** App registry id, such as `sube-tu-factura` or `nexus-portal`. */
  app: string;
  /** Surface for events whose path `surfaceForPath` does not classify. */
  surface: ErrorReportingSurface;
  /** Without a DSN the SDK stays disabled. */
  dsn?: string | null;
  /** `production`, `preview` or `development`. Defaults to `development`. */
  environment?: string | null;
  /** Commit SHA of the build, so issues map to a deploy and to source maps. */
  release?: string | null;
  /** Share of page loads and requests traced. Defaults to 0.05. */
  tracesSampleRate?: number;
  /** Classifies an event's page or route path when one app serves several surfaces. */
  surfaceForPath?: (path: string) => ErrorReportingSurface | undefined;
  /** Extra noise to ignore, added to the shared defaults. */
  ignoreErrors?: ReadonlyArray<string | RegExp>;
  /** Set `false` to keep the SDK off even when a DSN is present. */
  enabled?: boolean;
}

/** Browser noise that is never actionable. Network failures stay visible. */
export const DEFAULT_IGNORE_ERRORS: ReadonlyArray<string | RegExp> = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications',
  'Non-Error promise rejection captured',
  /^AbortError\b/,
  'signal is aborted without reason',
  'The user aborted a request',
];

/** Scripts injected by browser extensions. */
export const DEFAULT_DENY_URLS: ReadonlyArray<RegExp> = [
  /^(?:chrome|moz|safari(?:-web)?)-extension:\/\//i,
  /^chrome:\/\//i,
  /extensions\//i,
];

export const DEFAULT_TRACES_SAMPLE_RATE = 0.05;

/**
 * Default integrations whose payloads bypass every hook. Session envelopes
 * (release health) carry the raw user agent.
 */
export const UNSAFE_DEFAULT_INTEGRATIONS: ReadonlySet<string> = new Set([
  'BrowserSession',
  'ProcessSession',
]);

/**
 * Removes `UNSAFE_DEFAULT_INTEGRATIONS` from the SDK defaults:
 *
 * ```ts
 * integrations: defaults => [...withoutUnsafeIntegrations(defaults), Sentry.browserTracingIntegration()]
 * ```
 */
export function withoutUnsafeIntegrations<I extends { name: string }>(integrations: I[]): I[] {
  return integrations.filter(integration => !UNSAFE_DEFAULT_INTEGRATIONS.has(integration.name));
}

/** A dynamic sampling context: only its free-text field matters here. */
export interface ScrubbableDynamicSamplingContext {
  transaction?: string;
}

/** What the `createDsc` (a context) and `beforeEnvelope` (an envelope) hooks pass. */
export type ErrorReportingHookValue =
  | ScrubbableDynamicSamplingContext
  | readonly [{ trace?: ScrubbableDynamicSamplingContext }, ...unknown[]];

/**
 * The client hooks that the SDK-free integrations use. One signature, so that
 * Sentry's overloaded `Client.on` fits it.
 */
export interface ErrorReportingClient {
  on(
    hook: 'createDsc' | 'beforeEnvelope',
    callback: (value: ErrorReportingHookValue) => void
  ): unknown;
}

/** A Sentry integration, without the SDK types. */
export interface ErrorReportingIntegration {
  name: string;
  setup(client: ErrorReportingClient): void;
}

/**
 * Scrubs the transaction name in the dynamic sampling context. The SDK copies
 * a root span name into the envelope header and the `baggage` header before
 * any event hook runs. A standalone INP span is named after the clicked
 * element, so without a frozen pageload context its label would leave the
 * app there.
 *
 * Two hooks: `createDsc` scrubs the context where it is built (envelope and
 * `baggage` header, browser SDKs), and `beforeEnvelope` scrubs every envelope
 * header on every runtime. On `@sentry/node` an OpenTelemetry `createDsc`
 * handler added after `init` sets the raw name again, so there only the
 * envelope header is covered, not outgoing `baggage`.
 *
 * Pass the same config as `createErrorReportingOptions` (it is a
 * `UrlScrubOptions`):
 *
 * ```ts
 * integrations: defaults => [
 *   ...withoutUnsafeIntegrations(defaults),
 *   Sentry.browserTracingIntegration(),
 *   dynamicSamplingContextScrubber(config),
 * ]
 * ```
 */
export function dynamicSamplingContextScrubber(
  options: UrlScrubOptions = {}
): ErrorReportingIntegration {
  const urlOptions = resolvedUrlOptions(options);
  const scrub = (value: ErrorReportingHookValue) => {
    // An envelope is `[headers, items]`; a context is a plain object.
    const dsc = Array.isArray(value)
      ? (value as readonly [{ trace?: ScrubbableDynamicSamplingContext }])[0]?.trace
      : (value as ScrubbableDynamicSamplingContext);
    if (typeof dsc?.transaction === 'string') {
      dsc.transaction = scrubText(dsc.transaction, urlOptions);
    }
  };
  return {
    name: 'PartrunnerDynamicSamplingContextScrubber',
    setup(client) {
      client.on('createDsc', scrub);
      client.on('beforeEnvelope', scrub);
    },
  };
}

export interface ErrorReportingOptions {
  dsn: string | undefined;
  enabled: boolean;
  environment: string;
  release: string | undefined;
  sendDefaultPii: false;
  tracesSampleRate: number;
  maxBreadcrumbs: number;
  initialScope: { tags: { app: string } };
  ignoreErrors: Array<string | RegExp>;
  denyUrls: RegExp[];
  beforeSend: <E extends ScrubbableEvent>(event: E) => E;
  beforeSendTransaction: <E extends ScrubbableEvent>(event: E) => E;
  beforeSendSpan: <S extends ScrubbableSpan>(span: S) => S;
  /** Sentry Logs stay off: see `createErrorReportingOptions`. */
  enableLogs: false;
  beforeSendLog: <L extends ScrubbableLog>(log: L) => L | null;
  /** Sentry Metrics stay off, for the same reason as logs. */
  enableMetrics: false;
  beforeSendMetric: <M>(metric: M) => M | null;
  /** Spans are sent inside transactions, where `beforeSendTransaction` scrubs them. */
  traceLifecycle: 'static';
  beforeBreadcrumb: <B extends ScrubbableBreadcrumb>(breadcrumb: B) => B;
}

/**
 * Options to spread into `Sentry.init`. Every event gets the `app` and
 * `surface` tags and passes through `scrubEvent` before it leaves the app;
 * spans, logs and breadcrumbs pass through their own scrubbers.
 *
 * ```ts
 * Sentry.init({
 *   ...createErrorReportingOptions({
 *     app: 'sube-tu-factura',
 *     surface: 'fleet',
 *     dsn: import.meta.env.VITE_SENTRY_DSN,
 *     environment: import.meta.env.VITE_VERCEL_ENV,
 *     release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA,
 *     surfaceForPath: path => (path.startsWith('/admin') ? 'backoffice' : undefined),
 *   }),
 *   integrations: [Sentry.browserTracingIntegration()],
 * });
 * ```
 */
export function createErrorReportingOptions(config: ErrorReportingConfig): ErrorReportingOptions {
  const urlOptions = resolvedUrlOptions(config);
  const dsn = config.dsn || undefined;

  const tag = <E extends ScrubbableEvent>(event: E): E => {
    // Classify on the raw path: sanitising first would hide the route prefix.
    const path = eventPath(event);
    const surface =
      (typeof event.tags?.surface === 'string' ? event.tags.surface : undefined) ??
      (path !== undefined ? config.surfaceForPath?.(path) : undefined) ??
      config.surface;
    const scrubbed = scrubEvent(event, urlOptions);
    return {
      ...scrubbed,
      tags: { ...scrubbed.tags, app: config.app, surface },
    };
  };

  return {
    dsn,
    enabled: Boolean(dsn) && config.enabled !== false,
    environment: config.environment || 'development',
    release: config.release || undefined,
    sendDefaultPii: false,
    tracesSampleRate: config.tracesSampleRate ?? DEFAULT_TRACES_SAMPLE_RATE,
    maxBreadcrumbs: 50,
    initialScope: { tags: { app: config.app } },
    ignoreErrors: [...DEFAULT_IGNORE_ERRORS, ...(config.ignoreErrors ?? [])],
    denyUrls: [...DEFAULT_DENY_URLS],
    beforeSend: tag,
    beforeSendTransaction: tag,
    beforeSendSpan: span => scrubSpan(span, urlOptions),
    // Fail closed. Sentry merges scope attributes into a log AFTER
    // `beforeSendLog` runs, so no hook can scrub them: logs are not sent.
    enableLogs: false,
    beforeSendLog: () => null,
    // Same for metrics: on by default in Sentry 10, and scope attributes are
    // merged after `beforeSendMetric`.
    enableMetrics: false,
    beforeSendMetric: () => null,
    // Streamed spans (`traceLifecycle: 'stream'`) use another callback shape
    // with names and attributes that `beforeSendSpan` does not visit.
    traceLifecycle: 'static',
    beforeBreadcrumb: breadcrumb => scrubBreadcrumb(breadcrumb, urlOptions),
  };
}
