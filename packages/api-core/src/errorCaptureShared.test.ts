import { describe, expect, it } from 'vitest';
import { routeTemplate, stableMessage } from './errorCaptureShared';
import { STATIC_ROUTES_BY_APP } from './errorCaptureShared.routes.fixture';

describe('stableMessage', () => {
  it('replaces UUIDs and hex ids before digits, so one failure is one group', () => {
    const a = stableMessage('row 9f3c2a1b-1111-4222-8333-123456789abc not found for 0f1e2d3c4b5a6978');
    const b = stableMessage('row aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee not found for deadbeefcafe0123');
    expect(a).toBe(b);
    expect(a).toBe('row # not found for #');
  });

  it('keeps words that are not ids', () => {
    expect(stableMessage('decade of facade 12')).toBe('decade of facade #');
  });

  it('respects tokenRoutePrefixes: a token route inside the text is masked first', () => {
    const text = 'GET https://app.example.com/pago/abc123tokenxyz failed';
    const masked = stableMessage(text, { tokenRoutePrefixes: ['/pago'] });
    expect(masked).not.toContain('abc123');
    expect(masked).toContain('[token]');
  });
});

describe('routeTemplate', () => {
  it('masks ids, files and tokens, and keeps plain words, camelCase and versions', () => {
    expect(routeTemplate('/api/weeks/42/close?x=1')).toBe('/api/weeks/:id/close');
    expect(routeTemplate('/api/weekly-adjustment-review')).toBe('/api/weekly-adjustment-review');
    expect(routeTemplate('/cuentas-por-pagar')).toBe('/cuentas-por-pagar');
    expect(routeTemplate('/corte_de_caja/corteDeCaja/v1')).toBe('/corte_de_caja/corteDeCaja/v1');
    expect(routeTemplate('/a/9f3c2a1b-1111-4222-8333-123456789abc')).toBe('/a/:id');
    expect(routeTemplate('/a/ABCDEFGH')).toBe('/a/:id');
    expect(routeTemplate('/a/abcdefghijklmnopqrstuvwxyz')).toBe('/a/:id');
    expect(routeTemplate('/a/x9Zk3')).toBe('/a/:id');
    expect(routeTemplate('/files/reporte.pdf')).toBe('/files/:id');
    expect(routeTemplate('/x/deadbeefcafe')).toBe('/x/:id');
  });

  it('masks token routes by position', () => {
    expect(routeTemplate('/conductor/abc', { tokenRoutePrefixes: ['/conductor'] })).toBe('/conductor/[token]');
  });

  it('masks every segment that is not listed when staticSegments is set', () => {
    const options = { staticSegments: ['api', 'clients', 'close'] };
    expect(routeTemplate('/api/clients/maria-lopez/close', options)).toBe('/api/clients/:id/close');
  });
});

describe('routeTemplate on real route names', () => {
  for (const [app, routes] of Object.entries(STATIC_ROUTES_BY_APP)) {
    it(`gives every static route of ${app} its own template`, () => {
      expect(routes.length).toBeGreaterThan(10);
      const seen = new Map<string, string>();
      const collisions: string[] = [];
      for (const route of routes) {
        const template = routeTemplate(route);
        const other = seen.get(template);
        if (other !== undefined && other !== route) collisions.push(`${other} and ${route} -> ${template}`);
        seen.set(template, route);
      }
      expect(collisions).toEqual([]);
    });
  }
});
