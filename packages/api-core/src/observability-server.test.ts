import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { ServerRuntimeClient, captureException as coreCaptureException, createTransport, getCurrentScope, getIsolationScope } from '@sentry/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureHintLike } from './errorCaptureShared';
import {
  installServerErrorCapture,
  isClientLeftError,
  isIgnorableServerError,
  rememberError,
  type ServerEventLike,
  type ServerEventProcessor,
  type ServerErrorCaptureHandle,
} from './observability-server';

interface Captured {
  error: unknown;
  hint: CaptureHintLike | undefined;
}

/**
 * A Sentry stand-in: it records captures, drops an Error it already took (as the SDK does), runs the
 * `preprocessEvent` hooks synchronously and the event processors after. `sync: false` hides `on`.
 */
function fakeSentry(options: { sync?: boolean } = {}) {
  const captured: Captured[] = [];
  const processors: ServerEventProcessor[] = [];
  const hooks: Array<(event: ServerEventLike, hint: object) => void> = [];
  const taken = new WeakSet<object>();
  const flush = vi.fn(async (_timeout?: number) => true);
  const client: Record<string, unknown> = {
    addEventProcessor: (p: ServerEventProcessor) => {
      processors.push(p);
    },
  };
  if (options.sync !== false) {
    client.on = (_hook: string, cb: (event: ServerEventLike, hint: object) => void) => {
      hooks.push(cb);
      return () => hooks.splice(hooks.indexOf(cb), 1);
    };
  }
  return {
    captured,
    captureException(error: unknown, hint?: CaptureHintLike) {
      if (error && typeof error === 'object') {
        if (taken.has(error)) return undefined;
        taken.add(error);
      }
      const event: ServerEventLike = {
        level: hint?.captureContext?.level ?? 'error',
        exception: { values: [{ mechanism: hint?.mechanism ? { type: hint.mechanism.type } : undefined }] },
      };
      const eventHint = { originalException: error, captureContext: hint?.captureContext };
      for (const h of hooks) h(event, eventHint);
      for (const p of processors) {
        if (p(event, eventHint) === null) return undefined;
      }
      captured.push({ error, hint });
      return 'id';
    },
    flush,
    getClient: () => client,
  };
}

type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => void | Promise<void>;

let server: http.Server;
let base: string;
const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

