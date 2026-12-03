import { describe, expect, it } from 'vitest';
import { routeTemplate, stableMessage } from './errorCaptureShared';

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
  it('masks ids, files, long words and page slugs, and keeps API words', () => {
    expect(routeTemplate('/api/weeks/42/close?x=1')).toBe('/api/weeks/:id/close');
    expect(routeTemplate('/api/weekly-adjustment-review')).toBe('/api/weekly-adjustment-review');
    expect(routeTemplate('/clientes/juan-perez-lopez')).toBe('/clientes/:id');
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
