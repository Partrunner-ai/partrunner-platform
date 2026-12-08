import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GlobalHeader } from './GlobalHeader';
import { cleanPendingPeople, cutPendienteTitle, matchPendingPeople } from './PendienteCreateForm';
import {
  StaffShellProvider,
  type StaffPendientesState,
  type StaffShellContextValue,
} from './StaffShellContext';

const pendientes: StaffPendientesState = {
  mine: 2,
  team: 3,
  href: 'https://nexus.partrunner.ai/#pendientes',
  items: [
    {
      id: 'a',
      bucket: 'mine',
      verb: 'Aprobar',
      queue: 'Tarifas pactadas',
      title: 'Tarifa de Flota Norte',
      subtitle: 'Ruta CDMX',
      ageLabel: 'hace 3 h',
      href: 'https://nexus.partrunner.ai/tarifas/1',
    },
    { id: 'b', bucket: 'team', verb: 'Decidir', queue: 'Altas', title: 'Alta de unidad' },
  ],
};

const context = (overrides: Partial<StaffShellContextValue> = {}): StaffShellContextValue => ({
  user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com' },
  profileHref: 'https://nexus.partrunner.ai/profile',
  preferences: { locale: 'es', theme: 'system' },
  notifications: { unreadCount: 0, href: 'https://nexus.partrunner.ai/n', items: [] },
  setLocale: vi.fn(),
  setTheme: vi.fn(),
  ...overrides,
});

function renderHeader(value: StaffShellContextValue) {
  return render(
    <StaffShellProvider value={value}>
      <GlobalHeader currentSub="sales" />
    </StaffShellProvider>,
  );
}

const trigger = () => screen.getByRole('button', { name: /^Pendientes/ });

