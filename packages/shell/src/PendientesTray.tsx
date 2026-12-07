import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ListTodo, Plus } from 'lucide-react';
import type {
  StaffLocale,
  StaffPendientesState,
  StaffPendingCreateInput,
  StaffPendingCreateResult,
  StaffPendingItem,
  StaffPendingPerson,
  StaffShellMutation,
} from './StaffShellContext';
import {
  EMPTY_PENDIENTE_DRAFT,
  PendienteCreateForm,
  cleanPendingPeople,
  type PendienteDraft,
  type PendienteFormLabels,
  type PendingPeopleState,
} from './PendienteCreateForm';
import { formatPendingCount, isSafePendienteHref, pendingTone } from './pendientes';
import { useDismiss } from './useDismiss';

export interface PendientesTrayLabels extends PendienteFormLabels {
  /** Botón del encabezado que abre el formulario. */
  create: string;
  /** Título del formulario. */
  formTitle: string;
  /** Regresa del formulario a la lista. */
  back: string;
  /** «Listo: quedó para Ana López.» */
  created: (name: string) => string;
  /** Error genérico al crear (excepción o rechazo sin texto). */
  createError: string;
  trigger: string;
  title: string;
  mine: string;
  team: string;
  empty: string;
  loading: string;
  /** Enlace del encabezado. */
  viewAll: string;
  /** Enlace del pie. */
  openHome: string;
  /** Botón de una fila. */
  open: string;
  claim: string;
  claiming: string;
  claimError: string;
  /** «De Finanzas, sin tomar». */
  teamNamed: (team: string) => string;
  /** «y 3 más». */
  more: (count: number) => string;
}

export interface PendientesTrayProps {
  pendientes: StaffPendientesState;
  locale?: StaffLocale;
  /** Se llama una vez cada vez que se abre la bandeja. */
  onOpen?: () => StaffShellMutation;
  /** «Lo tomo»: toma un pendiente del equipo. Sin él, las filas del equipo sólo tienen «Abrir». */
  onClaim?: (id: string) => Promise<void>;
  /** Se llama tras tomar bien un pendiente, para pedir los datos otra vez. */
  onClaimed?: () => StaffShellMutation;
  /**
   * Personas para «Nuevo pendiente». Se llama una vez, al abrir el formulario
   * por primera vez; la lista se guarda mientras la bandeja está montada.
   */
  onLoadPeople?: () => Promise<StaffPendingPerson[]>;
  /**
   * Crea un pendiente manual. El botón «Nuevo pendiente» sólo aparece con
   * `pendientes.canCreate === true`, `onLoadPeople` y `onCreate`.
   */
  onCreate?: (input: StaffPendingCreateInput) => Promise<StaffPendingCreateResult>;
  /** Se llama tras crear bien un pendiente, para pedir los datos otra vez. */
  onCreated?: () => StaffShellMutation;
  labels?: Partial<PendientesTrayLabels>;
  className?: string;
}

