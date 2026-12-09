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
  let handlerStarted!: () => void;
  const started = new Promise<void>(resolve => (handlerStarted = resolve));
  server = http.createServer((req, res) => {
    handlerStarted();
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
    // The client leaves while the handler runs. Counted from the start of the handler, not from the
    // send: a slow event loop can delay the request past a fixed delay, and then no handler runs.
    if (options.destroyAfter) void started.then(() => setTimeout(() => req.destroy(), options.destroyAfter));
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

  it('2. a request that began before the install: an error captured in it stops the synthetic 500', async () => {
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

  it('6/N4. a real Error is the error of a 5xx, a text log is not sent as a warning', async () => {
    install();
    await run((_req, res) => {
      console.error(new Error('real with stack'));
      console.error('request failed');
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.type}: ${e.value} [${e.level}]`)).toEqual(['Error: real with stack [error]']);
  });

  it('N4. with reportTextLogs on, the text log is still a warning next to the real Error', async () => {
    install({ reportTextLogs: true });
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

  it('N4. text is the cause of a 5xx only when there is no Error', async () => {
    install();
    await run((_req, res) => {
      console.error('first text');
      console.error('second text');
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.type}: ${e.value} [${e.level}]`)).toEqual(['LoggedError: second text [error]']);
  });

  it('N1. a warning set through withScope does not count as the error of a 500', async () => {
    install();
    await run((_req, res) => {
      Sentry.withScope(scope => {
        scope.setLevel('warning');
        Sentry.captureException(new Error('scoped warning'));
      });
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.type}: ${e.value} [${e.level}]`).sort()).toEqual([
      'Error: scoped warning [warning]',
      'HandledServerError: HTTP 500 GET /api/route [error]',
    ]);
  });

  it('N1. a callback that sets the level is not run twice and still leaves one error-level event', async () => {
    install();
    let calls = 0;
    await run((_req, res) => {
      Sentry.captureException(new Error('callback warning'), scope => {
        calls += 1;
        scope.setLevel('warning');
        return scope;
      });
      res.statusCode = 500;
      res.end('x');
    });
    expect(calls).toBe(1);
    expect(sent.filter(e => e.level === 'error' || e.level === 'fatal').length).toBeGreaterThanOrEqual(1);
    expect(sent.some(e => e.value === 'callback warning' && e.level === 'warning')).toBe(true);
  });

  it('N1. a capture context object with a level is read as it is', async () => {
    install();
    await run((_req, res) => {
      Sentry.captureException(new Error('context warning'), { level: 'warning' });
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.some(e => e.type === 'HandledServerError' && e.level === 'error')).toBe(true);
  });

  it('N1. an error-level capture still stops the synthetic event', async () => {
    install();
    await run((_req, res) => {
      Sentry.withScope(scope => {
        scope.setLevel('error');
        Sentry.captureException(new Error('scoped error'));
      });
      res.statusCode = 500;
      res.end('x');
    });
    expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['scoped error [error]']);
  });

  it('N3. an abort after the client left is expected; an abort of a live request is reported', async () => {
    install();
    await run(
      async (_req, res) => {
        console.error(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
        await tick(300);
        console.error(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
        res.end('late');
      },
      '/api/left',
      { destroyAfter: 40, wait: 700 }
    );
    expect(sent).toHaveLength(0);

    await run((_req, res) => {
      console.error(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })); // our own timeout
      res.statusCode = 500;
      res.end('x');
    }, '/api/timeout');
    expect(sent.map(e => `${e.type}: ${e.value} [${e.level}]`)).toEqual(['AbortError: The operation was aborted [error]']);
  });

  describe('cold request (the install happens inside the first request)', () => {
    const cold = (body: () => void | Promise<void>, status = 500) =>
      run(async (_req, res) => {
        console.error = () => {};
        handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40 });
        await tick(5);
        await body();
        await tick(60);
        res.statusCode = status;
        res.end('x');
      });
    const errorLevel = () => sent.filter(e => e.level === 'error' || e.level === 'fatal');

    it('a warning from withScope, then a 500, still sends an error-level event', async () => {
      await cold(() => {
        Sentry.withScope(scope => {
          scope.setLevel('warning');
          Sentry.captureException(new Error('cold minor'));
        });
      });
      expect(errorLevel().length).toBeGreaterThanOrEqual(1);
    });

    it('a warning with a context object, then a 500, still sends an error-level event', async () => {
      await cold(() => {
        Sentry.captureException(new Error('cold minor'), { level: 'warning' });
      });
      expect(errorLevel().length).toBeGreaterThanOrEqual(1);
    });

    it('a warning with a callback, then a 500, still sends an error-level event', async () => {
      await cold(() => {
        Sentry.captureException(new Error('cold minor'), scope => scope.setLevel('warning'));
      });
      expect(errorLevel().length).toBeGreaterThanOrEqual(1);
    });

    it('an error-level capture, then a 500, sends it once, with no synthetic event', async () => {
      await cold(() => {
        Sentry.captureException(new Error('cold real'));
      });
      expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['cold real [error]']);
    });

    it('an error-level capture with a callback, then a 500, sends it and the synthetic event', async () => {
      await cold(() => {
        Sentry.captureException(new Error('cold real'), scope => scope.setTag('a', 'b'));
      });
      expect(sent.map(e => `${e.value} [${e.level}]`).sort()).toEqual(['HTTP 500 GET /api/route [error]', 'cold real [error]']);
    });

    it('a thrown error captured as Next onRequestError does, then a 500, sends it once', async () => {
      await cold(() => {
        try {
          throw new Error('cold throw 2');
        } catch (e) {
          // The isolation scope of a request that began before `Sentry.init` names no request.
          Sentry.withIsolationScope(isolation => {
            isolation.clear();
            isolation.setSDKProcessingMetadata({ normalizedRequest: undefined });
            Sentry.withScope(scope => {
              scope.setSDKProcessingMetadata({ normalizedRequest: { headers: {}, method: 'GET' } });
              scope.setContext('nextjs', { request_path: '/api/route?x=1' });
              Sentry.captureException(e);
            });
          });
        }
      });
      expect(sent.map(e => `${e.value} [${e.level}]`)).toEqual(['cold throw 2 [error]']);
    });

    it('an error captured with no request data, then a 500, keeps the synthetic event', async () => {
      await cold(() => {
        Sentry.withIsolationScope(isolation => {
          isolation.setSDKProcessingMetadata({ normalizedRequest: undefined });
          Sentry.captureException(new Error('cold unlinked'));
        });
      });
      expect(sent.map(e => e.value).sort()).toEqual(['HTTP 500 GET /api/route', 'cold unlinked']);
    });

    it('one captured error stops the synthetic event of one request only', async () => {
      let count = 0;
      server = http.createServer((_req, res) => {
        void (async () => {
          count += 1;
          const first = count === 1;
          await tick(first ? 30 : 100); // both requests start before the install
          if (first) {
            console.error = () => {};
            handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40 });
            Sentry.captureException(new Error('first real'));
          }
          res.statusCode = 500;
          res.end('x');
        })();
      });
      await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as AddressInfo).port;
      const get = () =>
        new Promise<void>((resolve, reject) => {
          // A failed request fails the test at once instead of hanging until the timeout.
          http
            .get({ port, path: '/api/same', agent: false }, res => {
              res.resume();
              res.on('end', () => resolve());
            })
            .on('error', reject);
        });
      await Promise.all([get(), get()]);
      await tick(60);
      await Sentry.flush(1000);
      expect(sent.map(e => e.value).sort()).toEqual(['HTTP 500 GET /api/same', 'first real']);
    });

    it('console.error(err) and a 500 sends an error-level event', async () => {
      await cold(() => {
        console.error(new Error('cold logged'));
      });
      expect(errorLevel().length).toBeGreaterThanOrEqual(1);
    });

    /**
     * Two requests in flight: A (cold: it installs inside its own request, then captures) and B
     * (silent 500). B must always get an error-level event.
     * The order is fixed, never left to two sockets: by default B starts after A installed, while A is
     * still in flight. With `bStarts: 'before-install'` B is cold too: it has no record, so a log in it
     * cannot be tied to it (see N5).
     */
    const twoCold = async (
      a: (res: http.ServerResponse) => Promise<void>,
      aStatus = 200,
      b?: () => void,
      bValue = 'HTTP 500 GET /api/b',
      bStarts: 'after-install' | 'before-install' = 'after-install'
    ) => {
      const get = (port: number, path: string) =>
        new Promise<void>((resolve, reject) => {
          // A failed request fails the test at once instead of hanging until the timeout.
          http
            .get({ port, path, agent: false }, res => {
              res.resume();
              res.on('end', () => resolve());
            })
            .on('error', reject);
        });
      let installed!: () => void;
      const aInstalled = new Promise<void>(resolve => (installed = resolve));
      let started!: () => void;
      const bStarted = new Promise<void>(resolve => (started = resolve));
      server = http.createServer((req, res) => {
        void (async () => {
          if (req.url === '/api/a') {
            console.error = () => {};
            handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40 });
            installed();
            await tick(5);
            await a(res);
            res.statusCode = aStatus;
            res.end('x');
          } else {
            started();
            await tick(150);
            b?.();
            res.statusCode = 500;
            res.end('x');
          }
        })();
      });
      await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as AddressInfo).port;
      const requests: Array<Promise<void>> = [];
      if (bStarts === 'after-install') {
        requests.push(get(port, '/api/a'));
        await aInstalled;
        requests.push(get(port, '/api/b'));
      } else {
        requests.push(get(port, '/api/b'));
        await bStarted;
        requests.push(get(port, '/api/a'));
      }
      await Promise.all(requests);
      await tick(120);
      await Sentry.flush(1000);
      expect(sent.some(e => e.level === 'error' && e.value === bValue)).toBe(true);
    };

    it('A handled capture + 200, B silent 500: B has an error-level event', async () => {
      await twoCold(async () => {
        Sentry.captureException(new Error('a handled'));
        await tick(20);
      });
    });

    it('A two captures + 500, B silent 500: B has an error-level event', async () => {
      await twoCold(async () => {
        Sentry.captureException(new Error('a one'));
        Sentry.captureException(new Error('a two'));
        await tick(20);
      }, 500);
    });

    it('A capture that arrives late, B silent 500: B has an error-level event', async () => {
      await twoCold(async res => {
        res.statusCode = 200;
        res.end('x');
        await tick(30);
        Sentry.captureException(new Error('a late'));
        await tick(150);
      });
    });

    it('B console.error + 500: B has an error-level event', async () => {
      await twoCold(
        async () => {
          Sentry.captureException(new Error('a handled'));
        },
        200,
        () => console.error(new Error('b logged')),
        'b logged' // the real cause is the error-level event of B
      );
    });

    it('B began before the install, silent 500: B has an error-level event', async () => {
      await twoCold(
        async () => {
          Sentry.captureException(new Error('a handled'));
          await tick(20);
        },
        200,
        undefined,
        'HTTP 500 GET /api/b',
        'before-install'
      );
    });

    it('B began before the install, console.error + 500: the synthetic event, and the log as a warning', async () => {
      await twoCold(
        async () => {
          Sentry.captureException(new Error('a handled'));
        },
        200,
        () => console.error(new Error('b logged')),
        'HTTP 500 GET /api/b',
        'before-install'
      );
      expect(sent.some(e => e.level === 'warning' && e.value === 'b logged')).toBe(true);
    });

    it('an error-level capture during startup, then a cold 500, still sends the synthetic event', async () => {
      Sentry.captureException(new Error('startup'));
      await cold(() => {});
      expect(sent.some(e => e.level === 'error' && e.value === 'HTTP 500 GET /api/route')).toBe(true);
    });
  });

  it('N5. a cold request with only console.error(err) and a 500 keeps both events (they cannot be linked)', async () => {
    console.error = () => {};
    await run(async (_req, res) => {
      handle = installServerErrorCapture({ sentry: Sentry, lateErrorDelayMs: 40 }); // the request already started
      await tick(5);
      console.error(new Error('cold real cause'));
      await tick(60);
      res.statusCode = 500;
      res.end('x');
    });
    // No record exists for a request that began before the install, so the log cannot be tied to it.
    expect(sent.map(e => `${e.value} [${e.level}]`).sort()).toEqual([
      'HTTP 500 GET /api/route [error]',
      'cold real cause [warning]',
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
