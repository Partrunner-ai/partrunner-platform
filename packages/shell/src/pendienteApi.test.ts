import { describe, expect, it, vi } from 'vitest';
import {
  buildPendienteClosePayload,
  buildPendienteCreatePayload,
  createPendientesHttpClient,
  isPendienteClosed,
  normalizePendienteDetail,
} from './pendienteApi';

const ITEM = '11111111-1111-4111-8111-111111111111';
const FILE = '22222222-2222-4222-8222-222222222222';

const detailJson = {
  id: 'p1',
  itemId: ITEM,
  title: 'Revisar la factura',
  detail: 'Falta el folio',
  urgency: 'alta',
  dueAt: '2026-12-09T18:00:00.000Z',
  createdAt: '2026-12-07T16:00:00.000Z',
  state: 'open',
  doneAt: null,
  closeNote: null,
  createdBy: { id: 'u1', name: 'Persona Uno' },
  assignee: { id: 'u2', name: 'Persona Dos' },
  files: [
    { id: FILE, kind: 'create', name: 'foto.jpg', mime: 'image/jpeg', size: 1000, width: 1600, height: 1200 },
    { id: 'bad' },
  ],
};

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildPendienteClosePayload', () => {
  it('trims the note and leaves it out when empty', () => {
    expect(buildPendienteClosePayload({ id: ITEM, action: 'done', note: '  listo  ' })).toEqual({
      id: ITEM,
      action: 'done',
      note: 'listo',
    });
    expect(buildPendienteClosePayload({ id: ITEM, action: 'done', note: '   ' })).toEqual({ id: ITEM, action: 'done' });
  });

  it('sends at most one file, and only with done', () => {
    expect(buildPendienteClosePayload({ id: ITEM, action: 'done', fileIds: [FILE, 'x'] }).fileIds).toEqual([FILE]);
    expect(buildPendienteClosePayload({ id: ITEM, action: 'cancel', fileIds: [FILE] })).toEqual({
      id: ITEM,
      action: 'cancel',
    });
    expect('fileIds' in buildPendienteClosePayload({ id: ITEM, action: 'done', fileIds: [] })).toBe(false);
  });

  it('cuts a note over 2000 characters', () => {
    expect(buildPendienteClosePayload({ id: ITEM, action: 'done', note: 'a'.repeat(2100) }).note).toHaveLength(2000);
  });
});

describe('buildPendienteCreatePayload', () => {
  it('sends detail and fileIds only when they have something', () => {
    const base = { assigneeId: 'u2', title: 'Hacer algo', urgency: 'normal' as const };
    expect(buildPendienteCreatePayload({ ...base, detail: ' ', fileIds: [] })).toEqual(base);
    expect(buildPendienteCreatePayload({ ...base, detail: ' ver ', fileIds: ['a', 'b', 'c', 'd'] })).toEqual({
      ...base,
      detail: 'ver',
      fileIds: ['a', 'b', 'c'],
    });
  });
});

describe('normalizePendienteDetail', () => {
  it('keeps a good detail and drops a bad file', () => {
    const detail = normalizePendienteDetail(detailJson)!;
    expect(detail.title).toBe('Revisar la factura');
    expect(detail.files).toHaveLength(1);
    expect(detail.files[0]).toMatchObject({ id: FILE, kind: 'create', width: 1600 });
    expect(isPendienteClosed(detail)).toBe(false);
  });

  it('gives null without id, title or people', () => {
    expect(normalizePendienteDetail(null)).toBeNull();
    expect(normalizePendienteDetail({ ...detailJson, title: '' })).toBeNull();
    expect(normalizePendienteDetail({ ...detailJson, assignee: null })).toBeNull();
  });

  it('reads done and cancelled as closed', () => {
    const detail = normalizePendienteDetail(detailJson)!;
    expect(isPendienteClosed({ ...detail, state: 'done' })).toBe(true);
    expect(isPendienteClosed({ ...detail, state: 'cancelled' })).toBe(true);
    expect(isPendienteClosed({ ...detail, doneAt: '2026-12-08T10:00:00Z' })).toBe(true);
  });
});

describe('normalizePendienteDetail read-only fields', () => {
  const ro = {
    ...detailJson,
    createdBy: undefined,
    readOnly: true,
    blocks: [
      { kind: 'text', label: 'Qué necesita FDS', text: 'Comprobante' },
      { kind: 'text', label: '', text: 'sin etiqueta' },
      { kind: 'other', label: 'x' },
      {
        kind: 'messages',
        label: 'Flota',
        more: 3,
        items: [{ id: 'm1', text: 'hola', at: '2026-12-14T18:39:00Z', author: 'Rodrigo' }, { id: 'm2' }, { id: 'm3', text: 'sin autor' }],
      },
    ],
    links: [
      { label: 'Abrir ticket', href: 'https://fds.example.com/t/1' },
      { label: 'Malo', href: 'javascript:alert(1)' },
      { label: '', href: '/x' },
      { label: 'Interno', href: '/tickets/1' },
    ],
  };

  it('allows a missing createdBy only with readOnly', () => {
    const detail = normalizePendienteDetail(ro)!;
    expect(detail.readOnly).toBe(true);
    expect(detail.createdBy).toEqual({ id: '', name: null });
    expect(normalizePendienteDetail({ ...ro, readOnly: undefined })).toBeNull();
    expect(normalizePendienteDetail({ ...detailJson })!.readOnly).toBeUndefined();
  });

  it('allows a missing assignee only with readOnly (a team item)', () => {
    for (const assignee of [undefined, null, { id: '', name: null }]) {
      expect(normalizePendienteDetail({ ...ro, assignee })!.assignee).toEqual({ id: '', name: null });
      expect(normalizePendienteDetail({ ...detailJson, assignee })).toBeNull();
    }
  });

  it('drops malformed blocks, messages and links and keeps the rest', () => {
    const detail = normalizePendienteDetail(ro)!;
    expect(detail.blocks).toEqual([
      { kind: 'text', label: 'Qué necesita FDS', text: 'Comprobante' },
      {
        kind: 'messages',
        label: 'Flota',
        more: 3,
        items: [
          { id: 'm1', text: 'hola', at: '2026-12-14T18:39:00Z', author: 'Rodrigo' },
          { id: 'm3', text: 'sin autor', at: null, author: null },
        ],
      },
    ]);
    expect(detail.links).toEqual([
      { label: 'Abrir ticket', href: 'https://fds.example.com/t/1' },
      { label: 'Interno', href: '/tickets/1' },
    ]);
  });

  it('leaves blocks and links out when none is valid', () => {
    const detail = normalizePendienteDetail({ ...ro, blocks: [{}], links: 'x' })!;
    expect(detail.blocks).toBeUndefined();
    expect(detail.links).toBeUndefined();
  });
});