describe('PendientesTray', () => {
  it('is hidden without `pendientes`', () => {
    renderHeader(context());
    expect(screen.queryByRole('button', { name: /^Pendientes/ })).toBeNull();
  });

  it('sits right before the bell', () => {
    renderHeader(context({ pendientes }));
    const buttons = screen.getAllByRole('button');
    const tray = buttons.indexOf(trigger());
    const bell = buttons.indexOf(screen.getByRole('button', { name: /^Notificaciones/ }));
    expect(tray).toBe(bell - 1);
  });

  it('shows the total and caps it at 99+', () => {
    const { unmount } = renderHeader(context({ pendientes }));
    expect(trigger().getAttribute('aria-label')).toBe('Pendientes: 5');
    expect(trigger().querySelector('.pr-badge-dot')!.textContent).toBe('5');
    unmount();

    renderHeader(context({ pendientes: { ...pendientes, mine: 90, team: 30 } }));
    expect(trigger().querySelector('.pr-badge-dot')!.textContent).toBe('99+');
  });

  it('uses the mine tone when something is assigned, team when only team', () => {
    const { unmount } = renderHeader(context({ pendientes }));
    expect(trigger().querySelector('.pr-badge-dot')!.getAttribute('data-tone')).toBe('mine');
    unmount();

    renderHeader(context({ pendientes: { ...pendientes, mine: 0, team: 3 } }));
    expect(trigger().querySelector('.pr-badge-dot')!.getAttribute('data-tone')).toBe('team');
  });

  it('has no badge when there is nothing to do', () => {
    renderHeader(context({ pendientes: { ...pendientes, mine: 0, team: 0, items: [] } }));
    expect(trigger().querySelector('.pr-badge-dot')).toBeNull();
  });

  it('lists the sections with counts, rows and «y N más»', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes }));
    await user.click(trigger());

    const dialog = screen.getByRole('dialog', { name: 'Pendientes' });
    const headings = Array.from(dialog.querySelectorAll('.pr-pendientes__heading')).map(
      (node) => node.textContent,
    );
    expect(headings).toEqual(['Te toca · 2', 'De tu equipo, sin tomar · 3']);
    const row = dialog.querySelector('.pr-pendientes__row[data-bucket="mine"]')!;
    expect(row.querySelector('.pr-pendientes__title')!.textContent).toBe(
      'Aprobar · Tarifa de Flota Norte',
    );
    expect(row.querySelector('.pr-pendientes__meta')!.textContent).toBe(
      'Tarifas pactadas · Ruta CDMX · hace 3 h',
    );
    expect(row.querySelector('a')!.getAttribute('href')).toBe('https://nexus.partrunner.ai/tarifas/1');
    const more = Array.from(dialog.querySelectorAll('.pr-pendientes__more')).map(
      (node) => node.textContent,
    );
    expect(more).toEqual(['y 1 más', 'y 2 más']);
    const header = dialog.querySelector('.pr-pendientes__viewall')!;
    expect(header.textContent).toBe('Ver todos en Inicio');
    expect(header.getAttribute('href')).toBe(pendientes.href);
    const footer = dialog.querySelector('.pr-notifications__footer')!;
    expect(footer.textContent).toBe('Abrir Inicio');
    expect(footer.getAttribute('href')).toBe(pendientes.href);
  });

  it('skips empty parts of the second line', async () => {
    const user = userEvent.setup();
    renderHeader(
      context({
        pendientes: {
          ...pendientes,
          mine: 0,
          items: [{ id: 'z', bucket: 'team', verb: 'Revisar', queue: 'Altas', title: 'X', subtitle: '  ' }],
        },
      }),
    );
    await user.click(trigger());
    expect(screen.getByRole('dialog').querySelector('.pr-pendientes__meta')!.textContent).toBe('Altas');
  });

  it('names the team in the heading when teamLabel is set', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes: { ...pendientes, teamLabel: 'Finanzas' } }));
    await user.click(trigger());
    expect(screen.getByRole('dialog').textContent).toContain('De Finanzas, sin tomar · 3');
  });

  it('gives the first button the primary look and the rest outlined', async () => {
    const user = userEvent.setup();
    const claimPendiente = vi.fn().mockResolvedValue(undefined);
    renderHeader(context({ pendientes, claimPendiente }));
    await user.click(trigger());
    const actions = Array.from(
      screen.getByRole('dialog').querySelectorAll('.pr-pendientes__action'),
    );
    expect(actions.map((node) => node.textContent)).toEqual(['Abrir', 'Lo tomo']);
    expect(actions.map((node) => node.getAttribute('data-variant'))).toEqual(['primary', 'outline']);
  });

  it('team rows say «Abrir» without claimPendiente, and need a safe href', async () => {
    const user = userEvent.setup();
    renderHeader(
      context({
        pendientes: {
          ...pendientes,
          items: [
            pendientes.items[0]!,
            { ...pendientes.items[1]!, href: '/altas/1' },
            { id: 'c', bucket: 'team', verb: 'V', queue: 'Q', title: 'Sin enlace' },
          ],
        },
      }),
    );
    await user.click(trigger());
    const dialog = screen.getByRole('dialog');
    expect(screen.getAllByRole('link', { name: /^Abrir: / })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Lo tomo/ })).toBeNull();
    expect(dialog.querySelectorAll('.pr-pendientes__action')).toHaveLength(2);
  });

  it('claims a team row: busy label, refresh, stays open', async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const claimPendiente = vi.fn(
      () => new Promise<void>((done) => { resolve = done; }),
    );
    const refreshPendientes = vi.fn();
    renderHeader(context({ pendientes, claimPendiente, refreshPendientes }));
    await user.click(trigger());
    refreshPendientes.mockClear();
    await user.click(screen.getByRole('button', { name: 'Lo tomo: Alta de unidad' }));
    expect(claimPendiente).toHaveBeenCalledWith('b');
    const busy = screen.getByRole('button', { name: 'Tomando…: Alta de unidad' }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(busy.textContent).toBe('Tomando…');
    await user.click(busy);
    expect(claimPendiente).toHaveBeenCalledTimes(1);
    resolve();
    await screen.findByRole('button', { name: 'Lo tomo: Alta de unidad' });
    expect(refreshPendientes).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows an inline error when the claim fails and lets the person retry', async () => {
    const user = userEvent.setup();
    const claimPendiente = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
    const refreshPendientes = vi.fn();
    renderHeader(context({ pendientes, claimPendiente, refreshPendientes }));
    await user.click(trigger());
    refreshPendientes.mockClear();
    await user.click(screen.getByRole('button', { name: 'Lo tomo: Alta de unidad' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('No se pudo tomar. Intenta otra vez.');
    expect(refreshPendientes).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: 'Lo tomo: Alta de unidad' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    await user.click(button);
    expect(claimPendiente).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps working with a 2.10.0-style state (no teamLabel, no claimPendiente)', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes }));
    await user.click(trigger());
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('De tu equipo, sin tomar');
    expect(dialog.querySelector('button.pr-pendientes__action')).toBeNull();
  });

  it('hides a section whose count is 0', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes: { ...pendientes, team: 0, items: [pendientes.items[0]!] } }));
    await user.click(trigger());
    expect(screen.getByRole('dialog').querySelector('[data-bucket="team"]')).toBeNull();
  });

  it('shows the empty state', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes: { ...pendientes, mine: 0, team: 0, items: [] } }));
    await user.click(trigger());
    expect(screen.getByRole('dialog').textContent).toContain('No tienes pendientes.');
  });

  it('shows a loading line when it has no items yet', async () => {
    const user = userEvent.setup();
    renderHeader(
      context({ pendientes: { ...pendientes, items: [], loading: true } }),
    );
    await user.click(trigger());
    expect(screen.getByRole('status').textContent).toBe('Cargando pendientes…');
  });

  it('renders no anchor for an unsafe href', async () => {
    const user = userEvent.setup();
    const bad = {
      ...pendientes,
      mine: 1,
      team: 0,
      items: [{ ...pendientes.items[0]!, href: 'javascript:alert(1)' }],
    };
    renderHeader(context({ pendientes: bad }));
    await user.click(trigger());
    const row = screen.getByRole('dialog').querySelector('.pr-pendientes__row[data-bucket="mine"]')!;
    expect(row.tagName).toBe('DIV');
    expect(row.querySelector('a, button')).toBeNull();
  });

  it('renders the footer and «y N más» links only for a safe href', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes: { ...pendientes, href: 'javascript:alert(1)' } }));
    await user.click(trigger());
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('.pr-notifications__footer')).toBeNull();
    expect(dialog.querySelector('.pr-pendientes__more')).toBeNull();
  });

  it('calls refreshPendientes once on open, else refreshNotifications', async () => {
    const user = userEvent.setup();
    const refreshPendientes = vi.fn();
    const refreshNotifications = vi.fn();
    const { unmount } = renderHeader(
      context({ pendientes, refreshPendientes, refreshNotifications }),
    );
    await user.click(trigger());
    expect(refreshPendientes).toHaveBeenCalledTimes(1);
    expect(refreshNotifications).not.toHaveBeenCalled();
    unmount();

    const only = vi.fn();
    renderHeader(context({ pendientes, refreshNotifications: only }));
    await user.click(trigger());
    expect(only).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    renderHeader(context({ pendientes }));
    await user.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Pendientes' })).toBeNull();
  });

  it('speaks English with the English locale', async () => {
    const user = userEvent.setup();
    renderHeader(
      context({ pendientes, preferences: { locale: 'en', theme: 'system' } }),
    );
    const button = screen.getByRole('button', { name: 'To-dos: 5' });
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'To-dos' });
    expect(dialog.textContent).toContain('Yours');
    expect(dialog.textContent).toContain('Your team, not taken');
    expect(dialog.textContent).toContain('and 1 more');
    expect(dialog.textContent).toContain('See all on Home');
    expect(dialog.textContent).toContain('Open Home');
  });
});

