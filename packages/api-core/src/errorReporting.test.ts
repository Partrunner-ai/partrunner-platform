import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { htmlTreeAsString } from '@sentry/core';
import { describe, expect, it } from 'vitest';
import {
  createErrorReportingOptions,
  DEFAULT_IGNORE_ERRORS,
  DEFAULT_TOKEN_ROUTE_PREFIXES,
  dynamicSamplingContextScrubber,
  redactSensitiveText,
  resolveTokenRoutePrefixes,
  sanitizePath,
  sanitizeUrl,
  scrubBreadcrumb,
  scrubEvent,
  scrubText,
  stripDomAttributeValues,
  stripUrlSecrets,
  withoutUnsafeIntegrations,
  type ScrubbableEvent,
} from './observability';

const TOKEN_ROUTES = { tokenRoutePrefixes: ['/conductor', '/afiliacion'] };
const JWT =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwicm9sZSI6ImZsZWV0In0.c2lnbmF0dXJlLXZhbHVl';

describe('redactSensitiveText', () => {
  it.each([
    ['RFC persona moral', 'RFC ABC010203XY1 no coincide', 'RFC ************ no coincide'],
    ['RFC persona física', 'emisor GODE561231GR8', 'emisor *************'],
    ['RFC con Ñ', 'emisor ÑAÑO800101AB1', 'emisor *************'],
    ['CURP', 'CURP GODE561231HDFRRN09', 'CURP ******************'],
    ['CLABE', 'clabe 002180700000000017', 'clabe ******************'],
    ['email', 'sent to flota@example.com', 'sent to *****************'],
    ['amount', 'total $12,345.67 pending', 'total ********** pending'],
    ['phone', 'tel +52 55 1234 5678', 'tel *** ** **** ****'],
  ])('masks %s', (_label, input, expected) => {
    expect(redactSensitiveText(input)).toBe(expected);
  });

  it('masks session tokens and authorization values', () => {
    expect(redactSensitiveText(`cookie nexus_token=${JWT}`)).not.toContain('eyJ');
    expect(redactSensitiveText('Authorization: Bearer abcdefgh12345678')).toBe(
      'Authorization: ****** ****************'
    );
  });

  it('leaves ordinary error text readable', () => {
    const text = "TypeError: Cannot read properties of undefined (reading 'map')";
    expect(redactSensitiveText(text)).toBe(text);
  });

  it('masks very long text whole instead of scanning it', () => {
    const long = 'x'.repeat(5000);
    expect(redactSensitiveText(long)).toBe('*'.repeat(5000));
  });
});

describe('sanitizePath and sanitizeUrl', () => {
  it('replaces ids and keeps the route shape', () => {
    expect(sanitizePath('/user/facturas/3f2504e0-4f89-11d3-9a0c-0305e82c3301/42')).toBe(
      '/user/facturas/[id]/[id]'
    );
  });

  it('hides the secret segment of a token route', () => {
    expect(sanitizePath('/conductor/abc123/documentos', TOKEN_ROUTES)).toBe(
      '/conductor/[token]/documentos'
    );
    expect(sanitizePath('/conductor/abc123', { includeDefaultTokenRoutes: false })).toBe(
      '/conductor/abc123'
    );
  });

  it('redacts a segment that carries sensitive data', () => {
    expect(sanitizePath('/flotas/ABC010203XY1/facturas')).toBe('/flotas/[redacted]/facturas');
  });

  it('drops query and hash and keeps the origin of an absolute URL', () => {
    expect(sanitizeUrl('https://www.partrunner.app/user/flota?rfc=ABC010203XY1#x')).toBe(
      'https://www.partrunner.app/user/flota'
    );
    expect(sanitizeUrl('/api/cfdi/99?token=secret')).toBe('/api/cfdi/[id]');
  });

  it('never keeps the payload of a non-http URL', () => {
    expect(sanitizeUrl('data:text/plain;base64,SGVsbG8=')).toBe('data:[redacted]');
  });
});

describe('scrubText', () => {
  it('sanitises embedded URLs and method paths, then redacts', () => {
    expect(
      scrubText(
        'Failed to fetch https://api.partrunner.app/v1/flotas/123?rfc=ABC010203XY1 for flota@example.com'
      )
    ).toBe('Failed to fetch https://api.partrunner.app/v1/flotas/[id] for *****************');
    expect(scrubText('GET /afiliacion/tok_abc/paso?x=1', TOKEN_ROUTES)).toBe(
      'GET /afiliacion/[token]/paso'
    );
  });
});

describe('scrubBreadcrumb', () => {
  it('sanitises navigation and fetch URLs and drops query data', () => {
    expect(
      scrubBreadcrumb(
        {
          category: 'navigation',
          data: { from: '/conductor/abc123?x=1', to: '/user/facturas/77' },
        },
        TOKEN_ROUTES
      )
    ).toEqual({
      category: 'navigation',
      data: { from: '/conductor/[token]', to: '/user/facturas/[id]' },
    });
    expect(
      scrubBreadcrumb({
        category: 'fetch',
        data: {
          url: 'https://x.test/api?y=1',
          'http.query': '?y=1',
          status_code: 500,
        },
      })
    ).toEqual({
      category: 'fetch',
      data: { url: 'https://x.test/api', status_code: 500 },
    });
  });

  it('redacts console messages', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'RFC ABC010203XY1' }).message).toBe(
      'RFC ************'
    );
  });
});