describe('createPendientesHttpClient', () => {
  const prepared = {
    blob: new Blob(['x'], { type: 'image/jpeg' }),
    name: 'foto.jpg',
    mime: 'image/jpeg',
    size: 1,
    width: 1600,
    height: 1200,
  };

  it('uploads as multipart with app, kind, width and height', async () => {
    const fetch = vi.fn(async () => json(201, { id: FILE, name: 'foto.jpg', mime: 'image/jpeg', size: 1 }));
    const client = createPendientesHttpClient({ app: 'liveops', fetch });
    const result = await client.uploadPendienteFile(prepared, 'create');
    expect(result).toEqual({ ok: true, file: { id: FILE, name: 'foto.jpg', mime: 'image/jpeg', size: 1 } });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/staff-shell/pendientes/files?app=liveops&kind=create');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    const form = init.body as FormData;
    expect((form.get('file') as File).name).toBe('foto.jpg');
    expect(form.get('width')).toBe('1600');
    expect(form.get('height')).toBe('1200');
  });

  it('maps upload refusals to Spanish', async () => {
    const cases: Array<[Response | Error, RegExp]> = [
      [json(415, { error: 'x', code: 'file_type' }), /JPG, PNG, WebP o PDF/],
      [json(413, { error: 'x', code: 'file_too_large' }), /4 MB/],
      [json(429, { error: 'x', code: 'too_many' }), /muchos archivos/],
      [json(404, { error: 'x', code: 'not_available' }), /no está disponible/],
      [json(503, { error: 'x', code: 'unavailable' }), /No pudimos subir/],
      [new Error('offline'), /No pudimos subir/],
    ];
    for (const [response, message] of cases) {
      const fetch = vi.fn(async () => {
        if (response instanceof Error) throw response;
        return response;
      });
      const result = await createPendientesHttpClient({ app: 'fds', fetch }).uploadPendienteFile(prepared, 'close');
      expect(result.ok).toBe(false);
      expect(!result.ok && result.message).toMatch(message);
    }
  });

  it('loads a pendiente, and gives null on 404', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(200, detailJson))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const client = createPendientesHttpClient({ app: 'nexus', fetch, basePath: '/bff/pendientes/' });
    expect((await client.loadPendiente(ITEM))?.id).toBe('p1');
    expect(fetch.mock.calls[0]![0]).toBe(`/bff/pendientes/${ITEM}`);
    expect(await client.loadPendiente('x')).toBeNull();
  });

  it('throws on a server error so the panel can offer «Reintentar»', async () => {
    const fetch = vi.fn(async () => json(503, {}));
    await expect(createPendientesHttpClient({ app: 'nexus', fetch }).loadPendiente(ITEM)).rejects.toThrow();
  });

  it('closes with the item id and maps 409', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json(200, { ok: true })).mockResolvedValueOnce(json(409, { code: 'closed' }));
    const client = createPendientesHttpClient({ app: 'supply', fetch });
    expect(await client.closePendiente({ id: ITEM, action: 'done', note: ' ok ', fileIds: [FILE] })).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/staff-shell/pendientes/close?app=supply');
    expect(JSON.parse(init.body as string)).toEqual({ id: ITEM, action: 'done', note: 'ok', fileIds: [FILE] });
    expect(await client.closePendiente({ id: ITEM, action: 'cancel' })).toEqual({
      ok: false,
      message: 'Este pendiente ya estaba cerrado.',
    });
  });

  it('creates with detail and fileIds only when not empty', async () => {
    const fetch = vi.fn(async () => json(200, { ok: true, message: 'Vence mañana.' }));
    const client = createPendientesHttpClient({ app: 'finanzas', fetch });
    const result = await client.createPendiente({ assigneeId: 'u2', title: 'T', urgency: 'baja', detail: '', fileIds: [] });
    expect(result).toEqual({ ok: true, message: 'Vence mañana.' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/staff-shell/pendientes?app=finanzas');
    expect(JSON.parse(init.body as string)).toEqual({ assigneeId: 'u2', title: 'T', urgency: 'baja' });
  });

  it('builds the file URL', () => {
    const client = createPendientesHttpClient({ app: 'nexus', fetch: vi.fn() });
    expect(client.pendienteFileHref(FILE)).toBe(`/api/staff-shell/pendientes/files/${FILE}`);
  });
});