async function listen(handler: Handler): Promise<void> {
  server = http.createServer((req, res) => {
    void Promise.resolve(handler(req, res)).catch(() => {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function get(path: string, method = 'GET', useAgent: http.Agent | undefined = agent): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(base + path, { method, agent: useAgent }, res => {
      res.resume();
      res.on('end', () => resolve(res.statusCode ?? 0));
    });
    req.on('error', reject);
    req.end();
  });
}

const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

let handle: ServerErrorCaptureHandle | undefined;
const realConsoleError = console.error;

beforeEach(() => {
  console.error = vi.fn();
});
afterEach(async () => {
  handle?.uninstall();
  handle = undefined;
  console.error = realConsoleError;
  await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
  agent.destroy();
});

describe('installServerErrorCapture', () => {
  it('keeps one record per request over keep-alive and concurrent requests', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    // Letters only: a digit would make the route segment an id and merge the keys.
    const names = Array.from({ length: 24 }, (_, i) => `${String.fromCharCode(97 + (i % 24))}route`);
    await listen(async (req, res) => {
      const name = new URL(req.url ?? '/', 'http://x').searchParams.get('n') ?? '?';
      await tick(Math.floor(Math.random() * 15));
      console.error('failure', new Error(`boom-${name}`));
      await tick(Math.floor(Math.random() * 15));
      res.statusCode = 500;
      res.end('x');
    });
    const keepAliveAgent = new http.Agent({ keepAlive: true, maxSockets: 2 });
    await Promise.all(names.map(n => get(`/api/${n}?n=${n}`, 'GET', keepAliveAgent)));
    keepAliveAgent.destroy();
    expect(sentry.captured).toHaveLength(24);
    for (const { error, hint } of sentry.captured) {
      // The route of the event belongs to the same request as the remembered error.
      expect(`boom-${hint?.captureContext?.tags?.route?.replace('/api/', '')}`).toBe(
        (error as Error).message
      );
    }
  });

  it('reports the last remembered Error for a 5xx, with fingerprint, tags and level', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      console.error('first', new Error('first'));
      console.error({ err: new Error('nested') });
      res.statusCode = 502;
      res.end('x');
    });
    await get('/api/weeks/123e4567-e89b-12d3-a456-426614174000/close?token=abc&rfc=XAXX010101000');
    // The last error is the error; the other distinct one is a warning (rule: 3 reports at most).
    expect(sentry.captured).toHaveLength(2);
    expect(sentry.captured[1]!.hint?.captureContext?.level).toBe('warning');
    expect((sentry.captured[1]!.error as Error).message).toBe('first');
    const { error, hint } = sentry.captured[0]!;
    expect((error as Error).message).toBe('nested');
    expect(hint?.captureContext).toMatchObject({
      level: 'error',
      fingerprint: ['handled-5xx', 'GET', '/api/weeks/:id/close', '502', 'Error|nested'],
      tags: { status: '502', route: '/api/weeks/:id/close' },
    });
    expect(hint?.mechanism?.handled).toBe(true);
    expect(JSON.stringify(sentry.captured)).not.toMatch(/token=|XAXX|123e4567/);
  });

  it('sends a synthetic HandledServerError when nothing was remembered', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/export?folio=ABC&body=secret', 'POST');
    const { error } = sentry.captured[0]!;
    expect((error as Error).name).toBe('HandledServerError');
    expect((error as Error).message).toBe('HTTP 500 POST /api/export');
  });

  it('sends nothing for 4xx and ignores /_next and /_vercel', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((req, res) => {
      console.error(new Error('logged'));
      res.statusCode = req.url?.startsWith('/api/nope') ? 404 : 500;
      res.end('x');
    });
    await get('/api/nope');
    await get('/_next/data/x.json');
    await get('/_vercel/insights');
    expect(sentry.captured).toHaveLength(0);
    expect(sentry.flush).not.toHaveBeenCalled();
  });

  it('reports up to 3 distinct remembered Errors as warnings below 400', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      for (const name of ['a', 'b', 'a', 'c', 'd']) console.error(new Error(`item ${name}`));
      res.end('ok');
    });
    expect(await get('/api/cron/run')).toBe(200);
    expect(sentry.captured).toHaveLength(3);
    expect(sentry.captured.every(c => c.hint?.captureContext?.level === 'warning')).toBe(true);
  });

  it('does not report twice when an error event was captured in the request', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      const thrown = new Error('thrown');
      console.error(thrown);
      sentry.captureException(thrown); // what onRequestError does
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(sentry.captured).toHaveLength(1);
    expect(sentry.captured[0]!.hint).toBeUndefined();
    // The thrown error was already sent: the flush still keeps the function alive.
    expect(sentry.flush).toHaveBeenCalledWith(2000);
  });

  it('a warning event does not count as reported', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      sentry.captureException(new Error('soft'), { captureContext: { level: 'warning' } });
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(sentry.captured).toHaveLength(2);
    expect(sentry.captured[1]!.hint?.captureContext?.level).toBe('error');
  });

  it('limits the same key to once per window, with a bounded map', async () => {
    let clock = 1_000_000;
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, now: () => clock });
    await listen((_req, res) => {
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/same');
    await get('/api/same');
    expect(sentry.captured).toHaveLength(1);
    clock += 61_000;
    await get('/api/same');
    expect(sentry.captured).toHaveLength(2);
    for (let i = 0; i < 520; i += 1) await get(`/api/many-${'a'.repeat(i % 7)}-${i % 3 === 0 ? 'x' : 'y'}${i}`);
    expect(sentry.captured.length).toBeGreaterThan(2);
  });

  it('flushes through waitUntil taken at finish time', async () => {
    const sentry = fakeSentry();
    const waitUntil = vi.fn();
    let present = false;
    handle = installServerErrorCapture({ sentry, getWaitUntil: () => (present ? waitUntil : undefined) });
    await listen((_req, res) => {
      // Absent at start; present when the response ends.
      present = true;
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(sentry.flush).toHaveBeenCalledWith(2000);
    expect(waitUntil.mock.calls[0]![0]).toBeInstanceOf(Promise);
  });

  it('flushes without waitUntil and never leaves an unhandled rejection', async () => {
    const sentry = fakeSentry();
    sentry.flush.mockRejectedValueOnce(new Error('flush failed'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    await tick(20);
    process.off('unhandledRejection', unhandled);
    expect(sentry.flush).toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('is idempotent: a second install changes nothing', async () => {
    const sentry = fakeSentry();
    const spy = vi.spyOn(console, 'error');
    handle = installServerErrorCapture({ sentry });
    const hooked = console.error;
    const again = installServerErrorCapture({ sentry: fakeSentry() });
    expect(again).toBe(handle);
    expect(console.error).toBe(hooked);
    await listen((_req, res) => {
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(sentry.captured).toHaveLength(1);
    spy.mockRestore();
  });

  it('handles a request whose start was missed (cold first request)', async () => {
    const sentry = fakeSentry();
    let release!: () => void;
    const gate = new Promise<void>(resolve => (release = resolve));
    await listen(async (_req, res) => {
      await gate; // installed after `start` was published
      res.statusCode = 500;
      res.end('x');
    });
    const pending = get('/api/cold');
    await tick(20);
    handle = installServerErrorCapture({ sentry });
    release();
    await pending;
    expect(sentry.captured).toHaveLength(1);
    expect((sentry.captured[0]!.error as Error).name).toBe('HandledServerError');
  });

  it('reports a 5xx whose start was missed and whose target is not a valid URL', async () => {
    const sentry = fakeSentry();
    await listen((_req, res) => {
      handle = installServerErrorCapture({ sentry });
      res.statusCode = 500;
      res.end('x');
    });
    const { port } = server.address() as AddressInfo;
    await new Promise<void>(resolve => {
      http.get({ port, host: '127.0.0.1', path: '//', agent: false }, res => {
        res.resume();
        res.on('end', () => resolve());
      });
    });
    expect(sentry.captured).toHaveLength(1);
  });

  it('never changes a response, even when Sentry throws', async () => {
    const sentry = fakeSentry();
    sentry.captureException = () => {
      throw new Error('sdk down');
    };
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      res.statusCode = 503;
      res.setHeader('x-keep', '1');
      res.end('body');
    });
    expect(await get('/api/a')).toBe(503);
  });
});

describe('console.error hook and rememberError', () => {
  it('leaves the output unchanged and never throws', () => {
    const sentry = fakeSentry();
    const original = vi.fn();
    console.error = original;
    handle = installServerErrorCapture({ sentry });
    const err = new Error('x');
    expect(() => console.error('msg', err, { a: 1 }, null, undefined)).not.toThrow();
    expect(original).toHaveBeenCalledWith('msg', err, { a: 1 }, null, undefined);
    handle.uninstall();
    handle = undefined;
    expect(console.error).toBe(original);
  });

  it('sends only the Error, never the log text or other arguments', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      console.error('contact flota@example.com RFC XAXX010101000', { rfc: 'XAXX010101000' }, new Error('plain'));
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    const text = JSON.stringify(sentry.captured.map(c => ({ m: (c.error as Error).message, h: c.hint })));
    expect(text).not.toMatch(/flota@example|XAXX/);
  });

  it('remembers an Error from a logger that skips console', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, hookConsole: false });
    await listen((_req, res) => {
      rememberError(new Error('from pino'));
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect((sentry.captured[0]!.error as Error).message).toBe('from pino');
  });

  it('reports an Error outside any request directly, as a warning', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, lateErrorDelayMs: 10 });
    console.error('scheduler failed', new Error('cron broke'));
    console.error('scheduler failed', new Error('cron broke')); // limited
    await tick(40);
    expect(sentry.captured).toHaveLength(1);
    expect(sentry.captured[0]!.hint?.captureContext?.level).toBe('warning');
    expect(sentry.flush).toHaveBeenCalled();
    rememberError('not an error');
    expect(sentry.captured).toHaveLength(1);
  });

  it('does nothing before install and never throws', () => {
    expect(() => rememberError(new Error('x'))).not.toThrow();
  });

  it('ignores Next control flow, aborts and client disconnects', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    const withDigest = (digest: string) => Object.assign(new Error('x'), { digest });
    const abort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
    const reset = Object.assign(new Error('Premature close'), { code: 'ERR_STREAM_PREMATURE_CLOSE' });
    for (const e of [
      withDigest('NEXT_REDIRECT;replace;/x;307;'),
      withDigest('NEXT_NOT_FOUND'),
      withDigest('NEXT_HTTP_ERROR_FALLBACK;404'),
      withDigest('DYNAMIC_SERVER_USAGE'),
      reset,
    ]) {
      expect(isIgnorableServerError(e)).toBe(true);
      rememberError(e);
    }
    expect(isIgnorableServerError(new Error('real'))).toBe(false);
    // An abort is expected only when the client left.
    expect(isIgnorableServerError(abort)).toBe(false);
    expect(isClientLeftError(abort)).toBe(true);
    expect(isClientLeftError(Object.assign(new Error('x'), { name: 'ResponseAborted' }))).toBe(true);
    expect(isClientLeftError(Object.assign(new Error('x'), { code: 'EPIPE' }))).toBe(true);
    expect(isClientLeftError(new Error('real'))).toBe(false);
    expect(sentry.captured).toHaveLength(0);
  });
});