const MESSAGES: Record<StaffLocale, PendientesTrayLabels> = {
  es: {
    trigger: 'Pendientes',
    title: 'Pendientes',
    mine: 'Te toca',
    team: 'De tu equipo, sin tomar',
    empty: 'No tienes pendientes.',
    loading: 'Cargando pendientes…',
    viewAll: 'Ver todos en Inicio',
    openHome: 'Abrir Inicio',
    open: 'Abrir',
    claim: 'Lo tomo',
    claiming: 'Tomando…',
    claimError: 'No se pudo tomar. Intenta otra vez.',
    teamNamed: (name) => `De ${name}, sin tomar`,
    more: (count) => `y ${count} más`,
    create: 'Nuevo pendiente',
    formTitle: 'Nuevo pendiente',
    back: 'Volver',
    assignee: 'Para quién',
    assigneePlaceholder: 'Buscar persona…',
    peopleLoading: 'Cargando personas…',
    peopleError: 'No pudimos cargar la lista de personas.',
    retry: 'Reintentar',
    peopleEmpty: 'No encontramos a esa persona.',
    peopleNone: 'No hay personas disponibles.',
    clearAssignee: (name) => `Quitar a ${name}`,
    task: 'Qué hay que hacer',
    taskPlaceholder: 'Confirmar la tarifa de la ruta 12 con la flota',
    charCount: (count, max) => `${count}/${max}`,
    urgency: 'Urgencia',
    urgencyAlta: 'Alta',
    urgencyNormal: 'Normal',
    urgencyBaja: 'Baja',
    submit: 'Crear pendiente',
    submitting: 'Creando…',
    created: (name) => `Listo: quedó para ${name}.`,
    createError: 'No pudimos crear el pendiente. Intenta de nuevo.',
  },
  en: {
    trigger: 'To-dos',
    title: 'To-dos',
    mine: 'Yours',
    team: 'Your team, not taken',
    empty: 'Nothing to do.',
    loading: 'Loading to-dos…',
    viewAll: 'See all on Home',
    openHome: 'Open Home',
    open: 'Open',
    claim: 'Take it',
    claiming: 'Taking…',
    claimError: 'Could not take it. Try again.',
    teamNamed: (name) => `${name}, not taken`,
    more: (count) => `and ${count} more`,
    create: 'New to-do',
    formTitle: 'New to-do',
    back: 'Back',
    assignee: 'For whom',
    assigneePlaceholder: 'Search for a person…',
    peopleLoading: 'Loading people…',
    peopleError: 'We could not load the list of people.',
    retry: 'Try again',
    peopleEmpty: 'We could not find that person.',
    peopleNone: 'No people available.',
    clearAssignee: (name) => `Remove ${name}`,
    task: 'What needs to be done',
    taskPlaceholder: 'Confirm the route 12 rate with the fleet',
    charCount: (count, max) => `${count}/${max}`,
    urgency: 'Urgency',
    urgencyAlta: 'High',
    urgencyNormal: 'Normal',
    urgencyBaja: 'Low',
    submit: 'Create to-do',
    submitting: 'Creating…',
    created: (name) => `Done: assigned to ${name}.`,
    createError: 'We could not create the to-do. Try again.',
  },
};

/**
 * Bandeja de pendientes junto a la campana. La campana informa; esto es lo que
 * la persona debe hacer o aprobar. El shell no pide nada: el anfitrión pasa
 * los datos.
 */
