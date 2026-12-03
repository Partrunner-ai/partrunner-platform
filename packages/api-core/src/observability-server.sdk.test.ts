/**
 * The same module against the REAL `@sentry/node` with its DEFAULT integrations and a fake transport.
 * A synchronous stand-in hid a lost-event bug: the SDK runs its own async processors, so marks set
 * from an event processor arrive some ticks after `captureException`.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as Sentry from '@sentry/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { installServerErrorCapture, type ServerErrorCaptureHandle } from './observability-server';

interface Sent {
  type: string;
  value: string;
  level: string;
  mechanism: string | undefined;
  route: string | undefined;
}

const sent: Sent[] = [];
const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

beforeAll(() => {
  Sentry.init({
    dsn: 'https://key@o1.ingest.sentry.io/1',
    tracesSampleRate: 0,
    transport: () =>
      Sentry.createTransport({ recordDroppedEvent() {} }, async request => {
        const text = typeof request.body === 'string' ? request.body : Buffer.from(request.body).toString();
        const lines = text.split('\n');
        for (let i = 1; i + 1 < lines.length; i += 2) {
          const header = JSON.parse(lines[i] as string) as { type?: string };
          if (header.type !== 'event') continue;
          const event = JSON.parse(lines[i + 1] as string) as {
            level: string;
            exception: { values: Array<{ type: string; value: string; mechanism?: { type: string } }> };
            tags?: Record<string, string>;
          };
          const last = event.exception.values.at(-1)!;
          sent.push({
            type: last.type,
            value: last.value,
            level: event.level,
            mechanism: last.mechanism?.type,
            route: event.tags?.route,
          });
        }
        return { statusCode: 200 };
      }),
  });
});
afterAll(async () => {
  await Sentry.close(1000);
});

let handle: ServerErrorCaptureHandle | undefined;
let server: http.Server | undefined;
const realConsoleError = console.error;

afterEach(async () => {
  handle?.uninstall();
  handle = undefined;
  console.error = realConsoleError;
  await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  sent.length = 0;
});

async function run(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void | Promise<void>,
  path = '/api/route',
  options: { install?: boolean; destroyAfter?: number; wait?: number } = {}
): Promise<void> {
  server = http.createServer((req, res) => {
    void Promise.resolve(handler(req, res)).catch(() => res.end());
  });
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>(resolve => {
    const req = http.get({ port, path, agent: false }, res => {
      res.resume();
      res.on('end', () => resolve());
    });
    req.on('error', () => resolve());
    if (options.destroyAfter) setTimeout(() => req.destroy(), options.destroyAfter);
  });
  await tick(options.wait ?? 120);
  await Sentry.flush(1000);
}

const install = (extra: Parameters<typeof installServerErrorCapture>[0] extends infer O ? Partial<O> : never = {}) => {
  console.error = () => {};
  handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40, ...extra });
};

describe('real @sentry/node, default integrations', () => {
  it('1. captureException then a 500 sends the error once, with no synthetic event', async () => {
    install();
    await run((_req, res) => {
      Sentry.captureException(new Error('app captured'));
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.type}: ${e.value}`)).toEqual(['Error: app captured']);
  });

  it('1. console.error(e); captureException(e); 500 sends it once', async () => {
    install();
    await run((_req, res) => {
      const e = new Error('logged and captured');
      console.error('failed', e);
      Sentry.captureException(e);
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => e.value)).toEqual(['logged and captured']);
  });

  it('1. an error logged, then a 500, then captured after the response is never lost and never doubled', async () => {
    install();
    await run(async (_req, res) => {
      const e = new Error('first hit throw');
      console.error(e); // Next prints the error
      res.statusCode = 500;
      res.end('x');
      await tick(2);
      Sentry.captureException(e); // onRequestError, after the response
    });
    expect(sent.filter(e => e.value === 'first hit throw')).toHaveLength(1);
    expect(sent.some(e => e.type === 'HandledServerError')).toBe(false);
  });

  it('1. a plain 500 with no error anywhere sends one synthetic event', async () => {
    install();
    await run((_req, res) => {
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'HandledServerError', level: 'error', route: '/api/route' });
  });

  it('2. a request that began before the install: one event, as an error, no synthetic one', async () => {
    console.error = () => {};
    await run(async (_req, res) => {
      handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40 }); // the request already started
      await tick(5);
      const e = new Error('cold throw');
      console.error(e);
      Sentry.captureException(e);
      await tick(60);
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['cold throw [error]']);
  });

  it('3. a client that leaves: the remembered error is sent as a warning', async () => {
    install();
    await run(
      async (_req, res) => {
        console.error(new Error('failed before the client left'));
        await tick(300);
        res.end('late');
      },
      '/api/slow',
      { destroyAfter: 40, wait: 500 }
    );
    expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['failed before the client left [warning]']);
  });

  it('3. a reset that comes from the client leaving is not reported, one from an upstream is', async () => {
    install();
    await run(
      async (_req, res) => {
        console.error(Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }));
        await tick(300);
        res.end('late');
      },
      '/api/gone',
      { destroyAfter: 40, wait: 500 }
    );
    expect(sent).toHaveLength(0);

    await run((_req, res) => {
      console.error('db', Object.assign(new Error('read ECONNRESET upstream db'), { code: 'ECONNRESET' }));
      res.end('ok');
    }, '/api/upstream');
    expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['read ECONNRESET upstream db [warning]']);
  });

  it('4. an earlier captured minor error does not hide the real cause of a 5xx', async () => {
    install();
    await run(async (_req, res) => {
      Sentry.captureException(new Error('minor handled'));
      await tick(20);
      console.error(new Error('REAL cause'));
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.value} [${e.level}]`).sort()).toEqual(['REAL cause [warning]', 'minor handled [error]']);
  });

  it('6. a real Error is the error of a 5xx, the text log is a warning', async () => {
    install();
    await run((_req, res) => {
      console.error(new Error('real with stack'));
      console.error('request failed');
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.type}: ${e.value} [${e.level}]`).sort()).toEqual([
      'Error: real with stack [error]',
      'LoggedError: request failed [warning]',
    ]);
  });

  it('8. a text-only log of an answer below 400 is not sent unless reportTextLogs is on', async () => {
    install();
    await run((_req, res) => {
      console.error('No se pudo crear chofer Juan Perez Lopez');
      res.end('ok');
    });
    expect(sent).toHaveLength(0);
    handle?.uninstall();
    install({ reportTextLogs: true });
    await run((_req, res) => {
      console.error('No se pudo crear chofer Juan Perez Lopez');
      res.end('ok');
    }, '/api/other');
    expect(sent).toHaveLength(1);
  });

  it('10. after uninstall the observer and the hook are inert', async () => {
    install();
    handle?.uninstall();
    handle = undefined;
    await run((_req, res) => {
      console.error(new Error('after uninstall'));
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent).toHaveLength(0);
  });
});