describe('rules from the review', () => {
  it('remembers error-shaped objects (message and code only) and redacted text when no error is present', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((req, res) => {
      if (req.url === '/api/shaped') {
        console.error('db failed', { message: 'permission denied for table x', code: '42501', secret: 'XAXX010101000', hint: 'h' });
      } else {
        console.error('Could not load folio for flota@example.com ' + 'z'.repeat(1000), { rfc: 'XAXX010101000', other: 1 });
      }
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/shaped');
    await get('/api/text');
    const [shaped, text] = sentry.captured.map(c => c.error as Error);
    expect(shaped!.name).toBe('LoggedError');
    expect(shaped!.message).toBe('permission denied for table x (code 42501)');
    expect(text!.name).toBe('LoggedError');
    expect(text!.message.length).toBeLessThanOrEqual(300);
    expect(JSON.stringify(sentry.captured.map(c => (c.error as Error).message))).not.toMatch(/flota@example|XAXX|secret/);
  });

  it('does not report log text alone outside a request or after the response', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, lateErrorDelayMs: 1 });
    console.error('only text, no error');
    await listen(async (_req, res) => {
      res.end('ok');
      await tick(10);
      console.error('late text');
    });
    await get('/api/a');
    await tick(30);
    expect(sentry.captured).toHaveLength(0);
  });

  it('puts the cause in the key: two failures of one route are two issues, one failure stays one', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    let n = 0;
    const messages = ['column a missing', 'timeout after 30s', 'timeout after 45s'];
    await listen((_req, res) => {
      console.error(new Error(messages[n++]!));
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/same');
    await get('/api/same');
    await get('/api/same'); // same cause as the previous one (digits differ): limited
    expect(sentry.captured).toHaveLength(2);
    const [a, b] = sentry.captured.map(c => c.hint?.captureContext?.fingerprint);
    expect(a).not.toEqual(b);
    expect(b!.at(-1)).toBe('Error|timeout after #s');
  });

  it('masks an e-mail, RFC or CURP before digits are replaced in the cause', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      console.error(new Error('no row for XAXX010101000 and flota@example.com'));
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(JSON.stringify(sentry.captured[0]!.hint)).not.toMatch(/XAXX|flota@/);
  });

  it('sends the last error as error and the other distinct ones as warnings, three at most', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      for (const m of ['one', 'two', 'three', 'four']) console.error(new Error(m));
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect(sentry.captured.map(c => [(c.error as Error).message, c.hint?.captureContext?.level])).toEqual([
      ['four', 'error'],
      ['three', 'warning'],
      ['two', 'warning'],
    ]);
  });

  it('reports an error logged after the response, directly, through waitUntil', async () => {
    const sentry = fakeSentry();
    const waitUntil = vi.fn();
    handle = installServerErrorCapture({ sentry, lateErrorDelayMs: 5, getWaitUntil: () => waitUntil });
    await listen(async (_req, res) => {
      res.end('ok');
      await tick(10);
      console.error(new Error('after the response'));
    });
    await get('/api/a');
    await tick(40);
    expect(sentry.captured).toHaveLength(1);
    expect(sentry.captured[0]!.hint?.captureContext?.level).toBe('warning');
    expect(waitUntil).toHaveBeenCalled();
  });

  it('skips a late log of an Error that was reported meanwhile, and keeps one event for an Error this module sent', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, lateErrorDelayMs: 20 });
    await listen(async (_req, res) => {
      const thrown = new Error('thrown late');
      res.end('ok');
      await tick(5);
      console.error(thrown); // Next's own line
      await tick(5);
      sentry.captureException(thrown); // onRequestError
    });
    await get('/api/a');
    await tick(60);
    expect(sentry.captured).toHaveLength(1);
    expect(sentry.captured[0]!.hint).toBeUndefined();

    // A 5xx that this module sent first: the event that Next sends afterwards is dropped.
    const err = new Error('first ours');
    await new Promise<void>(resolve => server.close(() => resolve()));
    await listen(async (_req, res) => {
      console.error(err);
      res.statusCode = 500;
      res.end('x');
      await tick(5);
      sentry.captureException(err);
    });
    await get('/api/b');
    await tick(20);
    expect(sentry.captured.filter(c => c.error === err)).toHaveLength(1);
  });

  it('uses 60 s for errors and 60 minutes for warnings', async () => {
    let clock = 5_000_000;
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, now: () => clock });
    await listen((req, res) => {
      console.error(new Error(req.url?.startsWith('/api/warn') ? 'warn' : 'boom'));
      res.statusCode = req.url?.startsWith('/api/warn') ? 200 : 500;
      res.end('x');
    });
    await get('/api/warn');
    await get('/api/err');
    clock += 120_000;
    await get('/api/warn');
    await get('/api/err');
    expect(sentry.captured.map(c => c.hint?.captureContext?.level)).toEqual(['warning', 'error', 'error']);
    clock += 3_600_000;
    await get('/api/warn');
    expect(sentry.captured).toHaveLength(4);
  });

  it('skips a response listed in `ignore` (an expected 503)', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({
      sentry,
      ignore: [
        { method: 'POST', route: '/api/feature/:id/run', status: 503 },
        { route: /^\/api\/off\// },
      ],
    });
    await listen((req, res) => {
      res.statusCode = req.url?.includes('other') ? 500 : 503;
      res.end('x');
    });
    await get('/api/feature/1/run', 'POST');
    await get('/api/off/thing');
    expect(sentry.captured).toHaveLength(0);
    await get('/api/feature/1/run'); // GET: not listed
    expect(sentry.captured).toHaveLength(1);
  });
});

