import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GlobalHeader } from './GlobalHeader';
import {
  StaffShellProvider,
  type StaffPendienteDetail,
  type StaffPendientesState,
  type StaffShellContextValue,
} from './StaffShellContext';

const FILE_ID = '22222222-2222-4222-8222-222222222222';

const base: StaffPendientesState = {
  mine: 2,
  team: 0,
  href: 'https://nexus.partrunner.ai/#pendientes',
  canCreate: true,
  items: [
    { id: 'm1', bucket: 'mine', verb: 'Hacer', queue: 'Manual', title: 'Revisar factura', fileCount: 2, manual: true },
    { id: 'q1', bucket: 'mine', verb: 'Aprobar', queue: 'Tarifas', title: 'Tarifa norte', href: 'https://nexus.partrunner.ai/t/1' },
  ],
};

const detail: StaffPendienteDetail = {
  id: 'p1',
  itemId: 'm1',
  title: 'Revisar factura',
  detail: 'Falta el folio\nen la segunda hoja',
  urgency: 'alta',
  dueAt: '2026-12-09T18:00:00.000Z',
  createdAt: '2026-12-07T16:00:00.000Z',
  state: 'open',
  doneAt: null,
  closeNote: null,
  createdBy: { id: 'u1', name: 'Persona Uno' },
  assignee: { id: 'u2', name: 'Persona Dos' },
  files: [
    { id: FILE_ID, kind: 'create', name: 'foto.jpg', mime: 'image/jpeg', size: 1000, width: 1600, height: 1200 },
    { id: 'f2', kind: 'create', name: 'factura.pdf', mime: 'application/pdf', size: 52000, width: null, height: null },
  ],
};

const people = [{ id: 'p2', name: 'Persona Dos' }];

function setup(overrides: Partial<StaffShellContextValue> = {}, pendientes: StaffPendientesState = base) {
  const value: StaffShellContextValue = {
    user: { id: 'u1', name: 'Persona Uno', email: 'uno@example.com' },
    profileHref: 'https://nexus.partrunner.ai/profile',
    preferences: { locale: 'es', theme: 'system' },
    notifications: { unreadCount: 0, href: 'https://nexus.partrunner.ai/n', items: [] },
    setLocale: vi.fn(),
    setTheme: vi.fn(),
    pendientes,
    loadPendingPeople: vi.fn().mockResolvedValue(people),
    createPendiente: vi.fn().mockResolvedValue({ ok: true }),
    uploadPendienteFile: vi.fn().mockResolvedValue({
      ok: true,
      file: { id: FILE_ID, name: 'factura.pdf', mime: 'application/pdf', size: 10 },
    }),
    loadPendiente: vi.fn().mockResolvedValue(detail),
    closePendiente: vi.fn().mockResolvedValue({ ok: true }),
    pendienteFileHref: (id: string) => `/api/staff-shell/pendientes/files/${id}`,
    refreshPendientes: vi.fn(),
    ...overrides,
  };
  render(
    <StaffShellProvider value={value}>
      <GlobalHeader currentSub="nexus" />
    </StaffShellProvider>,
  );
  return { value, user: userEvent.setup() };
}

const trigger = () => screen.getByRole('button', { name: /^Pendientes/ });
const pdf = () => new File([new Uint8Array([37, 80, 68, 70])], 'factura.pdf', { type: 'application/pdf' });

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(trigger());
  await user.click(screen.getByRole('button', { name: 'Nuevo pendiente' }));
  await screen.findByRole('option', { name: /Persona Dos/ });
  await user.type(screen.getByRole('combobox', { name: 'Para quién' }), 'Dos');
  await user.keyboard('{Enter}');
  await user.type(screen.getByRole('textbox', { name: 'Qué hay que hacer' }), 'Revisar factura');
}