export function PendientesTray({
  pendientes,
  locale = 'es',
  onOpen,
  onClaim,
  onClaimed,
  onLoadPeople,
  onCreate,
  onCreated,
  labels: labelOverrides,
  className,
}: PendientesTrayProps) {
  const labels = { ...MESSAGES[locale], ...labelOverrides };
  const { mine, team, items, href, loading, teamLabel } = pendientes;
  const total = mine + team;
  const safeHref = isSafePendienteHref(href) ? href : undefined;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLElement>(null);
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrapperRef, open, close, triggerRef);

  useEffect(() => {
    if (open) popoverRef.current?.focus();
  }, [open]);

  // Igual que la campana: `onOpen` sólo en el flanco false → true.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) onOpen?.();
    wasOpen.current = open;
  }, [open, onOpen]);

  // «Nuevo pendiente»: the draft and the view live here, so closing the
  // popover (which unmounts it) keeps both.
  const canCreate = pendientes.canCreate === true && onLoadPeople !== undefined && onCreate !== undefined;
  const [view, setView] = useState<'list' | 'form'>('list');
  const showForm = canCreate && view === 'form';
  const [draft, setDraft] = useState<PendienteDraft>(EMPTY_PENDIENTE_DRAFT);
  const [people, setPeople] = useState<PendingPeopleState>({ status: 'idle', list: [] });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [focusSubmitKey, setFocusSubmitKey] = useState(0);
  const createRef = useRef<HTMLButtonElement>(null);
  const confirmationRef = useRef<HTMLParagraphElement>(null);
  const pendingFocus = useRef<'create' | 'confirmation' | 'form' | null>(null);
  const peopleLoading = useRef(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) setConfirmation(null);
  }, [open]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || !open) return;
    pendingFocus.current = null;
    if (target === 'create') createRef.current?.focus();
    else if (target === 'confirmation') confirmationRef.current?.focus();
    else popoverRef.current?.querySelector<HTMLElement>('[data-first-field]')?.focus();
  });

  const loadPeople = useCallback(() => {
    if (!onLoadPeople || peopleLoading.current) return;
    peopleLoading.current = true;
    setPeople((prev) => ({ ...prev, status: 'loading' }));
    let request: Promise<StaffPendingPerson[]>;
    try {
      request = Promise.resolve(onLoadPeople());
    } catch (error) {
      request = Promise.reject(error);
    }
    request.then(
      (list) => {
        peopleLoading.current = false;
        setPeople({ status: 'ready', list: cleanPendingPeople(list) });
      },
      () => {
        peopleLoading.current = false;
        setPeople({ status: 'error', list: [] });
      },
    );
  }, [onLoadPeople]);

  const openForm = () => {
    setConfirmation(null);
    setView('form');
    pendingFocus.current = 'form';
    if (people.status === 'idle' || people.status === 'error') loadPeople();
  };

  const backToList = () => {
    setView('list');
    pendingFocus.current = 'create';
  };

  const editDraft = (update: Partial<PendienteDraft>) => {
    setDraft((prev) => ({ ...prev, ...update }));
    setFormError(null);
  };

  const submitPendiente = async () => {
    const person = draft.person;
    const title = draft.title.trim();
    if (!onCreate || submittingRef.current || !person || title === '') return;
    submittingRef.current = true;
    setSubmitting(true);
    setFormError(null);
    let result: StaffPendingCreateResult | undefined;
    try {
      result = await onCreate({ assigneeId: person.id, title, urgency: draft.urgency });
    } catch {
      result = undefined;
    }
    submittingRef.current = false;
    setSubmitting(false);
    const message = typeof result?.message === 'string' ? result.message.trim() : '';
    if (result?.ok === true) {
      setConfirmation(message ? `${labels.created(person.name)} ${message}` : labels.created(person.name));
      setDraft(EMPTY_PENDIENTE_DRAFT);
      setView('list');
      pendingFocus.current = 'confirmation';
      void onCreated?.();
    } else {
      setFormError(message || labels.createError);
      setFocusSubmitKey((key) => key + 1);
    }
  };

  const tone = pendingTone({ mine, team });
  const triggerLabel = `${labels.trigger}: ${total}`;

  const [claims, setClaims] = useState<Record<string, 'pending' | 'error'>>({});
  const claiming = useRef(new Set<string>());
  const claim = async (id: string) => {
    if (!onClaim || claiming.current.has(id)) return;
    claiming.current.add(id);
    setClaims((prev) => ({ ...prev, [id]: 'pending' }));
    let ok = false;
    try {
      await onClaim(id);
      ok = true;
    } catch {
      setClaims((prev) => ({ ...prev, [id]: 'error' }));
    } finally {
      claiming.current.delete(id);
    }
    if (ok) {
      setClaims((prev) => {
        const rest = { ...prev };
        delete rest[id];
        return rest;
      });
      void onClaimed?.();
    }
  };

  // The first row with a button gets the primary one; the rest are outlined.
  const hasButton = (item: StaffPendingItem) =>
    (item.bucket === 'team' && onClaim !== undefined) || isSafePendienteHref(item.href);
  const listedByBucket = (bucket: 'mine' | 'team') =>
    mine + team > 0 ? items.filter((item) => item.bucket === bucket) : [];
  const primaryId = [
    ...(mine > 0 ? listedByBucket('mine') : []),
    ...(team > 0 ? listedByBucket('team') : []),
  ].find(hasButton)?.id;

  const renderItem = (item: StaffPendingItem) => {
    const meta = [item.queue, item.subtitle, item.ageLabel]
      .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
      .join(' · ');
    const state = claims[item.id];
    const variant = item.id === primaryId ? 'primary' : 'outline';
    let action: ReactNode = null;
    if (item.bucket === 'team' && onClaim) {
      action = (
        <button
          type="button"
          className="pr-pendientes__action"
          data-variant={variant}
          disabled={state === 'pending'}
          aria-label={`${state === 'pending' ? labels.claiming : labels.claim}: ${item.title}`}
          onClick={() => void claim(item.id)}
        >
          {state === 'pending' ? labels.claiming : labels.claim}
        </button>
      );
    } else if (isSafePendienteHref(item.href)) {
      action = (
        <a
          className="pr-pendientes__action"
          data-variant={variant}
          href={item.href}
          aria-label={`${labels.open}: ${item.title}`}
          onClick={close}
        >
          {labels.open}
        </a>
      );
    }
    return (
      <div key={item.id} className="pr-pendientes__row" data-bucket={item.bucket}>
        <span className="pr-pendientes__copy">
          <span className="pr-pendientes__title">
            {item.verb} · {item.title}
          </span>
          {meta && <span className="pr-pendientes__meta">{meta}</span>}
          {state === 'error' && (
            <span className="pr-pendientes__error" role="alert">
              {labels.claimError}
            </span>
          )}
        </span>
        {action}
      </div>
    );
  };

  const renderSection = (bucket: 'mine' | 'team', count: number) => {
    if (count <= 0) return null;
    const listed = items.filter((item) => item.bucket === bucket);
    const rest = count - listed.length;
    const heading =
      bucket === 'mine'
        ? labels.mine
        : teamLabel
          ? labels.teamNamed(teamLabel)
          : labels.team;
    return (
      <section
        className="pr-pendientes__section"
        data-bucket={bucket}
      >
        <h3 className="pr-pendientes__heading">
          {heading} · {count}
        </h3>
        {listed.map(renderItem)}
        {rest > 0 && safeHref && (
          <a className="pr-pendientes__more" href={safeHref} onClick={close}>
            {labels.more(rest)}
          </a>
        )}
      </section>
    );
  };

  const formView = (
    <>
      <div className="pr-notifications__header pr-pendientes__formhead">
        <button
          type="button"
          className="pr-pendientes__back"
          aria-label={labels.back}
          title={labels.back}
          disabled={submitting}
          onClick={backToList}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2>{labels.formTitle}</h2>
      </div>
      <PendienteCreateForm
        labels={labels}
        draft={draft}
        onDraftChange={editDraft}
        people={people}
        onRetryPeople={loadPeople}
        submitting={submitting}
        error={formError}
        onSubmit={() => void submitPendiente()}
        focusSubmitKey={focusSubmitKey}
      />
    </>
  );

  const listView = (
    <>
      <div className="pr-notifications__header">
        <h2>{labels.title}</h2>
        {canCreate ? (
          <button
            ref={createRef}
            type="button"
            className="pr-pendientes__create"
            onClick={openForm}
          >
            <Plus size={16} aria-hidden />
            {labels.create}
          </button>
        ) : (
          safeHref && (
            <a className="pr-pendientes__viewall" href={safeHref} onClick={close}>
              {labels.viewAll}
            </a>
          )
        )}
      </div>

      <div className="pr-notifications__list">
        {confirmation ? (
          <p
            ref={confirmationRef}
            className="pr-pendientes__notice"
            role="status"
            tabIndex={-1}
          >
            <Check size={16} aria-hidden />
            <span>{confirmation}</span>
          </p>
        ) : null}
        {loading && items.length === 0 ? (
          <p className="pr-notifications__empty" role="status">
            {labels.loading}
          </p>
        ) : total === 0 ? (
          <p className="pr-notifications__empty">{labels.empty}</p>
        ) : (
          <>
            {renderSection('mine', mine)}
            {renderSection('team', team)}
          </>
        )}
      </div>

      {safeHref && (
        // With «Nuevo pendiente» in the header, «Ver todos en Inicio» moves here
        // and replaces «Abrir Inicio»: both went to the same place.
        <a className="pr-notifications__footer" href={safeHref} onClick={close}>
          {canCreate ? labels.viewAll : labels.openHome}
        </a>
      )}
    </>
  );

  return (
    <div
      ref={wrapperRef}
      className={`pr-notifications pr-pendientes${className ? ` ${className}` : ''}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className="pr-iconbtn"
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((value) => !value)}
      >
        <ListTodo size={18} aria-hidden />
        {total > 0 && (
          <span className="pr-badge-dot" data-tone={tone} aria-hidden>
            {formatPendingCount(total)}
          </span>
        )}
      </button>

      {open && (
        <section
          ref={popoverRef}
          id={popoverId}
          className="pr-notifications__popover"
          role="dialog"
          aria-label={labels.title}
          tabIndex={-1}
        >
          {showForm ? formView : listView}
        </section>
      )}
    </div>
  );
}