describe('process warnings', () => {
  it('adds no listener to a response and one to a socket, whatever the number of requests', async () => {
    const counts: Array<{ response: number; socket: number }> = [];
    const warnings: Error[] = [];
    const onWarning = (warning: Error) => warnings.push(warning);
    process.on('warning', onWarning);
    const handler: Handler = (req, res) => {
      counts.push({ response: res.listenerCount('close'), socket: req.socket.listenerCount('close') });
      // The app and its framework may use the whole default limit of 10.
      for (let i = 0; i < 10; i += 1) res.on('close', () => undefined);
      res.end('x');
    };
    try {
      await listen(handler);
      await get('/api/a');
      const plain = counts[0]!;
      agent.destroy();
      handle = installServerErrorCapture({ sentry: fakeSentry() });
      for (let i = 0; i < 15; i += 1) await get('/api/a');
      await tick();
      expect(counts).toHaveLength(16);
      for (const count of counts.slice(1)) {
        expect(count).toEqual({ response: plain.response, socket: plain.socket + 1 });
      }
      expect(warnings.filter(w => w.name === 'MaxListenersExceededWarning')).toEqual([]);
    } finally {
      process.off('warning', onWarning);
    }
  });

  it('still settles a request whose client left on a reused socket', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    let leave: () => void = () => undefined;
    await listen(async (req, res) => {
      if (req.url === '/api/slow') {
        console.error(new Error('failed before the client left'));
        leave();
        await tick(50);
      }
      res.end('x');
    });
    await get('/api/ok');
    const request = http.get(`${base}/api/slow`, { agent });
    request.on('error', () => undefined);
    leave = () => request.destroy();
    await tick(100);
    expect(request.reusedSocket).toBe(true);
    expect(sentry.captured.map(c => (c.error as Error).message)).toEqual(['failed before the client left']);
  });

  const warningText =
    '(node:4) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 close listeners added to [ServerResponse]. (Use `node --trace-warnings ...` to show where the warning was created)';
  const warning = Object.assign(new Error('Possible EventEmitter memory leak detected.'), {
    name: 'MaxListenersExceededWarning',
  });
  it.each([
    ['the text that Node prints', [warningText]],
    ['a text with a code', ['(node:4) [DEP0169] DeprecationWarning: `url.parse()` is deprecated']],
    ['the stack', ['MaxListenersExceededWarning: Possible EventEmitter memory leak detected.\n    at x']],
    ['the warning object', ['process warning', warning]],
  ])('never uses a process warning as the cause of a 5xx: %s', async (_name, args) => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry, reportTextLogs: true });
    await listen((req, res) => {
      if (req.url === '/api/cause') console.error('failed', { message: 'db is down', code: '08006' });
      console.error(...args);
      res.statusCode = req.url === '/api/fine' ? 200 : 500;
      res.end('x');
    });
    await get('/api/silent');
    await get('/api/cause');
    await get('/api/fine');
    expect(sentry.captured.map(c => (c.error as Error).message)).toEqual([
      'HTTP 500 GET /api/silent',
      'db is down (code 08006)',
    ]);
  });

  it.each([
    ['an error-shaped object', ['failed', { message: 'db is down\n(node:41) ExperimentalWarning: x', code: '08006' }]],
    ['a text', ['db is down\n(node:41) ExperimentalWarning: x']],
    ['a text on one line', ['db is down (node:41) ExperimentalWarning: x']],
  ])('keeps a cause that quotes a process warning: %s', async (_name, args) => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((_req, res) => {
      console.error(...args);
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    expect((sentry.captured[0]?.error as Error).message).toContain('db is down');
  });

  it('keeps an unhandled rejection and a text that only talks about a warning', async () => {
    const sentry = fakeSentry();
    handle = installServerErrorCapture({ sentry });
    await listen((req, res) => {
      console.error(
        req.url === '/api/a' ? '(node:4) UnhandledPromiseRejectionWarning: Error: boom' : 'Warning: the payment failed'
      );
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/a');
    await get('/api/b');
    expect(sentry.captured.map(c => (c.error as Error).name)).toEqual(['LoggedError', 'LoggedError']);
  });
});

describe('with the real SDK client', () => {
  function realClient() {
    const events: Array<Record<string, unknown>> = [];
    const beforeSend = vi.fn((event: Record<string, unknown>) => event);
    const client = new ServerRuntimeClient({
      dsn: 'https://k@o1.ingest.sentry.io/1',
      integrations: [],
      stackParser: () => [],
      beforeSend: beforeSend as never,
      transport: () =>
        createTransport({ recordDroppedEvent: () => undefined }, async request => {
          const body = typeof request.body === 'string' ? request.body : Buffer.from(request.body).toString();
          for (const line of body.split('\n').slice(1)) {
            try {
              const parsed = JSON.parse(line) as Record<string, unknown>;
              if (parsed.exception) events.push(parsed);
            } catch {
              /* item header */
            }
          }
          return { statusCode: 200 };
        }),
    });
    getCurrentScope().setClient(client);
    client.init();
    const sdk = {
      captureException: (e: unknown, h?: CaptureHintLike) => coreCaptureException(e, h as never),
      flush: (t?: number) => client.flush(t),
      getClient: () => client,
    };
    return { client, sdk, events, beforeSend };
  }

  afterEach(() => {
    getCurrentScope().setClient(undefined);
    getCurrentScope().clear();
    getIsolationScope().clear();
  });

  it('keeps level, tags and fingerprint apart: warning, handled 5xx, then a thrown error', async () => {
    const { sdk, client, events, beforeSend } = realClient();
    handle = installServerErrorCapture({ sentry: sdk });
    await listen((req, res) => {
      if (req.url === '/api/ok') {
        console.error(new Error('soft problem'));
        res.end('ok');
        return;
      }
      if (req.url === '/api/handled') {
        console.error(new Error('handled problem'));
        res.statusCode = 500;
        res.end('x');
        return;
      }
      // What onRequestError does for a thrown error, then Next writes the 500.
      const thrown = new Error('thrown problem');
      console.error(thrown);
      sdk.captureException(thrown);
      res.statusCode = 500;
      res.end('x');
    });
    await get('/api/ok');
    await get('/api/handled');
    await get('/api/thrown');
    await client.flush(1000);
    const byMessage = (m: string) =>
      events.find(e => (e.exception as { values: Array<{ value: string }> }).values[0]!.value === m)!;
    expect(events).toHaveLength(3); // the thrown error is not sent twice
    expect(byMessage('soft problem')).toMatchObject({ level: 'warning' });
    expect(byMessage('handled problem')).toMatchObject({ level: 'error' });
    expect(byMessage('handled problem').fingerprint).toEqual(['handled-5xx', 'GET', '/api/handled', '500', 'Error|handled problem']);
    const thrown = byMessage('thrown problem');
    expect(thrown.level).toBe('error');
    expect(thrown.fingerprint).toBeUndefined();
    expect(JSON.stringify(thrown.tags ?? {})).not.toMatch(/route|handled/);
    expect(beforeSend).toHaveBeenCalledTimes(3); // events still pass the app's beforeSend
  });
});