describe('canAttach gate', () => {
  it('without canAttach the tray looks and acts like 2.11', async () => {
    const { user, value } = setup();
    await user.click(trigger());
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('.pr-pendientes__clip')).toBeNull();
    expect(dialog.querySelector('.pr-pendientes__title-btn')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Nuevo pendiente' }));
    await screen.findByRole('option', { name: /Persona Dos/ });
    expect(screen.queryByRole('textbox', { name: /Detalle/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Adjuntar archivo' })).toBeNull();

    await user.type(screen.getByRole('combobox', { name: 'Para quién' }), 'Dos');
    await user.keyboard('{Enter}');
    await user.type(screen.getByRole('textbox', { name: 'Qué hay que hacer' }), 'Algo');
    await user.click(screen.getByRole('button', { name: 'Crear pendiente' }));
    await waitFor(() => expect(value.createPendiente).toHaveBeenCalled());
    expect(value.createPendiente).toHaveBeenCalledWith({ assigneeId: 'p2', title: 'Algo', urgency: 'normal' });
    expect(value.loadPendiente).not.toHaveBeenCalled();
  });

  it('with canAttach shows the clip count and opens the detail from manual rows only', async () => {
    const { user, value } = setup({}, { ...base, canAttach: true });
    await user.click(trigger());
    const clip = screen.getByRole('dialog').querySelector('.pr-pendientes__clip')!;
    expect(clip.textContent).toContain('2 archivos');
    // The queue row keeps its link; only the manual row opens the panel.
    expect(screen.getAllByRole('button', { name: /^Ver detalle/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Ver detalle: Hacer · Revisar factura' }));
    expect(value.loadPendiente).toHaveBeenCalledWith('m1');
    expect(await screen.findByRole('heading', { name: 'Revisar factura' })).toBeTruthy();
    expect(screen.getByText(/Falta el folio/).textContent).toBe('Falta el folio\nen la segunda hoja');
    expect(screen.getByText('Persona Uno')).toBeTruthy();
    expect(screen.getByText('Persona Dos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver foto.jpg' })).toBeTruthy();
    const link = screen.getByRole('link', { name: /factura\.pdf/ });
    expect(link.getAttribute('href')).toBe('/api/staff-shell/pendientes/files/f2');
  });

  it('stays without the detail when the host gives no loader', async () => {
    const { user } = setup({ loadPendiente: undefined }, { ...base, canAttach: true });
    await user.click(trigger());
    expect(screen.queryByRole('button', { name: /^Ver detalle/ })).toBeNull();
  });
});

describe('read-only detail from a non-manual row', () => {
  const roState: StaffPendientesState = {
    ...base,
    canAttach: true,
    items: [
      { id: 'f1', bucket: 'mine', verb: 'Aclarar', queue: 'FDS', title: 'Aclaración S24', href: 'https://nexus.partrunner.ai/fds/1', opensDetail: true },
      { id: 'q1', bucket: 'mine', verb: 'Aprobar', queue: 'Tarifas', title: 'Tarifa norte', href: 'https://nexus.partrunner.ai/t/1' },
    ],
  };
  const roDetail: StaffPendienteDetail = {
    ...detail,
    id: 'f1',
    itemId: 'f1',
    title: 'Aclaración S24',
    detail: null,
    files: [],
    createdBy: { id: '', name: null },
    readOnly: true,
    blocks: [
      { kind: 'text', label: 'Qué necesita FDS', text: 'Comprobante\nde pago' },
      {
        kind: 'messages',
        label: 'Lo que escribió la flota',
        more: 2,
        items: [{ id: 'a', text: '<b>AYUDA</b>\npor favor', at: null, author: 'Rodrigo' }],
      },
    ],
    links: [
      { label: 'Abrir ticket en FDS', href: 'https://fds.example.com/t/1' },
      { label: 'Ver hilo en Slack', href: 'https://slack.example.com/a' },
    ],
  };

  it('opens the detail from the title and keeps the Abrir link', async () => {
    const { user, value } = setup({ loadPendiente: vi.fn().mockResolvedValue(roDetail) }, roState);
    await user.click(trigger());
    expect(screen.getAllByRole('button', { name: /^Ver detalle/ })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /^Abrir/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: /^Ver detalle/ }));
    expect(value.loadPendiente).toHaveBeenCalledWith('f1');
    await screen.findByRole('heading', { name: 'Aclaración S24' });
  });

  it('shows blocks as plain text, hides actions and state, and links the safe hrefs', async () => {
    const { user } = setup({ loadPendiente: vi.fn().mockResolvedValue(roDetail) }, roState);
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: /^Ver detalle/ }));
    await screen.findByRole('heading', { name: 'Aclaración S24' });
    expect(screen.getByText(/Comprobante/).textContent).toBe('Comprobante\nde pago');
    // Message text is text, never HTML.
    expect(screen.getByText(/AYUDA/).textContent).toBe('<b>AYUDA</b>\npor favor');
    expect(document.querySelector('.pr-pdetail__message .pr-pdetail__text b')).toBeNull();
    expect(screen.getByText('y 2 más en el ticket')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hecho' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar pendiente' })).toBeNull();
    expect(screen.queryByText('Abierto')).toBeNull();
    expect(screen.queryByText(/Urgencia/)).toBeNull();
    expect(screen.queryByText('Lo pidió')).toBeNull();
    const primary = screen.getByRole('link', { name: 'Abrir ticket en FDS' });
    expect(primary.getAttribute('href')).toBe('https://fds.example.com/t/1');
    expect(primary.getAttribute('target')).toBe('_blank');
    expect(primary.getAttribute('rel')).toBe('noopener noreferrer');
    expect(primary.className).toContain('pr-pendientes__submit');
    expect(screen.getByRole('link', { name: 'Ver hilo en Slack' }).className).toContain('pr-pendientes__action');
  });

  it('does not open the detail without canAttach', async () => {
    const { user } = setup({}, { ...roState, canAttach: false });
    await user.click(trigger());
    expect(screen.queryByRole('button', { name: /^Ver detalle/ })).toBeNull();
  });
});