describe('PendientesTray «Nuevo pendiente»', () => {
  const people = [
    { id: 'p1', name: 'Ana López', detail: 'ana@partrunner.ai' },
    { id: 'p2', name: 'Bruno Díaz', detail: 'bruno@partrunner.ai' },
    { id: 'p3', name: 'Carla Núñez' },
  ];
  const creatable: StaffPendientesState = { ...pendientes, canCreate: true };

  const setup = (overrides: Partial<StaffShellContextValue> = {}) => {
    const loadPendingPeople = vi.fn().mockResolvedValue(people);
    const createPendiente = vi.fn().mockResolvedValue({ ok: true });
    const value = context({ pendientes: creatable, loadPendingPeople, createPendiente, ...overrides });
    const view = renderHeader(value);
    return { ...view, loadPendingPeople, createPendiente, user: userEvent.setup() };
  };

  const createButton = () => screen.getByRole('button', { name: 'Nuevo pendiente' });
  const search = () => screen.getByRole('combobox', { name: 'Para quién' });
  const task = () => screen.getByRole('textbox', { name: 'Qué hay que hacer' }) as HTMLTextAreaElement;
  const submit = () => screen.getByRole('button', { name: /^(Crear pendiente|Creando…)$/ }) as HTMLButtonElement;

  async function openForm(user: ReturnType<typeof userEvent.setup>) {
    await user.click(trigger());
    await user.click(createButton());
    await screen.findByRole('option', { name: /Ana López/ });
  }

  async function fill(user: ReturnType<typeof userEvent.setup>, query: string, text: string) {
    await user.type(search(), query);
    await user.keyboard('{Enter}');
    await user.type(task(), text);
  }

  it('is hidden without canCreate or without either callback', async () => {
    const user = userEvent.setup();
    const load = vi.fn().mockResolvedValue(people);
    const create = vi.fn().mockResolvedValue({ ok: true });
    const cases: Array<Partial<StaffShellContextValue>> = [
      { pendientes, loadPendingPeople: load, createPendiente: create },
      { pendientes: { ...pendientes, canCreate: false }, loadPendingPeople: load, createPendiente: create },
      { pendientes: creatable, createPendiente: create },
      { pendientes: creatable, loadPendingPeople: load },
    ];
    for (const overrides of cases) {
      const { unmount } = renderHeader(context(overrides));
      await user.click(trigger());
      expect(screen.queryByRole('button', { name: 'Nuevo pendiente' })).toBeNull();
      // The old header link stays where it was.
      expect(screen.getByRole('dialog').querySelector('.pr-pendientes__viewall')).not.toBeNull();
      unmount();
    }
    expect(load).not.toHaveBeenCalled();
  });

  it('shows the button with the list, the empty state and while loading', async () => {
    const user = userEvent.setup();
    const extra = { loadPendingPeople: vi.fn().mockResolvedValue(people), createPendiente: vi.fn() };
    for (const state of [
      creatable,
      { ...creatable, mine: 0, team: 0, items: [] },
      { ...creatable, items: [], loading: true },
    ]) {
      const { unmount } = renderHeader(context({ pendientes: state, ...extra }));
      await user.click(trigger());
      expect(createButton()).toBeTruthy();
      // «Ver todos en Inicio» moves to the footer.
      const footer = screen.getByRole('dialog').querySelector('.pr-notifications__footer')!;
      expect(footer.textContent).toBe('Ver todos en Inicio');
      expect(footer.getAttribute('href')).toBe(pendientes.href);
      unmount();
    }
  });

  it('opens the form, focuses the search and loads people once', async () => {
    const { user, loadPendingPeople } = setup();
    await openForm(user);
    expect(screen.getByRole('heading', { name: 'Nuevo pendiente' })).toBeTruthy();
    expect(document.activeElement).toBe(search());
    expect(search().getAttribute('placeholder')).toBe('Buscar persona…');
    expect(screen.getAllByRole('option')).toHaveLength(3);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.textContent)).toEqual(['Alta', 'Normal', 'Baja']);
    expect(screen.getByRole('radio', { name: 'Normal' }).getAttribute('aria-checked')).toBe('true');
    expect(submit().disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Volver' }));
    expect(document.activeElement).toBe(createButton());
    await user.click(createButton());
    await user.click(screen.getByRole('button', { name: 'Volver' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await user.click(trigger());
    await user.click(createButton());
    expect(loadPendingPeople).toHaveBeenCalledTimes(1);
  });

  it('shows a loading line while people load', async () => {
    let resolve!: (list: typeof people) => void;
    const { user } = setup({
      loadPendingPeople: vi.fn(() => new Promise<typeof people>((done) => { resolve = done; })),
    });
    await user.click(trigger());
    await user.click(createButton());
    expect(screen.getByRole('status').textContent).toBe('Cargando personas…');
    resolve(people);
    await screen.findByRole('option', { name: /Ana López/ });
  });

  it('filters without regard to accents or case, over name and detail', async () => {
    const { user } = setup();
    await openForm(user);
    await user.type(search(), 'nunez');
    expect(screen.getAllByRole('option').map((node) => node.textContent)).toEqual(['CNCarla Núñez']);
    await user.clear(search());
    await user.type(search(), 'BRUNO@');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option').textContent).toContain('Bruno Díaz');
    await user.clear(search());
    await user.type(search(), 'zz');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('No encontramos a esa persona.')).toBeTruthy();
  });

  it('lists every match, not only the first 6', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({ id: `m${index}`, name: `Persona ${index}` }));
    const { user } = setup({ loadPendingPeople: vi.fn().mockResolvedValue(many) });
    await user.click(trigger());
    await user.click(createButton());
    await screen.findAllByRole('option');
    expect(screen.getAllByRole('option')).toHaveLength(60);
    expect(matchPendingPeople(many, '')).toHaveLength(60);
    expect(matchPendingPeople(many, 'persona 5')).toHaveLength(15);
  });

  it('moves the active row with the arrows, wraps, scrolls it into view and Enter picks it', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `m${index}`, name: `Persona ${index}` }));
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    try {
      const { user } = setup({ loadPendingPeople: vi.fn().mockResolvedValue(many) });
      await user.click(trigger());
      await user.click(createButton());
      await screen.findAllByRole('option');
      const options = () => screen.getAllByRole('option');
      await user.keyboard('{ArrowUp}');
      expect(options()[11]!.getAttribute('aria-selected')).toBe('true');
      expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' });
      expect(scrollIntoView.mock.contexts.at(-1)).toBe(options()[11]);
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
      expect(search().getAttribute('aria-activedescendant')).toBe(options()[2]!.id);
      await user.keyboard('{Enter}');
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.getByText('Persona 2')).toBeTruthy();
    } finally {
      delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('keeps the active row valid when a longer query shrinks the list, and says so with no match', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({ id: `m${index}`, name: `Persona ${index}` }));
    const { user } = setup({ loadPendingPeople: vi.fn().mockResolvedValue(many) });
    await user.click(trigger());
    await user.click(createButton());
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
    await user.type(search(), 'persona 59');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option').getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Persona 59')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "Quitar a Persona 59" }));
    await user.type(search(), 'zzz');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('No encontramos a esa persona.')).toBeTruthy();
  });

  it('a move to new coordinates makes a row active; a repeated position does not; click picks', async () => {
    const { user } = setup();
    await openForm(user);
    const rows = () => screen.getAllByRole('option');
    // jsdom has no PointerEvent: a MouseEvent of type `pointermove` carries the coordinates.
    const movePointer = (node: HTMLElement, x: number, y: number) =>
      fireEvent(node, new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
    movePointer(rows()[2]!, 10, 10);
    expect(rows()[0]!.getAttribute('aria-selected')).toBe('true');
    movePointer(rows()[2]!, 12, 10);
    expect(rows()[2]!.getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowUp}');
    expect(rows()[1]!.getAttribute('aria-selected')).toBe('true');
    // Same coordinates again (list scrolled under a resting cursor): the row stays.
    movePointer(rows()[2]!, 12, 10);
    expect(rows()[1]!.getAttribute('aria-selected')).toBe('true');
    await user.click(rows()[2]!);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('Carla Núñez')).toBeTruthy();
  });

  it('chooses a person with the keyboard and can clear the choice', async () => {
    const { user } = setup();
    await openForm(user);
    expect(search().getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[0]!.id);
    await user.keyboard('{ArrowDown}');
    const second = screen.getAllByRole('option')[1]!;
    expect(search().getAttribute('aria-activedescendant')).toBe(second.id);
    expect(second.getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('group', { name: 'Para quién' }).textContent).toContain('Bruno Díaz');
    expect(document.activeElement).toBe(task());

    await user.click(screen.getByRole('button', { name: 'Quitar a Bruno Díaz' }));
    expect(document.activeElement).toBe(search());
  });

  it('closes the people list on the first Escape and the tray on the second', async () => {
    const { user } = setup();
    await openForm(user);
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('caps the text at 140 characters and warns near the limit', async () => {
    const { user } = setup();
    await openForm(user);
    const counter = () => screen.getByRole('dialog').querySelector('.pr-pendientes__counter')!;
    expect(counter().textContent).toBe('0/140');
    await user.click(task());
    await user.paste('x'.repeat(125));
    expect(counter().textContent).toBe('125/140');
    expect(counter().getAttribute('data-near')).toBe('near');
    await user.paste('y'.repeat(30));
    expect(task().value).toHaveLength(140);
    expect(counter().getAttribute('data-near')).toBe('full');
  });

  it('changes the urgency with the arrow keys', async () => {
    const { user } = setup();
    await openForm(user);
    screen.getByRole('radio', { name: 'Normal' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Baja' }).getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Baja' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Alta' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Normal' }).getAttribute('tabindex')).toBe('-1');
  });

  it('sends the exact input once, shows the confirmation and resets the form', async () => {
    let resolve!: (value: { ok: boolean; message?: string }) => void;
    const createPendiente = vi.fn(
      () => new Promise<{ ok: boolean; message?: string }>((done) => { resolve = done; }),
    );
    const refreshPendientes = vi.fn();
    const { user } = setup({ createPendiente, refreshPendientes });
    await openForm(user);
    await fill(user, 'ana', '  Confirmar la tarifa de la ruta 12  ');
    await user.click(screen.getByRole('radio', { name: 'Alta' }));
    expect(submit().disabled).toBe(false);
    refreshPendientes.mockClear();
    await user.click(submit());
    expect(createPendiente).toHaveBeenCalledWith({
      assigneeId: 'p1',
      title: 'Confirmar la tarifa de la ruta 12',
      urgency: 'alta',
    });
    expect(submit().textContent).toBe('Creando…');
    expect(submit().disabled).toBe(true);
    expect(task().closest('fieldset')!.disabled).toBe(true);
    await user.click(submit());
    fireEvent.submit(task().closest('form')!);
    expect(createPendiente).toHaveBeenCalledTimes(1);

    resolve({ ok: true, message: 'Vence mañana a las 12:00.' });
    const status = await screen.findByText('Listo: quedó para Ana López. Vence mañana a las 12:00.');
    expect(status.closest('[role="status"]')).toBeTruthy();
    expect(document.activeElement).toBe(status.closest('[role="status"]'));
    expect(refreshPendientes).toHaveBeenCalledTimes(1);

    await user.click(createButton());
    expect(screen.queryByText(/Listo: quedó/)).toBeNull();
    expect((search() as HTMLInputElement).value).toBe('');
    expect(task().value).toBe('');
    expect(screen.getByRole('radio', { name: 'Normal' }).getAttribute('aria-checked')).toBe('true');
  });

  it('drops the confirmation when the tray closes', async () => {
    const { user } = setup();
    await openForm(user);
    await fill(user, 'carla', 'Revisar factura');
    await user.click(submit());
    await screen.findByText('Listo: quedó para Carla Núñez.');
    fireEvent.keyDown(document, { key: 'Escape' });
    await user.click(trigger());
    expect(screen.queryByText(/Listo: quedó/)).toBeNull();
  });

  it('keeps the draft and shows the host message on a refusal', async () => {
    const createPendiente = vi.fn().mockResolvedValue({ ok: false, message: 'Ana no está en tu equipo.' });
    const { user } = setup({ createPendiente });
    await openForm(user);
    await fill(user, 'ana', 'Llamar a la flota');
    await user.click(submit());
    expect((await screen.findByRole('alert')).textContent).toBe('Ana no está en tu equipo.');
    expect(screen.getByRole('heading', { name: 'Nuevo pendiente' })).toBeTruthy();
    expect(task().value).toBe('Llamar a la flota');
    expect(screen.getByRole('group', { name: 'Para quién' }).textContent).toContain('Ana López');
    expect(submit().disabled).toBe(false);
  });

  it('shows the generic message when the call throws or the refusal has no text', async () => {
    const createPendiente = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ ok: false, message: '  ' });
    const { user } = setup({ createPendiente });
    await openForm(user);
    await fill(user, 'ana', 'Llamar a la flota');
    await user.click(submit());
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No pudimos crear el pendiente. Intenta de nuevo.',
    );
    await user.click(submit());
    await vi.waitFor(() => expect(createPendiente).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No pudimos crear el pendiente. Intenta de nuevo.',
    );
  });

  it('shows a load error and retries', async () => {
    const loadPendingPeople = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(people);
    const { user } = setup({ loadPendingPeople });
    await user.click(trigger());
    await user.click(createButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No pudimos cargar la lista de personas.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(loadPendingPeople).toHaveBeenCalledTimes(2);
    await user.click(search());
    await screen.findByRole('option', { name: /Ana López/ });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the draft and the view across close and reopen', async () => {
    const { user } = setup();
    await openForm(user);
    await fill(user, 'bru', 'Pedir la carta porte');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(trigger());
    expect(screen.getByRole('heading', { name: 'Nuevo pendiente' })).toBeTruthy();
    expect(task().value).toBe('Pedir la carta porte');
    expect(screen.getByRole('group', { name: 'Para quién' }).textContent).toContain('Bruno Díaz');

    // An outside click closes it the same way.
    await user.click(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(trigger());
    expect(task().value).toBe('Pedir la carta porte');
  });

  it('speaks English with the English locale', async () => {
    const createPendiente = vi.fn().mockResolvedValue({ ok: true, message: 'Due tomorrow at 12:00.' });
    const { user } = setup({ createPendiente, preferences: { locale: 'en', theme: 'system' } });
    await user.click(screen.getByRole('button', { name: 'To-dos: 5' }));
    const footer = screen.getByRole('dialog').querySelector('.pr-notifications__footer')!;
    expect(footer.textContent).toBe('See all on Home');
    await user.click(screen.getByRole('button', { name: 'New to-do' }));
    const input = await screen.findByRole('combobox', { name: 'For whom' });
    expect(input.getAttribute('placeholder')).toBe('Search for a person…');
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['High', 'Normal', 'Low']);
    await screen.findByRole('option', { name: /Ana López/ });
    await user.keyboard('{Enter}');
    await user.type(screen.getByRole('textbox', { name: 'What needs to be done' }), 'Call the fleet');
    await user.click(screen.getByRole('button', { name: 'Create to-do' }));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Done: assigned to Ana López. Due tomorrow at 12:00.',
    );
  });
});