describe('scrubEvent', () => {
  const stacktrace = {
    frames: [{ filename: '/assets/index-Dz8k2a9QpL3mN7vX1yB4.js', lineno: 1 }],
  };
  const event: ScrubbableEvent = {
    message: 'Upload failed for ABC010203XY1',
    transaction: 'GET /api/flotas/123/facturas?rfc=ABC010203XY1',
    exception: {
      values: [
        {
          type: 'Error',
          value: 'CLABE 002180700000000017 invalid',
          stacktrace,
        },
      ],
    },
    request: {
      url: 'https://www.partrunner.app/conductor/tok_secret?step=2',
      query_string: 'step=2',
      cookies: { nexus_token: JWT },
      data: { rfc: 'ABC010203XY1' },
      env: { REMOTE_ADDR: '10.0.0.1' },
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Cookie: `nexus_token=${JWT}`,
        Authorization: 'Bearer abcdefgh12345678',
        Referer: 'https://www.partrunner.app/user/flota?rfc=ABC010203XY1',
      },
    },
    user: {
      id: 'u-1',
      email: 'flota@example.com',
      ip_address: '10.0.0.1',
      username: 'Flota',
    },
    extra: {
      note: 'mail flota@example.com',
      token: 'abc',
      nested: { amount: '$1,000.00' },
    },
    contexts: {
      trace: {
        trace_id: '0123456789abcdef0123456789abcdef',
        span_id: '0123456789abcdef',
      },
      feedback: {
        message: 'my RFC is ABC010203XY1',
        contact_email: 'flota@example.com',
      },
    },
    spans: [
      {
        description: 'GET https://api.test/v1/x?rfc=ABC010203XY1',
        data: { 'http.query': 'rfc=x' },
      },
    ],
    tags: { surface: 'fleet' },
  };

  const out = scrubEvent(event, TOKEN_ROUTES);

  it('redacts messages but keeps exception types and stack frames for grouping', () => {
    expect(out.message).toBe('Upload failed for ************');
    expect(out.exception?.values?.[0]).toEqual({
      type: 'Error',
      value: 'CLABE ****************** invalid',
      stacktrace,
    });
    expect(out.transaction).toBe('GET /api/flotas/[id]/facturas');
  });

  it('keeps only a sanitised URL and safe headers from the request', () => {
    expect(out.request).toEqual({
      url: 'https://www.partrunner.app/conductor/[token]',
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Referer: 'https://www.partrunner.app/user/flota',
      },
    });
  });

  it('keeps only the user id', () => {
    expect(out.user).toEqual({ id: 'u-1' });
  });

  it('redacts extra and contexts but keeps trace ids', () => {
    expect(out.extra).toEqual({
      note: 'mail *****************',
      nested: { amount: '[redacted]' },
    });
    expect(out.contexts?.trace).toEqual(event.contexts?.trace);
    expect(out.contexts?.feedback).toEqual({
      message: 'my RFC is ************',
      contact_email: '[redacted]',
    });
  });

  it('sanitises span descriptions and drops span query data', () => {
    expect(out.spans).toEqual([{ description: 'GET https://api.test/v1/x', data: {} }]);
  });

  it('does not mutate the input event', () => {
    expect(event.user?.email).toBe('flota@example.com');
    expect(event.request?.cookies).toBeDefined();
  });

  it('leaves no sensitive value anywhere in the serialised event', () => {
    const json = JSON.stringify(out);
    for (const secret of [
      'ABC010203XY1',
      '002180700000000017',
      'flota@example.com',
      'tok_secret',
      JWT,
      'abcdefgh12345678',
      '10.0.0.1',
    ]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe('createErrorReportingOptions', () => {
  const base = {
    app: 'sube-tu-factura',
    surface: 'fleet' as const,
    dsn: 'https://key@o1.ingest.sentry.io/1',
    environment: 'production',
    release: 'abc123',
    ...TOKEN_ROUTES,
    surfaceForPath: (path: string) =>
      path.startsWith('/admin') ? ('backoffice' as const) : undefined,
  };

  it('is disabled without a DSN or when switched off', () => {
    expect(createErrorReportingOptions({ ...base, dsn: '' }).enabled).toBe(false);
    expect(createErrorReportingOptions({ ...base, dsn: null }).dsn).toBeUndefined();
    expect(createErrorReportingOptions({ ...base, enabled: false }).enabled).toBe(false);
    expect(createErrorReportingOptions(base).enabled).toBe(true);
  });

  it('never sends default PII and defaults environment and sample rate', () => {
    const options = createErrorReportingOptions({
      app: 'fds',
      surface: 'backoffice',
    });
    expect(options.sendDefaultPii).toBe(false);
    expect(options.environment).toBe('development');
    expect(options.tracesSampleRate).toBe(0.05);
    expect(options.release).toBeUndefined();
    expect(options.initialScope).toEqual({ tags: { app: 'fds' } });
  });

  it('adds app noise to the shared ignore list', () => {
    const options = createErrorReportingOptions({
      ...base,
      ignoreErrors: ['Custom noise'],
    });
    expect(options.ignoreErrors).toEqual([...DEFAULT_IGNORE_ERRORS, 'Custom noise']);
  });

  it('tags app and surface from the raw path, then scrubs', () => {
    const { beforeSend } = createErrorReportingOptions(base);
    const admin = beforeSend<ScrubbableEvent>({
      request: { url: 'https://www.partrunner.app/admin/finanzas/77?x=1' },
    });
    expect(admin.tags).toEqual({
      app: 'sube-tu-factura',
      surface: 'backoffice',
    });
    expect(admin.request?.url).toBe('https://www.partrunner.app/admin/finanzas/[id]');

    const fleet = beforeSend<ScrubbableEvent>({
      request: { url: 'https://www.partrunner.app/conductor/tok_secret' },
    });
    expect(fleet.tags).toEqual({ app: 'sube-tu-factura', surface: 'fleet' });

    const server = createErrorReportingOptions(base).beforeSendTransaction<ScrubbableEvent>({
      transaction: 'POST /admin/pagos/99',
    });
    expect(server.tags?.surface).toBe('backoffice');
    expect(server.transaction).toBe('POST /admin/pagos/[id]');
  });

  it('lets an explicit surface tag win over the path rule', () => {
    const { beforeSend } = createErrorReportingOptions(base);
    const event = beforeSend({
      request: { url: 'https://x.test/admin' },
      tags: { surface: 'client' },
    });
    expect(event.tags?.surface).toBe('client');
  });

  it('scrubs breadcrumbs through the same URL rules', () => {
    const { beforeBreadcrumb } = createErrorReportingOptions(base);
    expect(
      beforeBreadcrumb({
        category: 'navigation',
        data: { to: '/afiliacion/tok_1' },
      }).data
    ).toEqual({
      to: '/afiliacion/[token]',
    });
  });
});

describe('review regressions', () => {
  it('ships no lookbehind, which older iOS Safari cannot parse', () => {
    const source = readFileSync(join(import.meta.dirname, 'errorReporting.ts'), 'utf8');
    expect(source).not.toMatch(/\(\?<[!=]/);
  });

  it('keeps the RFC boundary character when masking', () => {
    expect(redactSensitiveText('(ABC010203XY1)')).toBe('(************)');
    expect(redactSensitiveText('ABC010203XY1')).toBe('************');
  });

  it('masks IP addresses and truncated JWTs', () => {
    expect(redactSensitiveText('connect ECONNREFUSED 203.0.113.45:5432 from 2001:db8::1')).toBe(
      'connect ECONNREFUSED ************:5432 from ***********'
    );
    expect(redactSensitiveText('at 12:30:45')).toBe('at 12:30:45');
    expect(redactSensitiveText('eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6ImFAYi5jb20ifQ')).not.toContain(
      'eyJ'
    );
  });

  it('sanitises relative paths and host paths without a scheme in free text', () => {
    expect(
      scrubText('Request failed: /conductor/AbCdEf12345?rfc=foo&folio=F-998', TOKEN_ROUTES)
    ).toBe('Request failed: /conductor/[token]');
    expect(scrubText('see app.partrunner.com/conductor/AbCdEf12345?x=1', TOKEN_ROUTES)).toBe(
      'see app.partrunner.com/conductor/[token]'
    );
    expect(scrubText('ratio 3 / 4 and 10/07/2026')).toBe('ratio 3 / 4 and 10/07/2026');
  });

  it('is idempotent on its own output', () => {
    const once = scrubText('GET /afiliacion/tok_abc/paso?x=1 https://a.test/u/42', TOKEN_ROUTES);
    expect(scrubText(once, TOKEN_ROUTES)).toBe(once);
  });

  it('matches token routes nested, with trailing slashes and in any case', () => {
    const options = { tokenRoutePrefixes: ['/api/conductor/', '/Afiliacion'] };
    expect(sanitizePath('/api/conductor/AbCdEf12345/docs', options)).toBe(
      '/api/conductor/[token]/docs'
    );
    expect(sanitizePath('/AFILIACION/tok.short~1', options)).toBe('/AFILIACION/[token]');
  });

  it('keeps long kebab-case route names readable', () => {
    expect(sanitizePath('/api/weekly-adjustments-approve/x')).toBe(
      '/api/weekly-adjustments-approve/x'
    );
    expect(sanitizePath('/api/finance/payment-receipt-archive')).toBe(
      '/api/finance/payment-receipt-archive'
    );
    expect(sanitizePath('/r/a1b2c3d4e5f6g7h8i9j0k')).toBe('/r/[id]');
  });

  it('scrubs trace data and otel attributes but keeps trace ids', () => {
    const out = scrubEvent(
      {
        contexts: {
          trace: {
            trace_id: '0123456789abcdef0123456789abcdef',
            span_id: '0123456789abcdef',
            op: 'http.server',
            data: {
              'http.target': '/conductor/SecretTok?rfc=XAXX010101000',
              'url.full': 'https://a.com/conductor/SecretTok?x=1',
              'url.path': '/conductor/SecretTok',
              'client.address': '203.0.113.9',
            },
          },
          otel: { attributes: { 'http.target': '/conductor/SecretTok?x=1' } },
        },
      },
      TOKEN_ROUTES
    );
    expect(out.contexts?.trace).toEqual({
      trace_id: '0123456789abcdef0123456789abcdef',
      span_id: '0123456789abcdef',
      op: 'http.server',
      data: {
        'http.target': '/conductor/[token]',
        'url.full': 'https://a.com/conductor/[token]',
        'url.path': '/conductor/[token]',
        'client.address': '[redacted]',
      },
    });
    expect(JSON.stringify(out.contexts?.otel)).not.toContain('SecretTok');
  });

  it('scrubs app tags, fingerprints, mechanism data, frame vars, frame URLs and threads', () => {
    const frames = [
      {
        filename: 'https://www.partrunner.app/conductor/SecretTok?x=1',
        abs_path: '/assets/index-Dz8k2a9QpL3mN7vX1yB4.js',
        function: 'onSubmit',
        lineno: 3,
        vars: { rfc: 'ABC010203XY1' },
      },
    ];
    const out = scrubEvent(
      {
        tags: { rfc: 'XAXX010101000', email: 'a@b.com', app: 'stf', release_channel: 'stable' },
        fingerprint: ['{{ default }}', 'flota@example.com'],
        exception: {
          values: [
            {
              type: 'Error',
              mechanism: { data: { url: '/x?rfc=ABC010203XY1' } },
              stacktrace: { frames },
            },
          ],
        },
        threads: { values: [{ stacktrace: { frames } }] },
      },
      TOKEN_ROUTES
    );
    const expectedFrame = {
      filename: 'https://www.partrunner.app/conductor/[token]',
      abs_path: '/assets/index-Dz8k2a9QpL3mN7vX1yB4.js',
      function: 'onSubmit',
      lineno: 3,
    };
    expect(out.tags).toEqual({
      rfc: '[redacted]',
      email: '[redacted]',
      app: 'stf',
      release_channel: 'stable',
    });
    expect(out.fingerprint).toEqual(['{{ default }}', '*****************']);
    expect(out.exception?.values?.[0]?.mechanism).toEqual({ data: { url: '/x' } });
    expect(out.exception?.values?.[0]?.stacktrace).toEqual({ frames: [expectedFrame] });
    expect(out.threads?.values?.[0]?.stacktrace).toEqual({ frames: [expectedFrame] });
  });

  it('keeps dates and deep primitives readable', () => {
    const deep = { a: { b: { c: { d: { e: { f: { g: { h: { i: 1 } } } } } } } } };
    const out = scrubEvent({ extra: { when: new Date('2026-10-07T00:00:00Z'), deep } });
    expect(out.extra?.when).toBe('2026-10-07T00:00:00.000Z');
    expect(JSON.stringify(out.extra?.deep)).toContain('[depth]');
    expect(scrubEvent({ extra: { n: 5 } }).extra).toEqual({ n: 5 });
  });

  it('scrubs streamed spans and never sends logs', () => {
    const options = createErrorReportingOptions({
      app: 'fds',
      surface: 'backoffice',
      ...TOKEN_ROUTES,
    });
    expect(
      options.beforeSendSpan({
        description: 'GET /conductor/SecretTok?x=1',
        data: { 'user.email': 'a@b.com', 'user.ip_address': '10.0.0.1', 'http.query': 'x=1' },
      })
    ).toEqual({
      description: 'GET /conductor/[token]',
      data: { 'user.email': '[redacted]', 'user.ip_address': '[redacted]' },
    });
    expect(options.enableLogs).toBe(false);
    expect(options.beforeSendLog({ message: 'payout for ABC010203XY1' })).toBeNull();
  });
});

describe('second review regressions', () => {
  it('reduces the response context to status and size, and scrubs trace tags', () => {
    const out = scrubEvent({
      contexts: {
        response: {
          status_code: 500,
          body_size: 12,
          cookies: { session: 'abc' },
          headers: { 'set-cookie': 'nexus_token=x' },
        },
        trace: { trace_id: 't1', span_id: 's1', tags: { owner: 'flota@example.com' } },
      },
    });
    expect(out.contexts?.response).toEqual({ type: undefined, status_code: 500, body_size: 12 });
    expect(out.contexts?.trace).toEqual({
      trace_id: 't1',
      span_id: 's1',
      tags: { owner: '*****************' },
    });
  });

  it('keeps runtime versions that look like IPs but scrubs other runtime fields', () => {
    const out = scrubEvent({
      contexts: {
        browser: { name: 'Chrome', version: '129.0.0.0' },
        os: { name: 'iOS', version: '17.4.1', build: '21E236' },
        device: { model: 'iPhone15,2', owner: 'flota@example.com' },
      },
    });
    expect(out.contexts?.browser).toEqual({ name: 'Chrome', version: '129.0.0.0' });
    expect(out.contexts?.os).toEqual({ name: 'iOS', version: '17.4.1', build: '21E236' });
    expect(out.contexts?.device).toEqual({ model: 'iPhone15,2', owner: '*****************' });
  });

  it('scrubs top-level fields it does not know and keeps SDK metadata', () => {
    const debugMeta = { images: [{ type: 'sourcemap', debug_id: 'abc', code_file: '/a.js' }] };
    const out = scrubEvent({
      server_name: '203.0.113.45',
      event_id: '0123456789abcdef0123456789abcdef',
      release: '1.2.3-20261007123456',
      debug_meta: debugMeta,
      custom: 'flota@example.com',
    } as ScrubbableEvent);
    const record = out as Record<string, unknown>;
    expect(record.server_name).toBe('[redacted]');
    expect(record.event_id).toBe('0123456789abcdef0123456789abcdef');
    expect(record.release).toBe('1.2.3-20261007123456');
    expect(record.debug_meta).toEqual(debugMeta);
    expect(record.custom).toBe('*****************');
  });

  it('scrubs breadcrumb categories', () => {
    expect(scrubBreadcrumb({ category: 'flota@example.com' }).category).toBe('*****************');
    expect(scrubBreadcrumb({ category: 'ui.click' }).category).toBe('ui.click');
  });

  it('applies key rules whatever the value type, and masks keys that are data', () => {
    const out = scrubEvent({
      extra: {
        amount: 1234.56,
        phone: 5512345678,
        accessToken: 'opaqueSecret',
        'x-api-key': 'k',
        'flota@example.com': true,
        count: 3,
        startedAt: 1791393615188,
        orderNumber: 12345678901,
      },
    });
    expect(out.extra).toEqual({
      amount: '[redacted]',
      phone: '[redacted]',
      '*****************': true,
      count: 3,
      startedAt: 1791393615188,
      orderNumber: '[redacted]',
    });
  });

  it('scrubs allowlisted header values', () => {
    const out = scrubEvent({
      request: {
        method: 'POST',
        url: 'https://x.test/a',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/129.0.0.0 Safari/537.36',
          'Content-Type': 'text/plain; owner=flota@example.com',
          Host: '203.0.113.45',
          Accept: 'text/html',
        },
      },
    });
    expect(out.request).toEqual({
      method: 'POST',
      url: 'https://x.test/a',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/129.0.0.0 Safari/537.36',
        'Content-Type': 'text/plain; owner=*****************',
        Host: '************',
        Accept: 'text/html',
      },
    });
    const weird = scrubEvent({ request: { headers: { 'user-agent': 'bot flota@example.com' } } });
    expect(weird.request?.headers).toEqual({});
  });

  it('hides IP-literal hosts in URLs and frame file names', () => {
    expect(sanitizeUrl('http://203.0.113.45:8080/api?token=secret')).toBe('http://[ip]:8080/api');
    expect(sanitizeUrl('http://[2001:db8::1]/x/42')).toBe('http://[ip]/x/[id]');
    expect(scrubText('fetch http://10.0.0.1/api failed')).toBe('fetch http://[ip]/api failed');
    const out = scrubEvent({
      exception: {
        values: [{ stacktrace: { frames: [{ filename: 'http://10.1.2.3/assets/app.js?v=1' }] } }],
      },
    });
    expect(out.exception?.values?.[0]?.stacktrace).toEqual({
      frames: [{ filename: 'http://[ip]/assets/app.js' }],
    });
  });
});

describe('third review regressions', () => {
  it('matches token routes through percent-encoding', () => {
    expect(sanitizePath('/%63onductor/SecretTok', TOKEN_ROUTES)).toBe('/%63onductor/[token]');
    expect(stripUrlSecrets('https://x.test/%63onductor/SecretTok/a.js', TOKEN_ROUTES)).toBe(
      'https://x.test/%63onductor/[token]/a.js'
    );
  });

  it('sanitises keys and context names that carry URLs', () => {
    const out = scrubEvent(
      {
        extra: { '/conductor/AbC123?folio=F-1': true },
        contexts: { 'https://x.test/conductor/AbC123': { ok: true } },
      },
      TOKEN_ROUTES
    );
    expect(out.extra).toEqual({ '/conductor/[token]': true });
    expect(out.contexts).toEqual({ 'https://x.test/conductor/[token]': { ok: true } });
  });

  it('applies key rules to unknown top-level fields', () => {
    const out = scrubEvent({
      accessToken: 'opaqueSecret',
      amount: 1234.56,
      note: 'flota@example.com',
    } as ScrubbableEvent) as Record<string, unknown>;
    expect(out).not.toHaveProperty('accessToken');
    expect(out.amount).toBe('[redacted]');
    expect(out.note).toBe('*****************');
  });

  it('masks IPv6 addresses with leading compression and keeps code paths readable', () => {
    expect(redactSensitiveText('connect ECONNREFUSED ::1:5432')).toBe(
      'connect ECONNREFUSED ********'
    );
    expect(redactSensitiveText('from ::ffff:10.0.0.1 now')).toBe('from *************** now');
    expect(redactSensitiveText('std::vector Foo::bar at 12:30:45')).toBe(
      'std::vector Foo::bar at 12:30:45'
    );
  });
});

describe('architecture review regressions', () => {
  it('redacts bare name keys in app data but keeps runtime product names', () => {
    const out = scrubEvent({
      extra: { customer: { name: 'Ana Operadora', username: 'ana' } },
      contexts: {
        browser: { name: 'Chrome', version: '129.0.0.0' },
        device: { name: "Ana's iPhone", model: 'iPhone15,2' },
      },
    });
    expect(out.extra).toEqual({ customer: { name: '[redacted]', username: '[redacted]' } });
    expect(out.contexts?.browser).toEqual({ name: 'Chrome', version: '129.0.0.0' });
    expect(out.contexts?.device).toEqual({ name: '[redacted]', model: 'iPhone15,2' });
  });
});

describe('fifth review regressions', () => {
  it('masks cookie headers and credential assignments in text and JSON strings', () => {
    expect(redactSensitiveText('Cookie: session=opaqueSecret; theme=dark')).toBe(
      'Cookie: ********************* **********'
    );
    expect(redactSensitiveText('retry with token=opaqueSecret&x=1')).toBe(
      'retry with token=************&x=1'
    );
    expect(redactSensitiveText('{"accessToken":"opaqueSecret","ok":true}')).toBe(
      '{"accessToken":"************","ok":true}'
    );
    expect(redactSensitiveText('x-api-key: abcdef123')).toBe('x-api-key: *********');
    expect(redactSensitiveText('session expired, sign in again')).toBe(
      'session expired, sign in again'
    );
  });

  it('turns metrics off and pins static tracing', () => {
    const options = createErrorReportingOptions({ app: 'fds', surface: 'backoffice' });
    expect(options.enableMetrics).toBe(false);
    expect(options.beforeSendMetric({ name: 'payout' })).toBeNull();
    expect(options.traceLifecycle).toBe('static');
  });
});

describe('sixth review regressions', () => {
  it('masks quoted credentials through their closing quote, and short values', () => {
    expect(redactSensitiveText('{"password":"s;Tr0ng Pass!","ok":true}')).toBe(
      '{"password":"******* *****","ok":true}'
    );
    expect(redactSensitiveText("auth token='a b;c' sent")).toBe("auth token='* ***' sent");
    expect(redactSensitiveText('session=a')).toBe('session=*');
  });

  it('sanitises root paths that carry only a query or a hash', () => {
    expect(scrubText('GET /?code=OAuthSecret done')).toBe('GET / done');
    expect(scrubText('redirect to /#access_token=secret')).toBe('redirect to /');
    expect(scrubText('ratio 3 / 4')).toBe('ratio 3 / 4');
  });

  it('applies key rules to context names', () => {
    const out = scrubEvent({
      contexts: {
        session: { value: 'opaqueSecret' },
        authorization: { scheme: 'x' },
        customer_email: { primary: 'x' },
        browser: { name: 'Chrome' },
      },
    });
    expect(out.contexts).toEqual({ customer_email: '[redacted]', browser: { name: 'Chrome' } });
  });
});

describe('seventh review regressions', () => {
  it('consumes the whole relative path, punctuation included', () => {
    expect(scrubText('GET /conductor/abc+SecretTok?code=OAuthSecret', TOKEN_ROUTES)).toBe(
      'GET /conductor/[token]'
    );
    expect(scrubText('see /files/a;b@c/x?y=1 now')).toBe('see /files/a;b@c/x now');
  });

  it('strips URL secrets from debug_meta but keeps debug ids', () => {
    const out = scrubEvent(
      {
        debug_meta: {
          images: [
            {
              type: 'sourcemap',
              debug_id: '11111111-1111-1111-1111-111111111111',
              code_file: 'https://app.test/conductor/SecretTok/app.js?token=x',
            },
          ],
        },
      },
      TOKEN_ROUTES
    );
    expect(out.debug_meta).toEqual({
      images: [
        {
          type: 'sourcemap',
          debug_id: '11111111-1111-1111-1111-111111111111',
          code_file: 'https://app.test/conductor/[token]/app.js',
        },
      ],
    });
  });
});

describe('eighth review regressions', () => {
  it('never cuts a long value short inside the length bound', () => {
    const url = `https://x.test/?padding=${'a'.repeat(2100)}&code=OAuthSecret`;
    expect(scrubText(`failed ${url}`)).toBe('failed https://x.test/');
    const quoted = `{"token":"${'b'.repeat(2100)}Secret"}`;
    expect(redactSensitiveText(quoted)).not.toContain('Secret');
  });

  it('masks short authorization values', () => {
    expect(redactSensitiveText('Authorization: Basic YTpi')).toBe('Authorization: ***** ****');
    expect(redactSensitiveText('Bearer abc')).toBe('****** ***');
  });

  it('scrubs IPs and URLs in user agents but keeps product versions', () => {
    const out = scrubEvent(
      {
        request: {
          headers: {
            'User-Agent':
              'ExampleBot/1.0 (+http://203.0.113.9/conductor/SecretTok) Chrome/129.0.0.0',
          },
        },
      },
      TOKEN_ROUTES
    );
    expect(out.request?.headers).toEqual({
      'User-Agent': 'ExampleBot/1.0 (+http://[ip]/conductor/[token] Chrome/129.0.0.0',
    });
  });
});

describe('performance', () => {
  it('stays linear on adversarial inputs at the length bound', () => {
    const inputs = [
      '/'.repeat(3999),
      ' /a'.repeat(1333),
      'token='.repeat(666),
      '1-'.repeat(1999),
      ':a'.repeat(1999),
      `https://${'a/'.repeat(1990)}`,
      ('abc@' + '1'.repeat(10) + ' ').repeat(250),
    ];
    const started = performance.now();
    for (const input of inputs) scrubText(input.slice(0, 3999), TOKEN_ROUTES);
    // Measured at ~10 ms in total; the bound only catches catastrophic backtracking.
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('ninth review regressions', () => {
  it('masks a whole Authorization header, Digest parameters included', () => {
    expect(
      redactSensitiveText(
        'Authorization: Digest username="alice", nonce="opaqueNonce", response="opaqueResponse"'
      )
    ).not.toMatch(/alice|opaqueNonce|opaqueResponse/);
  });

  it('removes URL credentials from frame and debug file names', () => {
    expect(stripUrlSecrets('https://alice:opaquePassword@example.test/app.js')).toBe(
      'https://example.test/app.js'
    );
    expect(stripUrlSecrets('https://alice:pw@10.0.0.1/app.js')).toBe('https://[ip]/app.js');
    expect(sanitizeUrl('https://alice:pw@example.test/x')).toBe('https://example.test/x');
  });

  it('masks IPv6 addresses that end in compression', () => {
    expect(redactSensitiveText('connect ECONNREFUSED 2001:db8::')).toBe(
      'connect ECONNREFUSED **********'
    );
    expect(redactSensitiveText('fe80:: up')).toBe('****** up');
    expect(redactSensitiveText('std::vector Foo::bar')).toBe('std::vector Foo::bar');
  });
});

describe('session integrations', () => {
  it('removes integrations whose payloads bypass the hooks', () => {
    const defaults = [{ name: 'BrowserSession' }, { name: 'Dedupe' }, { name: 'ProcessSession' }];
    expect(withoutUnsafeIntegrations(defaults)).toEqual([{ name: 'Dedupe' }]);
  });
});

describe('tenth review regressions', () => {
  it('fails closed on URLs that do not parse', () => {
    expect(sanitizeUrl('https://example.test:bad/conductor/SecretTok', TOKEN_ROUTES)).toBe(
      '[unparsed-url]'
    );
    expect(
      scrubText('fetch https://example.test:bad/conductor/SecretTok failed', TOKEN_ROUTES)
    ).toBe('fetch [unparsed-url] failed');
  });
});

/** A minimal element for Sentry's real `htmlTreeAsString` (no DOM in Node). */
function fakeElement(
  tagName: string,
  attrs: Record<string, string> = {},
  className = '',
  parentNode: unknown = null
) {
  return {
    tagName,
    className,
    id: attrs.id ?? '',
    parentNode,
    getAttribute: (name: string) => attrs[name] ?? null,
  };
}

describe('DOM interaction breadcrumbs', () => {
  const board = () => fakeElement('DIV', {}, 'board');
  const selectorFor = (label: string, parent: unknown = board()) =>
    htmlTreeAsString(
      fakeElement(
        'BUTTON',
        { 'aria-label': label, type: 'button' },
        'ticket-card',
        parent
      ) as never,
      { maxStringLength: 4000 }
    );

  it.each([
    'Ticket de Juana Prueba: no puedo subir',
    'Ticket "urgente" ] de Juana Prueba',
    'Juana Prueba > div[title="x"]',
    'x"] > span.Juana.Prueba[title="y',
    "Ticket de Juana Prueba' ] [x",
  ])('keeps only the real element path for aria-label %s', label => {
    const message = selectorFor(label);
    expect(message).toContain('Juana');
    const out = scrubBreadcrumb({ category: 'ui.click', message }).message;
    expect(out).toBe('div.board > button.ticket-card[…]');
  });

  it('stops at the first attribute, also on an ancestor', () => {
    const labelled = fakeElement('SECTION', { title: 'Cliente Juana Prueba' }, 'panel');
    const out = scrubBreadcrumb({
      category: 'ui.click',
      message: selectorFor('x', labelled),
    }).message;
    expect(out).toBe('section.panel[…]');
  });

  it('is idempotent through beforeBreadcrumb and beforeSend', () => {
    const { beforeBreadcrumb, beforeSend } = createErrorReportingOptions({
      app: 'fds',
      surface: 'backoffice',
    });
    const crumb = beforeBreadcrumb({ category: 'ui.click', message: selectorFor('Juana Prueba') });
    const event = beforeSend<ScrubbableEvent>({ breadcrumbs: [crumb] });
    expect(event.breadcrumbs).toEqual([
      { category: 'ui.click', message: 'div.board > button.ticket-card[…]' },
    ]);
  });

  it('is idempotent on its own output', () => {
    const once = stripDomAttributeValues(selectorFor('Juana Prueba'));
    expect(stripDomAttributeValues(once)).toBe(once);
  });

  it('redacts license plates by key', () => {
    expect(
      scrubEvent({ extra: { placa: 'ABC-123-D', vehicle: { licensePlate: '123ABC4' } } }).extra
    ).toEqual({ placa: '[redacted]', vehicle: { licensePlate: '[redacted]' } });
  });

  it('leaves non-DOM breadcrumbs alone', () => {
    expect(scrubBreadcrumb({ category: 'navigation', message: 'value [a="b"]' }).message).toBe(
      'value [a="b"]'
    );
  });

  it('removes console breadcrumbs from outgoing events', () => {
    const { beforeSend } = createErrorReportingOptions({ app: 'sales', surface: 'backoffice' });
    const event = beforeSend<ScrubbableEvent>({
      breadcrumbs: [
        {
          category: 'console',
          message: 'tool createClient {"company":"Transportes Juana","notes":"llamar"}',
          data: { arguments: [{ company: 'Transportes Juana' }] },
        },
        { category: 'navigation', data: { to: '/x' } },
      ],
    });
    expect(event.breadcrumbs).toEqual([{ category: 'navigation', data: { to: '/x' } }]);
  });
});

describe('DOM selectors in spans and web vitals', () => {
  const button = (label: string) =>
    htmlTreeAsString(
      fakeElement(
        'BUTTON',
        { 'aria-label': label, type: 'button' },
        'ticket-card',
        fakeElement('DIV', {}, 'board')
      ) as never,
      { maxStringLength: 4000 }
    );
  const article = (title: string) =>
    htmlTreeAsString(
      fakeElement('ARTICLE', { title }, 'ticket', fakeElement('MAIN')) as never,
      { maxStringLength: 4000 }
    );

  it('cuts the INP interaction span description', () => {
    const { beforeSendSpan } = createErrorReportingOptions({ app: 'fds', surface: 'backoffice' });
    const description = button('Ticket de Juana Prueba');
    expect(description).toContain('Juana');
    const span = beforeSendSpan({
      op: 'ui.interaction.click',
      description,
      data: { 'sentry.op': 'ui.interaction.click' },
    } as never) as { description: string };
    expect(span.description).toBe('div.board > button.ticket-card[…]');
  });

  it('cuts lcp.element and cls.source.N on the transaction', () => {
    const event = scrubEvent({
      type: 'transaction',
      contexts: {
        trace: {
          data: {
            'lcp.element': article('Cliente Juana Prueba'),
            'cls.source.1': button('Juana Prueba'),
          },
        },
      },
      spans: [{ op: 'ui.interaction.click', description: button('Juana Prueba') }],
    } as unknown as ScrubbableEvent);
    const all = JSON.stringify(event);
    expect(all).not.toContain('Juana');
    expect(all).toContain('main > article.ticket[…]');
    expect(all).toContain('div.board > button.ticket-card[…]');
  });

  it('cuts an attribute selector inside a message', () => {
    expect(scrubText('Invalid value at input.rfc[name="Juana Prueba"] in form')).toBe(
      'Invalid value at input.rfc[…]'
    );
  });

  it('keeps brackets that are not SDK attribute selectors', () => {
    expect(scrubText('items[0] failed: data-x=[1,2]')).toBe('items[0] failed: data-x=[1,2]');
  });

  it('is idempotent', () => {
    const once = scrubText(button('Juana Prueba'));
    expect(scrubText(once)).toBe(once);
  });

  it.each([
    ['type', 'input.rfc[type="text"][name="Juana Prueba"]'],
    ['alt', 'img.avatar[alt="Foto de Juana Prueba"]'],
    ['title', "td.cell[title='Juana Prueba']"],
  ])('cuts when %s is the first attribute', (_attribute, selector) => {
    expect(scrubText(selector)).toBe(`${selector.slice(0, selector.indexOf('['))}[…]`);
  });

  it('cuts before the length check, so a long label keeps the element path', () => {
    const description = button(`Ticket de Juana Prueba ${'x '.repeat(3000)}`);
    expect(description.length).toBeGreaterThan(4000);
    // The SDK keeps the first element whole and drops ancestors past the limit.
    expect(scrubText(description)).toBe('button.ticket-card[…]');
  });
});

describe('dynamicSamplingContextScrubber', () => {
  const hooks = () => {
    const registered: Record<string, (value: never) => void> = {};
    dynamicSamplingContextScrubber(TOKEN_ROUTES).setup({
      on: (name: string, callback: (value: never) => void) => {
        registered[name] = callback;
      },
    } as never);
    return registered;
  };
  const run = (transaction: string | undefined) => {
    const dsc: { transaction?: string; trace_id: string } = { transaction, trace_id: 'abc' };
    hooks().createDsc?.(dsc as never);
    return dsc;
  };

  it('cuts a selector name and scrubs paths in place', () => {
    expect(run('div.board > button.ticket-card[aria-label="Juana Prueba"]').transaction).toBe(
      'div.board > button.ticket-card[…]'
    );
    expect(run('GET /conductor/SecretTok').transaction).toBe('GET /conductor/[token]');
  });

  it('keeps parameterised names and other fields', () => {
    expect(run('/tickets/:id')).toEqual({ transaction: '/tickets/:id', trace_id: 'abc' });
    expect(run(undefined)).toEqual({ transaction: undefined, trace_id: 'abc' });
  });

  it('scrubs the envelope header on any runtime', () => {
    const envelope = [
      { trace: { transaction: 'payout GET /conductor/SecretTok', trace_id: 'abc' } },
      [],
    ];
    hooks().beforeEnvelope?.(envelope as never);
    expect(envelope[0]).toEqual({
      trace: { transaction: 'payout GET /conductor/[token]', trace_id: 'abc' },
    });
    const noTrace = [{ sent_at: 'x' }, []];
    hooks().beforeEnvelope?.(noTrace as never);
    expect(noTrace[0]).toEqual({ sent_at: 'x' });
  });
});

describe('default token routes', () => {
  const dscHooks = (options: Parameters<typeof dynamicSamplingContextScrubber>[0]) => {
    const registered: Record<string, (value: never) => void> = {};
    dynamicSamplingContextScrubber(options).setup({
      on: (name: string, callback: (value: never) => void) => {
        registered[name] = callback;
      },
    } as never);
    return registered;
  };
  const dscName = (
    options: Parameters<typeof dynamicSamplingContextScrubber>[0],
    transaction: string
  ) => {
    const dsc = { transaction };
    dscHooks(options).createDsc?.(dsc as never);
    return dsc.transaction;
  };
  const app = {
    app: 'fds',
    surface: 'backoffice' as const,
    dsn: 'https://k@o1.ingest.sentry.io/1',
  };

  it('exports the STF public link prefixes, frozen', () => {
    expect(DEFAULT_TOKEN_ROUTE_PREFIXES).toEqual(['/conductor', '/afiliacion']);
    expect(Object.isFrozen(DEFAULT_TOKEN_ROUTE_PREFIXES)).toBe(true);
  });

  it('masks the default routes without any app config', () => {
    expect(sanitizePath('/conductor/abc123')).toBe('/conductor/[token]');
    expect(sanitizePath('/afiliacion/tok_1/paso-2')).toBe('/afiliacion/[token]/paso-2');
    expect(sanitizeUrl('https://www.partrunner.app/Afiliacion/tok_1?x=1')).toBe(
      'https://www.partrunner.app/Afiliacion/[token]'
    );
    expect(stripUrlSecrets('https://app.test/conductor/tok_1/app.js?v=1')).toBe(
      'https://app.test/conductor/[token]/app.js'
    );
    expect(scrubText('Request failed: /conductor/AbCdEf12345?rfc=foo')).toBe(
      'Request failed: /conductor/[token]'
    );

    const options = createErrorReportingOptions(app);
    expect(
      options.beforeSend<ScrubbableEvent>({ request: { url: 'https://x.test/conductor/tok_1' } })
        .request?.url
    ).toBe('https://x.test/conductor/[token]');
    expect(options.beforeBreadcrumb({ data: { to: '/afiliacion/tok_1' } }).data).toEqual({
      to: '/afiliacion/[token]',
    });
    expect(options.beforeSendSpan({ description: 'GET /afiliacion/tok_1' }).description).toBe(
      'GET /afiliacion/[token]'
    );
    expect(dscName(undefined, 'GET /conductor/SecretTok')).toBe('GET /conductor/[token]');
  });

  it('applies the defaults together with the app prefixes', () => {
    const options = { tokenRoutePrefixes: ['/portal'] };
    expect(sanitizePath('/portal/tok_1', options)).toBe('/portal/[token]');
    expect(sanitizePath('/conductor/tok_1', options)).toBe('/conductor/[token]');
    expect(sanitizePath('/afiliacion/tok_1', options)).toBe('/afiliacion/[token]');
    const { beforeSend } = createErrorReportingOptions({ ...app, ...options });
    expect(
      beforeSend<ScrubbableEvent>({ message: 'GET /portal/tok_1 then /conductor/tok_2' }).message
    ).toBe('GET /portal/[token] then /conductor/[token]');
    expect(dscName(options, 'GET /portal/tok_1 /afiliacion/tok_2')).toBe(
      'GET /portal/[token] /afiliacion/[token]'
    );
  });

  it('masks each matching prefix when an app prefix nests under a default', () => {
    // Fail closed: the longer app prefix never unmasks the default token segment.
    const nested = { tokenRoutePrefixes: ['/conductor/perfil'] };
    expect(sanitizePath('/conductor/perfil/tok_1', nested)).toBe('/conductor/[token]/[token]');
  });

  it('masks the next segment of any /afiliacion route (accepted trade-off)', () => {
    // Supply's `/afiliacion/[collection]` pages lose the collection name: data
    // is removed, never leaked. An app that needs it opts out explicitly.
    expect(sanitizePath('/afiliacion/transportistas')).toBe('/afiliacion/[token]');
    expect(
      sanitizePath('/afiliacion/transportistas', {
        includeDefaultTokenRoutes: false,
        tokenRoutePrefixes: ['/conductor'],
      })
    ).toBe('/afiliacion/transportistas');
  });

  it('lets an app opt out of the defaults explicitly', () => {
    const optOut = { includeDefaultTokenRoutes: false };
    expect(sanitizePath('/conductor/abc123', optOut)).toBe('/conductor/abc123');
    expect(scrubText('GET /afiliacion/abc123', optOut)).toBe('GET /afiliacion/abc123');
    expect(stripUrlSecrets('https://a.test/conductor/abc123/x.js', optOut)).toBe(
      'https://a.test/conductor/abc123/x.js'
    );
    expect(sanitizePath('/portal/tok_1', { ...optOut, tokenRoutePrefixes: ['/portal'] })).toBe(
      '/portal/[token]'
    );

    const options = createErrorReportingOptions({ ...app, ...optOut });
    expect(
      options.beforeSend<ScrubbableEvent>({ request: { url: 'https://x.test/conductor/abc123' } })
        .request?.url
    ).toBe('https://x.test/conductor/abc123');
    expect(dscName(optOut, 'GET /conductor/abc123')).toBe('GET /conductor/abc123');
    // `true` is the same as leaving the option out.
    expect(sanitizePath('/conductor/abc123', { includeDefaultTokenRoutes: true })).toBe(
      '/conductor/[token]'
    );
  });

  it('lists each prefix once', () => {
    expect(resolveTokenRoutePrefixes()).toEqual(['/conductor', '/afiliacion']);
    expect(resolveTokenRoutePrefixes(TOKEN_ROUTES)).toEqual(['/conductor', '/afiliacion']);
    expect(
      resolveTokenRoutePrefixes({
        tokenRoutePrefixes: ['/Conductor/', '/afiliacion//', '/portal', '/portal/', ''],
      })
    ).toEqual(['/conductor', '/afiliacion', '/portal']);
    expect(resolveTokenRoutePrefixes({ includeDefaultTokenRoutes: false })).toEqual([]);
    expect(
      resolveTokenRoutePrefixes({ includeDefaultTokenRoutes: false, tokenRoutePrefixes: ['/x'] })
    ).toEqual(['/x']);
  });

  it('gives an app that passes the two prefixes the same output as one that does not', () => {
    const event = (): ScrubbableEvent => ({
      message: 'Upload failed at https://www.partrunner.app/conductor/SecretTok?x=1',
      request: { url: 'https://www.partrunner.app/afiliacion/tok_1/paso?rfc=ABC010203XY1' },
      transaction: 'GET /conductor/SecretTok',
      breadcrumbs: [
        { category: 'navigation', data: { from: '/conductor/a1', to: '/afiliacion/b2' } },
      ],
      exception: {
        values: [
          {
            type: 'Error',
            value: 'fetch /afiliacion/tok_2 failed',
            stacktrace: {
              frames: [{ filename: 'https://app.test/conductor/tok_3/app.js?v=1', lineno: 1 }],
            },
          },
        ],
      },
      spans: [{ description: 'POST /conductor/tok_4/docs', data: { url: '/afiliacion/tok_5' } }],
    });
    const explicit = createErrorReportingOptions({ ...app, ...TOKEN_ROUTES });
    const implicit = createErrorReportingOptions(app);
    expect(explicit.beforeSend(event())).toEqual(implicit.beforeSend(event()));
    expect(explicit.beforeSendTransaction(event())).toEqual(
      implicit.beforeSendTransaction(event())
    );
    expect(explicit.beforeSend(event()).request?.url).toBe(
      'https://www.partrunner.app/afiliacion/[token]/paso'
    );
    const span = { description: 'GET /conductor/tok_1', data: { 'url.full': '/afiliacion/tok_2' } };
    expect(explicit.beforeSendSpan({ ...span })).toEqual(implicit.beforeSendSpan({ ...span }));
    const crumb = { category: 'fetch', data: { url: 'https://x.test/conductor/tok_1?a=1' } };
    expect(explicit.beforeBreadcrumb({ ...crumb })).toEqual(
      implicit.beforeBreadcrumb({ ...crumb })
    );
    expect(dscName(TOKEN_ROUTES, 'GET /afiliacion/tok_1')).toBe(
      dscName(undefined, 'GET /afiliacion/tok_1')
    );
  });
});

describe('encoded slashes in token routes', () => {
  it('masks a segment whose decoded value holds a slash', () => {
    expect(sanitizePath('/conductor%2FSecretTok/x')).toBe('/[token]/x');
    expect(sanitizePath('/conductor%5CSecretTok')).toBe('/[token]');
    expect(stripUrlSecrets('https://app.test/conductor%2FSecretTok/x?y=1')).toBe(
      'https://app.test/[token]/x'
    );
  });

  it('keeps the other segment indexes right after an encoded slash', () => {
    expect(sanitizePath('/a%2Fb/conductor/SecretTok')).toBe('/[token]/conductor/SecretTok');
    expect(sanitizePath('/conductor/SecretTok/a%2Fb')).toBe('/conductor/[token]/[token]');
  });

  it('masks malformed and double-encoded slash segments', () => {
    expect(sanitizePath('/conductor%2F%E0%A4SecretTok/x')).toBe('/[token]/x');
    expect(sanitizePath('/conductor%252FSecretTok/x')).toBe('/[token]/x');
    expect(sanitizePath('/conductor%25252fSecretTok')).toBe('/[token]');
    expect(stripUrlSecrets('https://h/conductor%252FSecretTok/app.js')).toBe('https://h/[token]/app.js');
    expect(sanitizePath('/a%20b/c')).toBe('/a%20b/c');
  });

  it('is idempotent', () => {
    const once = sanitizePath('/conductor%2FSecretTok/x');
    expect(sanitizePath(once)).toBe(once);
  });
});

describe('names of uploaded files in URLs', () => {
  const host = 'https://abc.supabase.co';
  const names = /juan|perez|p%C3%A9rez|brien|lopez|maria/i;

  it.each([
    ['/storage/v1/object/fleet-docs/Juan%20Perez%20INE.pdf', '/storage/v1/object/fleet-docs/[file].pdf'],
    ['/storage/v1/object/public/docs/Juan Perez.PDF', '/storage/v1/object/public/docs/[file].pdf'],
    ['/storage/v1/object/sign/docs/42/juan-perez/ine', '/storage/v1/object/sign/docs/[id]/[redacted]/[redacted]'],
    ['/storage/v1/object/upload/sign/docs/juan.perez', '/storage/v1/object/upload/sign/docs/[redacted]'],
    ['/storage/v1/object/info/docs/maria.jpg', '/storage/v1/object/info/docs/[file].jpg'],
    ['/storage/v1/object/public/public/maria/a.png', '/storage/v1/object/public/public/[redacted]/[file].png'],
    ['/storage/v1/render/image/public/fotos/maria.webp', '/storage/v1/render/image/public/fotos/[file].webp'],
    ['/uploads/Juan%20O\'Brien%20(1).xlsx', '/uploads/[file].xlsx'],
    ['/uploads/maria.pdf%20(1)', '/uploads/[file].pdf'],
  ])('masks %s with and without the host, and twice gives the same', (raw, expected) => {
    for (const origin of [host, '']) {
      const once = sanitizeUrl(`${origin}${raw}?token=x`);
      expect(once).toBe(`${origin}${expected}`);
      expect(sanitizeUrl(once)).toBe(once);
    }
  });

  it.each([
    '/storage/v1/object/list/fleet-docs',
    '/storage/v1/object/public/fleet-docs',
    '/storage/v1/bucket/fleet-docs',
    '/rest/v1/rpc/fn_portal_adoption_metrics',
    '/api/chat.postMessage',
    '/api/users.info',
    '/v1.0/me/messages',
    '/_next/static/chunks/main.js',
    '/.well-known/openid-configuration',
    '/orders.json',
  ])('keeps the route %s', path => {
    expect(sanitizeUrl(`${host}${path}`)).toBe(`${host}${path}`);
  });

  it.each([
    "/a'/conductor/SecretTok'",
    "/a'https://app.test/conductor/SecretTok'",
    "https://h.test/a'app.partrunner.com/conductor/SecretTok'",
    '/a"/conductor/SecretTok"',
    'GET https://h.test/a(/conductor/SecretTok',
    'https://h.test/x.pdf;https://h.test=/conductor/SecretTok',
  ])('still masks a token route after a delimiter: %s', text => {
    expect(scrubText(text)).not.toContain('SecretTok');
  });

  it.each([
    ['https://h.test/uploads/Juan-Perez.pdf: 409', 'https://h.test/uploads/[file].pdf: 409'],
    ['Failed (https://h.test/uploads/Juan-Perez.pdf)', 'Failed (https://h.test/uploads/[file].pdf)'],
    ['Failed (/uploads/Juan-Perez.pdf).', 'Failed (/uploads/[file].pdf).'],
    ['Missing https://h.test/uploads/Juan-Perez.pdf.', 'Missing https://h.test/uploads/[file].pdf.'],
    ['h.test/uploads/Juan-Perez.PDF, retry', 'h.test/uploads/[file].pdf, retry'],
    ['/uploads/Juan-Perez.pdf;v=Juan', '/uploads/[file].pdf'],
    ["GET /uploads/O'Brien.pdf:", 'GET /uploads/[file].pdf:'],
    ['https://h.test/uploads/Juan(1).pdf failed', 'https://h.test/uploads/[file].pdf failed'],
  ])('masks a file name before punctuation: %s', (text, expected) => {
    expect(scrubText(text)).toBe(expected);
    expect(scrubText(expected)).toBe(expected);
  });

  it.each(['/api/chat.postMessage: 500', '(/static/main.js)', '/orders.json, retry', '/api/app.key.list: 404'])(
    'keeps a route before punctuation: %s',
    text => expect(scrubText(text)).toBe(text)
  );

  it('masks the folders of a storage key after a double slash or a quote', () => {
    for (const route of ['//storage/v1/object/docs', '/storage//v1/object//docs']) {
      const masked = `${host}${route}/[redacted]/[file].pdf`;
      expect(sanitizeUrl(`${host}${route}/maria/a.pdf`)).toBe(masked);
      expect(scrubText(`Failed: ${host}${route}/maria/a.pdf (409)`)).toBe(`Failed: ${masked} (409)`);
    }
    for (const clean of [sanitizeUrl, scrubText]) {
      expect(clean('//storage/v1/object/docs/maria/a.pdf')).toBe(
        'https://storage/v1/object/docs/[redacted]/[file].pdf'
      );
    }
    expect(scrubText(`GET ${host}/storage/v1/object/docs/O'Brien/maria/ine?token=x`)).toBe(
      `GET ${host}/storage/v1/object/docs/[redacted]/[redacted]/[redacted]`
    );
  });

  it.each([
    'https://h.test/a.pdf:Bearer SecretTok',
    '/a.json.pdf:session: SecretTok',
    '/storage/v1/object/docs/token= SecretTok',
    'Bearer //storage/v1/object/public/docs/session: SecretTok',
    `Unexpected token 't', "token=" is not valid JSON SecretTok`,
  ])('never masks a key and leaves its value: %s', text => {
    expect(scrubText(text)).not.toContain('SecretTok');
  });

  it('drops the query with the file name', () => {
    expect(scrubText("https://h.test/O'Brien/token=x.pdf?SecretTok")).not.toContain('SecretTok');
    expect(scrubText("/O'Brien/token=x.pdf#SecretTok")).not.toContain('SecretTok');
  });

  it('keeps the start of a very long path and drops the rest', () => {
    const long = `/api/weeks/42/${'a/'.repeat(5000)}Juan.pdf`;
    const out = sanitizePath(long);
    expect(out.startsWith('/api/weeks/[id]/a/')).toBe(true);
    expect(out.endsWith('/a/[redacted]')).toBe(true);
    expect(out.length).toBeLessThan(4100);
    expect(sanitizePath(`/${'x'.repeat(5000)}`)).toBe('/[redacted]');
    expect(sanitizePath(`/conductor/${'x'.repeat(5000)}`)).toBe('/conductor/[redacted]');
    expect(sanitizePath('/'.repeat(5000) + 'x')).toBe('/[redacted]');
  });

  // Generous limits: each case takes a few ms, and seconds when a pattern is quadratic.
  it.each(['.pdf(', '.pdf)', '.pdf:', "'.", '/a', '/', '%0A.pdf ', '/storage/v1/object/a'])(
    'stays fast on a long hostile path of %s',
    unit => {
      const started = performance.now();
      for (const end of ['x', '%0Ax', '\nx']) {
        const text = `/a${unit.repeat(Math.ceil(3980 / unit.length))}`.slice(0, 3980) + end;
        scrubText(text);
        const url = `/api/x/${unit.repeat(Math.ceil(256_000 / unit.length))}${end}`;
        sanitizeUrl(url);
        sanitizePath(url);
        scrubEvent({
          request: { url },
          transaction: url,
          breadcrumbs: Array.from({ length: 6 }, () => ({ data: { url } })),
        });
      }
      expect(performance.now() - started).toBeLessThan(3000);
    }
  );

  it('masks them in breadcrumbs, spans and messages, and keeps the host and the route', () => {
    const path = "/storage/v1/object/docs/Juan%20O'Brien%20(1).pdf";
    const url = `${host}${path}`;
    const event = scrubEvent({
      message: `Upload failed: ${host}/storage/v1/object/docs/Maria%20Lopez.pdf (409)`,
      breadcrumbs: [{ category: 'fetch', data: { url, method: 'POST', status_code: 400 } }],
      spans: [
        {
          description: `POST ${url}`,
          data: { 'url.full': url, 'url.path': path, 'http.target': path, 'http.url': url, url },
        },
        { description: `GET ${path}` },
      ],
    });
    expect(JSON.stringify(event)).not.toMatch(names);
    expect(event.message).toBe(`Upload failed: ${host}/storage/v1/object/docs/[file].pdf (409)`);
    expect(event.breadcrumbs?.[0]?.data?.url).toBe(`${host}/storage/v1/object/docs/[file].pdf`);
    expect(event.spans?.[0]?.description).toBe(`POST ${host}/storage/v1/object/docs/[file].pdf`);
    expect(event.spans?.[1]?.description).toBe('GET /storage/v1/object/docs/[file].pdf');
  });
});

describe('the body piece in a JSON parse error', () => {
  const parseError = (body: string): string => {
    try {
      JSON.parse(body);
    } catch (error) {
      return (error as Error).message;
    }
    throw new Error('valid JSON');
  };

  it.each([
    'Juan Perez',
    'Juan Perez no tiene una ruta asignada',
    '{"id": 1, "x": Juan Perez, "y": 2, "z": 3}',
    '{"id": 1, "nombre completo": Juan',
    '"a", Juan "Perez" \n Juan Perez Juan Perez',
  ])('is masked as this engine writes it: %s', body => {
    const message = scrubText(`Error: ${parseError(body)}`);
    expect(message).not.toMatch(/juan|perez|uan|nombre/i);
    expect(scrubText(message)).toBe(message);
  });

  it.each([
    [`Unexpected token 'J', "Juan Perez"... is not valid JSON`, `Unexpected token 'J', "[redacted]"... is not valid JSON`],
    [`Unexpected token 'J', ..."x": Juan Pe"... is not valid JSON`, `Unexpected token 'J', ..."[redacted]"... is not valid JSON`],
    [`"Juan Perez" is not valid JSON`, `"[redacted]" is not valid JSON`],
    [`Unexpected token 'J', "Juan Pe`, `Unexpected token 'J', "[redacted]`],
    [`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`, `Unexpected token '<', "<!DOCTYPE[redacted]"... is not valid JSON`],
    [`Unexpected token '<', "<html>Juan" is not valid JSON`, `Unexpected token '<', "<html[redacted]" is not valid JSON`],
    [`JSON Parse error: Unexpected identifier "Juan"`, `JSON Parse error: Unexpected identifier "[redacted]"`],
    [`"undefined" is not valid JSON`, `"undefined" is not valid JSON`],
    [`"[object Object]" is not valid JSON`, `"[object Object]" is not valid JSON`],
    [`In "weeks": Unexpected token 'J', "Juan" is not valid JSON; retry "now"`, `In "weeks": Unexpected token 'J', "[redacted]" is not valid JSON; retry "now"`],
    ['Unexpected end of JSON input', 'Unexpected end of JSON input'],
    [`Unexpected token ',' in "weeks"`, `Unexpected token ',' in "weeks"`],
  ])('%s', (message, expected) => {
    expect(scrubText(message)).toBe(expected);
    expect(scrubText(expected)).toBe(expected);
    expect(scrubEvent({ exception: { values: [{ type: 'SyntaxError', value: message }] } }).exception?.values?.[0]?.value).toBe(
      expected
    );
  });

  it('stays fast on hostile text', () => {
    const started = performance.now();
    for (const unit of ['"', '" is not valid JSON', `Unexpected token 'J', "`, `Unexpected token `, 'JSON Parse error: Unexpected identifier "'])
      scrubText(unit.repeat(4000).slice(0, 3990));
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