describe('create with detail and files', () => {
  it('sends detail and the uploaded fileIds', async () => {
    const { user, value } = setup({}, { ...base, canAttach: true });
    await openForm(user);
    await user.type(screen.getByRole('textbox', { name: /Detalle/ }), '  Ver hoja 2  ');
    await user.upload(document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!, pdf());
    await screen.findByRole('button', { name: 'Quitar factura.pdf' });
    expect(value.uploadPendienteFile).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'factura.pdf', mime: 'application/pdf' }),
      'create',
    );
    await user.click(screen.getByRole('button', { name: 'Crear pendiente' }));
    await waitFor(() => expect(value.createPendiente).toHaveBeenCalled());
    expect(value.createPendiente).toHaveBeenCalledWith({
      assigneeId: 'p2',
      title: 'Revisar factura',
      urgency: 'normal',
      detail: 'Ver hoja 2',
      fileIds: [FILE_ID],
    });
  });

  it('leaves detail and fileIds out when empty', async () => {
    const { user, value } = setup({}, { ...base, canAttach: true });
    await openForm(user);
    await user.click(screen.getByRole('button', { name: 'Crear pendiente' }));
    await waitFor(() => expect(value.createPendiente).toHaveBeenCalled());
    expect(value.createPendiente).toHaveBeenCalledWith({ assigneeId: 'p2', title: 'Revisar factura', urgency: 'normal' });
  });

  it('shows a refused upload as an alert and lets the person remove it by keyboard', async () => {
    const uploadPendienteFile = vi.fn().mockResolvedValue({ ok: false, message: 'El archivo pesa más de 4 MB.' });
    const { user, value } = setup({ uploadPendienteFile }, { ...base, canAttach: true });
    await openForm(user);
    await user.upload(document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!, pdf());
    expect((await screen.findByRole('alert')).textContent).toBe('El archivo pesa más de 4 MB.');
    const remove = screen.getByRole('button', { name: 'Quitar factura.pdf' });
    remove.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'Quitar factura.pdf' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Adjuntar archivo' }));
    await user.click(screen.getByRole('button', { name: 'Crear pendiente' }));
    await waitFor(() => expect(value.createPendiente).toHaveBeenCalled());
    expect(value.createPendiente).toHaveBeenCalledWith({ assigneeId: 'p2', title: 'Revisar factura', urgency: 'normal' });
  });

  it('uploads at most 3 files and says why', async () => {
    const { user, value } = setup({}, { ...base, canAttach: true });
    await openForm(user);
    const input = document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!;
    fireEvent.change(input, {
      target: {
        files: [pdf(), pdf(), pdf(), pdf()],
      },
    });
    await waitFor(() => expect(value.uploadPendienteFile).toHaveBeenCalledTimes(3));
    expect(screen.getByText(/hasta 3 archivos/i)).toBeTruthy();
    // Full: the add button goes away until a file is removed.
    expect(screen.queryByRole('button', { name: 'Adjuntar archivo' })).toBeNull();
  });

  it('refuses a wrong type in the browser, with a Spanish alert', async () => {
    const { user, value } = setup({}, { ...base, canAttach: true });
    await openForm(user);
    const input = document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File(['x'], 'animacion.gif', { type: 'image/gif' })] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/JPG, PNG, WebP o PDF/);
    expect(value.uploadPendienteFile).not.toHaveBeenCalled();
  });
});