describe('PendientesTray «Nuevo pendiente» review points', () => {
  const people = [
    { id: 'p1', name: 'Ana López', detail: 'ana@partrunner.ai' },
    { id: 'p2', name: 'Bruno Díaz' },
  ];
  const creatable: StaffPendientesState = { ...pendientes, canCreate: true };

  const open = async (overrides: Partial<StaffShellContextValue> = {}) => {
    const user = userEvent.setup();
    const createPendiente = vi.fn().mockResolvedValue({ ok: true });
    renderHeader(
      context({
        pendientes: creatable,
        loadPendingPeople: vi.fn().mockResolvedValue(people),
        createPendiente,
        ...overrides,
      }),
    );
    await user.click(screen.getByRole('button', { name: /^(Pendientes|To-dos)/ }));
    await user.click(screen.getByRole('button', { name: /^(Nuevo pendiente|New to-do)$/ }));
    return { user, createPendiente };
  };
  const search = () => screen.getByRole('combobox');
  const task = () => screen.getByRole('textbox', { name: 'Qué hay que hacer' }) as HTMLTextAreaElement;

  it('keeps the old header and footer links on the old contract', async () => {
    const user = userEvent.setup();
    const load = vi.fn().mockResolvedValue(people);
    const create = vi.fn();
    for (const overrides of [
      { pendientes },
      { pendientes: creatable, loadPendingPeople: load },
      { pendientes: creatable, createPendiente: create },
    ] as Array<Partial<StaffShellContextValue>>) {
      const { unmount } = renderHeader(context(overrides));
      await user.click(trigger());
      const dialog = screen.getByRole('dialog');
      expect(dialog.querySelector('.pr-pendientes__viewall')!.textContent).toBe('Ver todos en Inicio');
      expect(dialog.querySelector('.pr-notifications__footer')!.textContent).toBe('Abrir Inicio');
      expect(screen.queryByRole('button', { name: 'Nuevo pendiente' })).toBeNull();
      unmount();
    }
  });

  it('lets Escape close the tray when nothing is shown under the search', async () => {
    await open({ loadPendingPeople: vi.fn().mockResolvedValue([]) });
    await screen.findByText('No hay personas disponibles.');
    expect(document.activeElement).toBe(search());
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lets Escape with the list shown close only the list', async () => {
    await open();
    await screen.findByRole('listbox');
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    // Nothing is shown now, so the next Escape reaches the tray.
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says at once when there is nobody to choose', async () => {
    await open({ loadPendingPeople: vi.fn().mockResolvedValue([]) });
    const hint = await screen.findByRole('status');
    expect(hint.textContent).toBe('No hay personas disponibles.');
    fireEvent.change(search(), { target: { value: 'ana' } });
    expect(screen.getByRole('status').textContent).toBe('No hay personas disponibles.');
    expect(screen.queryByText('No encontramos a esa persona.')).toBeNull();
  });

  it('says it in English too', async () => {
    await open({
      preferences: { locale: 'en', theme: 'system' },
      loadPendingPeople: vi.fn().mockResolvedValue([]),
    });
    expect((await screen.findByRole('status')).textContent).toBe('No people available.');
  });

  it('turns a pasted line break into a space and never splits a surrogate pair', async () => {
    await open();
    await screen.findByRole('listbox');
    fireEvent.change(task(), { target: { value: 'Llamar\r\na la\nflota' } });
    expect(task().value).toBe('Llamar a la flota');
    fireEvent.change(task(), { target: { value: `${'x'.repeat(139)}😀 fin` } });
    expect(task().value).toBe('x'.repeat(139));
  });

  it('does not call onCreate when Enter is pressed on an invalid draft', async () => {
    const { user, createPendiente } = await open();
    await screen.findByRole('listbox');
    // Text but no person.
    await user.type(task(), 'Llamar a la flota{Enter}');
    // Person but blank text.
    await user.click(search());
    await user.click(screen.getByRole('option', { name: /Ana López/ }));
    await user.clear(task());
    await user.type(task(), '   {Enter}');
    fireEvent.submit(task().closest('form')!);
    expect(createPendiente).not.toHaveBeenCalled();
  });
});

