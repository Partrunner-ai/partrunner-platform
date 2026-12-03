import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaptureHintLike } from './errorCaptureShared';
import {
  createUnexpectedErrorReporter,
  installApiJsonParseCapture,
  isUnexpectedProgrammingError,
} from './observability-client';

function fakeSdk() {
  const calls: Array<{ error: unknown; hint?: CaptureHintLike }> = [];
  return {
    calls,
    captureException(error: unknown, hint?: CaptureHintLike) {
      calls.push({ error, hint });
      return 'id';
    },
  };
}

class BusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessError';
  }
}

describe('isUnexpectedProgrammingError', () => {
  it('accepts programming and contract failures', () => {
    for (const e of [new TypeError('x is undefined'), new SyntaxError('bad'), new RangeError('r'), new ReferenceError('y')]) {
      expect(isUnexpectedProgrammingError(e)).toBe(true);
    }
    expect(isUnexpectedProgrammingError(Object.assign(new Error('issues'), { name: 'ZodError' }))).toBe(true);
  });

  it('rejects network failures of Chrome, Safari and Firefox', () => {
    for (const m of [
      'Failed to fetch',
      'Load failed',
      'NetworkError when attempting to fetch resource.',
      'cancelled',
      'The network connection was lost.',
      'network error',
      'Error in input stream',
      'The request timed out.',
      'Could not connect to the server.',
      'A server with the specified hostname could not be found.',
      'Importing a module script failed.',
      'cancelado',
      'Se ha perdido la conexión de red.',
      'Load failed (api.example.com)',
      'Fetch API cannot load https://app.test/api/weeks?x=1 due to access control checks.',
      'Fetch API cannot load https://app.test/api/weeks due to access control checks',
    ]) {
      expect(isUnexpectedProgrammingError(new TypeError(m))).toBe(false);
    }
  });

  it('keeps real bugs whose text only contains a network word', () => {
    for (const m of [
      "Cannot read properties of undefined (reading 'cancelled')",
      "Cannot read properties of null (reading 'canceled_at')",
      'order.canceled_at is not a function',
      'isCancelled is not a function',
      'x.aborted is not a function',
      'Cannot read properties of undefined (reading \'networkError\')',
      'Bug: Fetch API cannot load https://app.test/a due to access control checks',
      'Fetch API cannot load https://app.test/a due to access control checks of x.y',
      'Fetch API cannot load',
    ]) {
      expect(isUnexpectedProgrammingError(new TypeError(m))).toBe(true);
    }
  });

  it('reads a long hostile message fast', () => {
    const started = performance.now();
    isUnexpectedProgrammingError(new TypeError(`Fetch API cannot load ${'x due to '.repeat(30_000)}`));
    isUnexpectedProgrammingError(new TypeError(`Fetch API cannot load ${'x'.repeat(250_000)} due to`));
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('rejects aborts, business errors, plain Errors and non-errors', () => {
    expect(isUnexpectedProgrammingError(new DOMException('x', 'AbortError'))).toBe(false);
    expect(isUnexpectedProgrammingError(new BusinessError('No tienes permiso'))).toBe(false);
    expect(isUnexpectedProgrammingError(new Error('plain'))).toBe(false);
    expect(isUnexpectedProgrammingError('TypeError')).toBe(false);
    expect(isUnexpectedProgrammingError(null)).toBe(false);
  });
});

describe('createUnexpectedErrorReporter', () => {
  it('reports as a handled warning with scope', () => {
    const sdk = fakeSdk();
    const reporter = createUnexpectedErrorReporter({ sentry: sdk });
    const error = new TypeError("Cannot read properties of undefined (reading 'x')");
    expect(reporter.reportUnexpected(error, { scope: 'weeks-screen' })).toBe(true);
    expect(sdk.calls[0]!.error).toBe(error);
    expect(sdk.calls[0]!.hint).toMatchObject({
      mechanism: { handled: true },
      captureContext: { level: 'warning', tags: { scope: 'weeks-screen', handled: 'true' } },
    });
  });

  it('ignores what is expected', () => {
    const sdk = fakeSdk();
    const reporter = createUnexpectedErrorReporter({ sentry: sdk, isExpected: e => (e as Error).message === 'known' });
    expect(reporter.reportUnexpected(new TypeError('Failed to fetch'))).toBe(false);
    expect(reporter.reportUnexpected(new BusinessError('x'))).toBe(false);
    expect(reporter.reportUnexpected(new TypeError('known'))).toBe(false);
    expect(sdk.calls).toHaveLength(0);
  });

  it('sends one per key per 60 s, and at most 20 per page load', () => {
    let clock = 0;
    const sdk = fakeSdk();
    const reporter = createUnexpectedErrorReporter({ sentry: sdk, now: () => clock });
    reporter.reportUnexpected(new TypeError('same 1'), { scope: 'a' });
    reporter.reportUnexpected(new TypeError('same 2'), { scope: 'a' }); // digits differ: same key
    expect(sdk.calls).toHaveLength(1);
    clock += 61_000;
    reporter.reportUnexpected(new TypeError('same 3'), { scope: 'a' });
    expect(sdk.calls).toHaveLength(2);
    for (let i = 0; i < 40; i += 1) reporter.reportUnexpected(new TypeError(`distinct-${'x'.repeat(i)}`), { scope: 'b' });
    expect(sdk.calls).toHaveLength(20);
  });

  it('never throws, even when the SDK does', () => {
    const reporter = createUnexpectedErrorReporter({
      sentry: {
        captureException() {
          throw new Error('sdk down');
        },
      },
    });
    expect(() => reporter.reportUnexpected(new TypeError('x'))).not.toThrow();
    expect(() => reporter.reportUnexpected(undefined)).not.toThrow();
  });

  it('works before Sentry is ready: a getter queues, then sends', () => {
    const sdk = fakeSdk();
    let ready = undefined as typeof sdk | undefined;
    const reporter = createUnexpectedErrorReporter({ sentry: () => ready });
    reporter.reportUnexpected(new TypeError('early'));
    expect(sdk.calls).toHaveLength(0);
    ready = sdk;
    reporter.flushPending();
    expect(sdk.calls).toHaveLength(1);
    expect((sdk.calls[0]!.error as Error).message).toBe('early');
  });

  it('accepts a lazy capture function', () => {
    const capture = vi.fn();
    const reporter = createUnexpectedErrorReporter({ capture });
    const error = new RangeError('r');
    reporter.reportUnexpected(error);
    expect(capture).toHaveBeenCalledWith(error, expect.objectContaining({ captureContext: expect.anything() }));
  });
});

describe('installApiJsonParseCapture', () => {
  const origin = 'https://app.example.com';
  const originalFetch = globalThis.fetch;
  let uninstall: (() => void) | undefined;

  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    globalThis.fetch = originalFetch;
  });

  function stubFetch(url: string, body: string, status = 200) {
    globalThis.fetch = (async () => {
      const response = new Response(status === 204 ? null : body, { status });
      Object.defineProperty(response, 'url', { value: url });
      return response;
    }) as typeof fetch;
  }

  it('reports a 2xx non-JSON answer with method and route template, and rejects unchanged', async () => {
    const sdk = fakeSdk();
    stubFetch(`${origin}/api/weeks/123e4567-e89b-12d3-a456-426614174000/close?x=1`, '<html>secret body RFC XAXX010101000</html>');
    uninstall = installApiJsonParseCapture({ sentry: sdk, origin });
    const response = await fetch('/api/x', { method: 'post' });
    const rejection = await response.json().then(
      () => undefined,
      (e: unknown) => e
    );
    expect(rejection).toBeInstanceOf(SyntaxError);
    expect(sdk.calls).toHaveLength(1);
    expect((sdk.calls[0]!.error as Error).message).toBe('API answer is not JSON: POST /api/weeks/:id/close 200');
    expect(JSON.stringify(sdk.calls)).not.toMatch(/secret|XAXX|x=1/);
    // The screen's own catch block does not report the same SyntaxError again.
    const reporter = createUnexpectedErrorReporter({ sentry: sdk });
    expect(reporter.reportUnexpected(rejection)).toBe(false);
  });

  it('omits the method when it is unknown', async () => {
    const sdk = fakeSdk();
    const response = new Response('nope', { status: 200 });
    Object.defineProperty(response, 'url', { value: `${origin}/api/a` });
    uninstall = installApiJsonParseCapture({ sentry: sdk, origin, trackFetchMethod: false });
    await response.json().catch(() => undefined);
    expect((sdk.calls[0]!.error as Error).message).toBe('API answer is not JSON: /api/a 200');
  });

  it('ignores an empty 204, other origins, non-api paths, non-2xx, valid JSON and aborts', async () => {
    const sdk = fakeSdk();
    uninstall = installApiJsonParseCapture({ sentry: sdk, origin });
    stubFetch(`${origin}/api/a`, '', 204);
    await (await fetch('/api/a')).json().catch(() => undefined);
    stubFetch('https://other.example.com/api/a', 'nope');
    await (await fetch('/api/a')).json().catch(() => undefined);
    stubFetch(`${origin}/assets/a`, 'nope');
    await (await fetch('/a')).json().catch(() => undefined);
    stubFetch(`${origin}/api/a`, 'nope', 502);
    await (await fetch('/api/a')).json().catch(() => undefined);
    stubFetch(`${origin}/api/a`, '{"ok":true}');
    expect(await (await fetch('/api/a')).json()).toEqual({ ok: true });
    const aborted = new Response(
      new ReadableStream({
        start(controller) {
          controller.error(new DOMException('aborted', 'AbortError'));
        },
      }),
      { status: 200 }
    );
    Object.defineProperty(aborted, 'url', { value: `${origin}/api/a` });
    await expect(aborted.json()).rejects.toMatchObject({ name: 'AbortError' });
    expect(sdk.calls).toHaveLength(0);
  });

  it.each([
    { name: 'a 4xx page', path: '/api/a', status: 413, redirected: false, reported: false },
    { name: 'a redirect to the login page', path: '/login', status: 200, redirected: true, reported: false },
    { name: 'a missing route of our API', path: '/api/a', status: 404, redirected: false, reported: true },
    { name: 'a 404 page outside our API', path: '/x', status: 404, redirected: false, reported: false },
    { name: 'a 5xx page', path: '/api/a', status: 502, redirected: false, reported: true },
    { name: 'a page that no redirect explains', path: '/login', status: 200, redirected: false, reported: true },
  ])('the catch block reports the SyntaxError of $name: $reported', async ({ path, status, redirected, reported }) => {
    const sdk = fakeSdk();
    uninstall = installApiJsonParseCapture({ sentry: sdk, origin });
    const response = new Response('<html></html>', { status });
    Object.defineProperty(response, 'url', { value: `${origin}${path}` });
    Object.defineProperty(response, 'redirected', { value: redirected });
    const rejection = await response.json().catch((e: unknown) => e);
    expect(rejection).toBeInstanceOf(SyntaxError);
    expect(createUnexpectedErrorReporter({ sentry: sdk }).reportUnexpected(rejection)).toBe(reported);
    expect(sdk.calls).toHaveLength(reported ? 1 : 0);
  });

  it('still reports a redirect that ends in our own API with a 2xx non-JSON answer', async () => {
    const sdk = fakeSdk();
    uninstall = installApiJsonParseCapture({ sentry: sdk, origin });
    const response = new Response('<html></html>', { status: 200 });
    Object.defineProperty(response, 'url', { value: `${origin}/api/b` });
    Object.defineProperty(response, 'redirected', { value: true });
    await response.json().catch(() => undefined);
    expect((sdk.calls[0]!.error as Error).message).toBe('API answer is not JSON: /api/b 200');
  });

  it('is idempotent and uninstall restores Response.prototype.json and fetch', () => {
    const sdk = fakeSdk();
    const json = Response.prototype.json;
    const fetchBefore = globalThis.fetch;
    const first = installApiJsonParseCapture({ sentry: sdk, origin });
    const patched = Response.prototype.json;
    const second = installApiJsonParseCapture({ sentry: sdk, origin });
    expect(Response.prototype.json).toBe(patched);
    expect(second).toBe(first);
    first();
    expect(Response.prototype.json).toBe(json);
    expect(globalThis.fetch).toBe(fetchBefore);
  });
});