describe('close from the panel', () => {
  async function openDetail(overrides: Partial<StaffShellContextValue> = {}) {
    const ctx = setup(overrides, { ...base, canAttach: true });
    await ctx.user.click(trigger());
    await ctx.user.click(screen.getByRole('button', { name: /^Ver detalle/ }));
    await screen.findByRole('heading', { name: 'Revisar factura' });
    return ctx;
  }

  it('marks done with a note and one file', async () => {
    const { user, value } = await openDetail();
    await user.click(screen.getByRole('button', { name: 'Hecho' }));
    const form = screen.getByRole('form', { name: 'Marcar como hecho' });
    await user.type(within(form).getByRole('textbox', { name: 'Nota (opcional)' }), ' Ya quedó ');
    await user.upload(form.querySelector<HTMLInputElement>('input[type="file"]')!, pdf());
    await within(form).findByRole('button', { name: 'Quitar factura.pdf' });
    expect(value.uploadPendienteFile).toHaveBeenCalledWith(expect.anything(), 'close');
    await user.click(within(form).getByRole('button', { name: 'Marcar hecho' }));
    await waitFor(() => expect(value.closePendiente).toHaveBeenCalled());
    expect(value.closePendiente).toHaveBeenCalledWith({ id: 'm1', action: 'done', note: 'Ya quedó', fileIds: [FILE_ID] });
    expect(await screen.findByText('Listo: «Revisar factura» quedó como hecho.')).toBeTruthy();
    expect(value.refreshPendientes).toHaveBeenCalled();
  });

  it('cancels with no file field and no note', async () => {
    const { user, value } = await openDetail();
    await user.click(screen.getByRole('button', { name: 'Cancelar pendiente' }));
    const form = screen.getByRole('form', { name: 'Cancelar pendiente' });
    expect(form.querySelector('input[type="file"]')).toBeNull();
    await user.click(within(form).getByRole('button', { name: 'Cancelar pendiente' }));
    await waitFor(() => expect(value.closePendiente).toHaveBeenCalled());
    expect(value.closePendiente).toHaveBeenCalledWith({ id: 'm1', action: 'cancel' });
  });

  it('shows the server refusal and keeps the form', async () => {
    const closePendiente = vi.fn().mockResolvedValue({ ok: false, message: 'Este pendiente ya estaba cerrado.' });
    const { user } = await openDetail({ closePendiente });
    await user.click(screen.getByRole('button', { name: 'Hecho' }));
    await user.click(screen.getByRole('button', { name: 'Marcar hecho' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Este pendiente ya estaba cerrado.');
    expect(screen.getByRole('button', { name: 'Marcar hecho' })).toBeTruthy();
  });

  it('shows the close note and no buttons on a closed pendiente', async () => {
    const closed: StaffPendienteDetail = {
      ...detail,
      state: 'done',
      doneAt: '2026-12-08T10:00:00.000Z',
      closeNote: 'Se pidió el folio al proveedor.',
    };
    await openDetail({ loadPendiente: vi.fn().mockResolvedValue(closed) });
    expect(screen.getByText('Se pidió el folio al proveedor.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hecho' })).toBeNull();
  });

  it('says so when the pendiente is not found', async () => {
    const ctx = setup({ loadPendiente: vi.fn().mockResolvedValue(null) }, { ...base, canAttach: true });
    await ctx.user.click(trigger());
    await ctx.user.click(screen.getByRole('button', { name: /^Ver detalle/ }));
    expect(await screen.findByText(/No encontramos este pendiente/)).toBeTruthy();
  });

  it('opens a picture inline and closes it with Escape, back on the thumb', async () => {
    const { user } = await openDetail();
    const thumb = screen.getByRole('button', { name: 'Ver foto.jpg' });
    await user.click(thumb);
    expect(screen.getByRole('dialog', { name: 'foto.jpg' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'foto.jpg' })).toBeNull();
    // The tray itself stays open.
    expect(screen.getByRole('heading', { name: 'Revisar factura' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ver foto.jpg' }));
  });
});

describe('review fixes: busy submit and Escape levels', () => {
  it('Enter during an upload creates nothing and says why', async () => {
    let finish!: (value: unknown) => void;
    const uploadPendienteFile = vi.fn(
      () =>
        new Promise((done) => {
          finish = done;
        }),
    );
    const { user, value } = setup({ uploadPendienteFile } as Partial<StaffShellContextValue>, { ...base, canAttach: true });
    await openForm(user);
    await user.upload(document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!, pdf());
    await waitFor(() => expect(uploadPendienteFile).toHaveBeenCalled());
    await user.click(screen.getByRole('textbox', { name: 'Qué hay que hacer' }));
    await user.keyboard('{Enter}');
    expect(value.createPendiente).not.toHaveBeenCalled();
    expect(screen.getByText('Espera a que termine de subir el archivo.').closest('[role="status"]')).toBeTruthy();
    finish({ ok: true, file: { id: FILE_ID, name: 'factura.pdf', mime: 'application/pdf', size: 10 } });
    await screen.findByRole('button', { name: 'Quitar factura.pdf' });
    await waitFor(() => expect(screen.queryByText('Espera a que termine de subir el archivo.')).toBeNull());
    await user.click(screen.getByRole('textbox', { name: 'Qué hay que hacer' }));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(value.createPendiente).toHaveBeenCalledTimes(1));
  });

  it('the wait note goes away when the upload ends and does not come back with the next file', async () => {
    const finishers: Array<(value: unknown) => void> = [];
    const uploadPendienteFile = vi.fn(
      () =>
        new Promise((done) => {
          finishers.push(done);
        }),
    );
    const { user } = setup({ uploadPendienteFile } as Partial<StaffShellContextValue>, { ...base, canAttach: true });
    await openForm(user);
    const input = () => document.querySelector<HTMLInputElement>('.pr-attach input[type="file"]')!;
    await user.upload(input(), pdf());
    await waitFor(() => expect(finishers).toHaveLength(1));
    await user.click(screen.getByRole('textbox', { name: 'Qué hay que hacer' }));
    await user.keyboard('{Enter}');
    expect(screen.getByText('Espera a que termine de subir el archivo.')).toBeTruthy();
    finishers[0]!({ ok: true, file: { id: FILE_ID, name: 'factura.pdf', mime: 'application/pdf', size: 10 } });
    await waitFor(() => expect(screen.queryByText('Espera a que termine de subir el archivo.')).toBeNull());
    // A second file starts uploading; nobody pressed Enter, so no note.
    await user.upload(input(), new File([new Uint8Array([37, 80, 68, 70])], 'otra.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(finishers).toHaveLength(2));
    expect(screen.queryByText('Espera a que termine de subir el archivo.')).toBeNull();
  });

  async function openDetail(overrides: Partial<StaffShellContextValue> = {}) {
    const ctx = setup(overrides, { ...base, canAttach: true });
    await ctx.user.click(trigger());
    await ctx.user.click(screen.getByRole('button', { name: /^Ver detalle/ }));
    await screen.findByRole('heading', { name: 'Revisar factura' });
    return ctx;
  }
  const trayOpen = () => trigger().getAttribute('aria-expanded') === 'true';

  it('Escape closes the picture first, also when focus is outside it', async () => {
    const { user } = await openDetail();
    await user.click(screen.getByRole('button', { name: 'Ver foto.jpg' }));
    // A click on the picture moves focus out of the viewer's close button.
    await user.click(screen.getByRole('img', { name: 'foto.jpg' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'foto.jpg' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Revisar factura' })).toBeTruthy();
  });

  it('Escape keeps a close form with a typed note, then detail, list, closed', async () => {
    const { user } = await openDetail();
    await user.click(screen.getByRole('button', { name: 'Hecho' }));
    const form = screen.getByRole('form', { name: 'Marcar como hecho' });
    await user.type(within(form).getByRole('textbox', { name: 'Nota (opcional)' }), 'A medias');
    await user.keyboard('{Escape}');
    // The draft stays: the form is still there with the note.
    const kept = screen.getByRole('form', { name: 'Marcar como hecho' });
    expect((within(kept).getByRole('textbox', { name: 'Nota (opcional)' }) as HTMLTextAreaElement).value).toBe('A medias');
    await user.clear(within(kept).getByRole('textbox', { name: 'Nota (opcional)' }));
    // An empty close form goes back to the detail.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('form', { name: 'Marcar como hecho' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Revisar factura' })).toBeTruthy();
    // The detail goes back to the list.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Revisar factura' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Ver detalle/ })).toBeTruthy();
    // Only the list closes the tray.
    await user.keyboard('{Escape}');
    expect(trayOpen()).toBe(false);
  });

  it('Escape in «Nuevo pendiente» with text goes back to the list and keeps the draft', async () => {
    const { user } = setup({}, { ...base, canAttach: true });
    await openForm(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Qué hay que hacer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nuevo pendiente' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Nuevo pendiente' }));
    expect((screen.getByRole('textbox', { name: 'Qué hay que hacer' }) as HTMLTextAreaElement).value).toBe('Revisar factura');
  });

  it('Escape in an empty «Nuevo pendiente» closes the tray', async () => {
    const { user } = setup({}, { ...base, canAttach: true });
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Nuevo pendiente' }));
    await screen.findByRole('option', { name: /Persona Dos/ });
    // The first Escape closes the open people list (as in 2.11), the next one the tray.
    await user.keyboard('{Escape}');
    expect(trayOpen()).toBe(true);
    await user.keyboard('{Escape}');
    expect(trayOpen()).toBe(false);
  });

  it('without canAttach, Escape in a typed form closes the tray as in 2.11', async () => {
    const { user } = setup();
    await openForm(user);
    await user.keyboard('{Escape}');
    expect(trayOpen()).toBe(false);
    // The draft is still kept, as in 2.11.
    await user.click(trigger());
    expect((screen.getByRole('textbox', { name: 'Qué hay que hacer' }) as HTMLTextAreaElement).value).toBe('Revisar factura');
  });
});