describe('cleanPendingPeople', () => {
  it('drops duplicate ids, blank ids and blank names, and trims', () => {
    expect(
      cleanPendingPeople([
        { id: 'a', name: ' Ana ', detail: '  ' },
        { id: 'a', name: 'Ana otra vez' },
        { id: '', name: 'Sin id' },
        { id: 'b', name: '   ' },
        { id: 'c', name: 'Carla', detail: ' c@x.ai ' },
        null,
        'texto',
        { id: 7, name: 'Número' },
      ]),
    ).toEqual([
      { id: 'a', name: 'Ana' },
      { id: 'c', name: 'Carla', detail: 'c@x.ai' },
    ]);
  });

  it('returns an empty list for input that is not an array', () => {
    for (const value of [undefined, null, 'x', 3, { id: 'a', name: 'Ana' }]) {
      expect(cleanPendingPeople(value)).toEqual([]);
    }
  });
});

describe('cutPendienteTitle', () => {
  it('keeps one line of at most 140 code units on a code point boundary', () => {
    expect(cutPendienteTitle('a\rb\r\nc\nd')).toBe('a b c d');
    expect(cutPendienteTitle('y'.repeat(150))).toHaveLength(140);
    expect(cutPendienteTitle(`${'x'.repeat(138)}😀`)).toBe(`${'x'.repeat(138)}😀`);
    expect(cutPendienteTitle(`${'x'.repeat(139)}😀`)).toBe('x'.repeat(139));
  });
});
