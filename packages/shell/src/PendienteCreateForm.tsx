import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AlertCircle, Search, X } from 'lucide-react';
import { foldText } from './GoToPalette';
import type {
  StaffPendingFileKind,
  StaffPendingFileUploadResult,
  StaffPendingPerson,
  StaffPendingUrgency,
} from './StaffShellContext';
import {
  PENDIENTE_UPLOAD_WAIT,
  PendienteAttachments,
  pendienteAttachmentsBusy,
  type PendienteAttachment,
} from './PendienteAttachments';
import { PENDIENTE_CREATE_FILES_MAX, PENDIENTE_TEXT_MAX, type PreparedPendienteFile } from './pendienteFiles';

/** Lo más largo que puede ser el texto de un pendiente manual. */
export const PENDIENTE_TITLE_MAX = 140;
/** Desde aquí el contador avisa que se acaba el espacio. */
const TITLE_NEAR_LIMIT = 120;
const URGENCIES: readonly StaffPendingUrgency[] = ['alta', 'normal', 'baja'];

export interface PendienteDraft {
  person: StaffPendingPerson | null;
  query: string;
  title: string;
  urgency: StaffPendingUrgency;
  /** Sólo con `canAttach`. */
  detail: string;
  /** Sólo con `canAttach` y `uploadPendienteFile`. */
  files: PendienteAttachment[];
}

export const EMPTY_PENDIENTE_DRAFT: PendienteDraft = {
  person: null,
  query: '',
  title: '',
  urgency: 'normal',
  detail: '',
  files: [],
};

/** Desde aquí el contador del detalle avisa. */
const DETAIL_NEAR_LIMIT = 1800;

export interface PendingPeopleState {
  status: 'idle' | 'loading' | 'error' | 'ready';
  list: readonly StaffPendingPerson[];
}

export interface PendienteFormLabels {
  assignee: string;
  assigneePlaceholder: string;
  peopleLoading: string;
  peopleError: string;
  retry: string;
  peopleEmpty: string;
  /** The load worked but there is nobody to choose. */
  peopleNone: string;
  clearAssignee: (name: string) => string;
  task: string;
  taskPlaceholder: string;
  charCount: (count: number, max: number) => string;
  urgency: string;
  urgencyAlta: string;
  urgencyNormal: string;
  urgencyBaja: string;
  submit: string;
  submitting: string;
  /** «Detalle», sólo con `canAttach`. */
  detail: string;
  detailOptional: string;
  detailPlaceholder: string;
}

/** «Detalle» y «Archivos» del formulario; sólo con `canAttach`. */
export interface PendienteFormAttach {
  /** Sin él hay «Detalle» pero no «Archivos». */
  upload?: (file: PreparedPendienteFile, kind: StaffPendingFileKind) => Promise<StaffPendingFileUploadResult>;
  /** Un `setState` de la lista de archivos del borrador. */
  onFilesChange: (update: (prev: PendienteAttachment[]) => PendienteAttachment[]) => void;
}

/** Lo que manda el anfitrión, limpio: id y nombre no vacíos, sin ids repetidos. */
export function cleanPendingPeople(value: unknown): StaffPendingPerson[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: StaffPendingPerson[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, name, detail } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || id === '' || seen.has(id)) continue;
    if (typeof name !== 'string' || name.trim() === '') continue;
    seen.add(id);
    const person: StaffPendingPerson = { id, name: name.trim() };
    if (typeof detail === 'string' && detail.trim() !== '') person.detail = detail.trim();
    out.push(person);
  }
  return out;
}

/**
 * Una sola línea de hasta `PENDIENTE_TITLE_MAX` unidades: un salto de línea pegado
 * se vuelve espacio, y el corte no deja media pareja sustituta (un emoji partido).
 */
export function cutPendienteTitle(value: string): string {
  const line = value.replace(/\r\n|\r|\n/g, ' ');
  if (line.length <= PENDIENTE_TITLE_MAX) return line;
  const cut = line.slice(0, PENDIENTE_TITLE_MAX);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/**
 * Sin acentos ni mayúsculas, y cada palabra de la búsqueda debe aparecer.
 * Devuelve todas las coincidencias: la lista del formulario tiene su propio scroll.
 */
export function matchPendingPeople(people: readonly StaffPendingPerson[], query: string): StaffPendingPerson[] {
  const tokens = foldText(query).split(/\s+/).filter(Boolean);
  return people.filter((person) => {
    const haystack = foldText(`${person.name} ${person.detail ?? ''}`);
    return tokens.every((token) => haystack.includes(token));
  });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

export interface PendienteCreateFormProps {
  labels: PendienteFormLabels;
  draft: PendienteDraft;
  onDraftChange: (update: Partial<PendienteDraft>) => void;
  people: PendingPeopleState;
  onRetryPeople: () => void;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
  /** Sube cuando la bandeja pide mover el foco al botón de enviar (tras un rechazo). */
  focusSubmitKey: number;
  /** Ausente = el formulario es el de 2.11 (sin «Detalle» ni «Archivos»). */
  attach?: PendienteFormAttach;
}

/**
 * Cuerpo del formulario «Nuevo pendiente». Controlado: el borrador vive en la
 * bandeja para que sobreviva a cerrar y abrir el popover.
 */
export function PendienteCreateForm({
  labels,
  draft,
  onDraftChange,
  people,
  onRetryPeople,
  submitting,
  error,
  onSubmit,
  focusSubmitKey,
  attach,
}: PendienteCreateFormProps) {
  const baseId = useId();
  const assigneeLabelId = `${baseId}-assignee`;
  const inputId = `${baseId}-search`;
  const listId = `${baseId}-people`;
  const taskId = `${baseId}-task`;
  const counterId = `${baseId}-counter`;
  const urgencyLabelId = `${baseId}-urgency`;
  const detailId = `${baseId}-detail`;
  const detailCounterId = `${baseId}-detail-counter`;
  const optionId = (index: number) => `${baseId}-person-${index}`;

  const inputRef = useRef<HTMLInputElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const taskRef = useRef<HTMLTextAreaElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingFocus = useRef<'input' | 'task' | null>(null);

  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Enter or submit while a file uploads: say why nothing happens.
  const [waitNote, setWaitNote] = useState(false);

  const matches = useMemo(
    () => (people.status === 'ready' ? matchPendingPeople(people.list, draft.query) : []),
    [people, draft.query],
  );
  const safeActive = Math.min(active, Math.max(matches.length - 1, 0));
  const showOptions = listOpen && !draft.person && people.status === 'ready' && matches.length > 0;
  const showNone = !draft.person && people.status === 'ready' && people.list.length === 0;
  const showNoMatch =
    listOpen &&
    !draft.person &&
    people.status === 'ready' &&
    people.list.length > 0 &&
    matches.length === 0 &&
    draft.query.trim() !== '';

  useEffect(() => {
    setActive(0);
  }, [draft.query]);

  useEffect(() => {
    if (!showOptions) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[id='${optionId(safeActive)}']`)
      ?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOptions, safeActive]);

  // Focus moves after the field it targets is on screen.
  useEffect(() => {
    if (pendingFocus.current === 'input') inputRef.current?.focus();
    else if (pendingFocus.current === 'task') taskRef.current?.focus();
    pendingFocus.current = null;
  });

  useEffect(() => {
    if (focusSubmitKey > 0) submitRef.current?.focus();
  }, [focusSubmitKey]);

  // The list scrolls under a resting cursor on ArrowDown and the browser may then send a
  // synthetic move. Only a move to new screen coordinates changes the active row; this does
  // not depend on `movementX/Y`, which is not reliable in every browser.
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const onOptionPointerMove = (event: ReactPointerEvent<HTMLElement>, index: number) => {
    const last = lastPointer.current;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    // First event: no earlier position to compare, so it cannot prove a real move.
    if (!last || (last.x === event.clientX && last.y === event.clientY)) return;
    setActive(index);
  };

  const choose = (person: StaffPendingPerson) => {
    pendingFocus.current = 'task';
    setListOpen(false);
    onDraftChange({ person, query: '' });
  };

  const clearPerson = () => {
    pendingFocus.current = 'input';
    onDraftChange({ person: null });
  };

  const onSearchKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!listOpen) {
        setListOpen(true);
        return;
      }
      if (matches.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((value) => (Math.min(value, matches.length - 1) + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      // Enter picks a person; it never sends a half-filled form.
      event.preventDefault();
      const person = showOptions ? matches[safeActive] : undefined;
      if (person) choose(person);
    } else if (event.key === 'Escape' && (showOptions || showNoMatch)) {
      // Escape closes a visible list first; with nothing shown it closes the tray.
      event.stopPropagation();
      setListOpen(false);
    }
  };

  const trySubmit = () => {
    if (attach && pendienteAttachmentsBusy(draft.files)) {
      setWaitNote(true);
      return;
    }
    setWaitNote(false);
    onSubmit();
  };

  const onTaskKey = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      trySubmit();
    }
  };

  const urgencyName: Record<StaffPendingUrgency, string> = {
    alta: labels.urgencyAlta,
    normal: labels.urgencyNormal,
    baja: labels.urgencyBaja,
  };

  const onUrgencyKey = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % URGENCIES.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + URGENCIES.length) % URGENCIES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = URGENCIES.length - 1;
    if (next < 0) return;
    event.preventDefault();
    onDraftChange({ urgency: URGENCIES[next]! });
    radioRefs.current[next]?.focus();
  };

  const length = draft.title.length;
  const near = length >= PENDIENTE_TITLE_MAX ? 'full' : length >= TITLE_NEAR_LIMIT ? 'near' : undefined;
  const filesBusy = attach ? pendienteAttachmentsBusy(draft.files) : false;
  // The note is for the submit that was refused; a later upload does not bring it back.
  useEffect(() => {
    if (!filesBusy) setWaitNote(false);
  }, [filesBusy]);
  const valid = draft.person !== null && draft.title.trim() !== '' && !filesBusy;
  const detailLength = draft.detail.length;
  const detailNear =
    detailLength >= PENDIENTE_TEXT_MAX ? 'full' : detailLength >= DETAIL_NEAR_LIMIT ? 'near' : undefined;

  return (
    <form
      className="pr-pendientes__form"
      noValidate
      aria-busy={submitting || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        trySubmit();
      }}
    >
      <fieldset className="pr-pendientes__fieldset" disabled={submitting}>
        <div className="pr-pendientes__form-body">
          <div className="pr-pendientes__field">
            {draft.person ? (
              <>
                <span className="pr-pendientes__label" id={assigneeLabelId}>
                  {labels.assignee}
                </span>
                <div className="pr-pendientes__chosen" role="group" aria-labelledby={assigneeLabelId}>
                  <span className="pr-pendientes__avatar" aria-hidden>
                    {initials(draft.person.name)}
                  </span>
                  <span className="pr-pendientes__person">
                    <span className="pr-pendientes__person-name">{draft.person.name}</span>
                    {draft.person.detail ? (
                      <span className="pr-pendientes__person-detail">{draft.person.detail}</span>
                    ) : null}
                  </span>
                  <button
                    ref={clearRef}
                    type="button"
                    className="pr-pendientes__clear"
                    aria-label={labels.clearAssignee(draft.person.name)}
                    title={labels.clearAssignee(draft.person.name)}
                    data-first-field=""
                    onClick={clearPerson}
                  >
                    <X size={16} aria-hidden />
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="pr-pendientes__label" id={assigneeLabelId} htmlFor={inputId}>
                  {labels.assignee}
                </label>
                <div className="pr-pendientes__search" data-open={showOptions || showNoMatch ? 'true' : undefined}>
                  <Search size={16} aria-hidden />
                  <input
                    ref={inputRef}
                    id={inputId}
                    className="pr-pendientes__input"
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showOptions}
                    aria-controls={showOptions ? listId : undefined}
                    aria-activedescendant={showOptions ? optionId(safeActive) : undefined}
                    placeholder={labels.assigneePlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    data-first-field=""
                    value={draft.query}
                    onChange={(event) => {
                      setListOpen(true);
                      onDraftChange({ query: event.target.value });
                    }}
                    onFocus={() => setListOpen(true)}
                    onBlur={() => setListOpen(false)}
                    onKeyDown={onSearchKey}
                  />
                </div>
                {people.status === 'loading' ? (
                  <p className="pr-pendientes__hint" role="status">
                    {labels.peopleLoading}
                  </p>
                ) : people.status === 'error' ? (
                  <div className="pr-pendientes__hint" data-tone="error" role="alert">
                    <span>{labels.peopleError}</span>
                    <button type="button" className="pr-pendientes__retry" onClick={onRetryPeople}>
                      {labels.retry}
                    </button>
                  </div>
                ) : showNone ? (
                  <p className="pr-pendientes__hint" data-tone="empty" role="status">
                    {labels.peopleNone}
                  </p>
                ) : null}
                {showOptions ? (
                  <ul
                    ref={listRef}
                    id={listId}
                    className="pr-pendientes__people"
                    role="listbox"
                    aria-label={labels.assignee}
                  >
                    {matches.map((person, index) => (
                      <li
                        key={person.id}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === safeActive}
                        className="pr-pendientes__option"
                        data-active={index === safeActive ? 'true' : undefined}
                        // Keep focus in the input so the list does not close before the click.
                        onMouseDown={(event) => event.preventDefault()}
                        onPointerMove={(event) => onOptionPointerMove(event, index)}
                        onClick={() => choose(person)}
                      >
                        <span className="pr-pendientes__avatar" aria-hidden>
                          {initials(person.name)}
                        </span>
                        <span className="pr-pendientes__person">
                          <span className="pr-pendientes__person-name">{person.name}</span>
                          {person.detail ? (
                            <span className="pr-pendientes__person-detail">{person.detail}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : showNoMatch ? (
                  <p className="pr-pendientes__hint" data-tone="empty" role="status">
                    {labels.peopleEmpty}
                  </p>
                ) : null}
              </>
            )}
          </div>

          <div className="pr-pendientes__field">
            <label className="pr-pendientes__label" htmlFor={taskId}>
              {labels.task}
            </label>
            <textarea
              ref={taskRef}
              id={taskId}
              className="pr-pendientes__textarea"
              rows={2}
              maxLength={PENDIENTE_TITLE_MAX}
              placeholder={labels.taskPlaceholder}
              aria-describedby={counterId}
              value={draft.title}
              onChange={(event) =>
                onDraftChange({
                  title: cutPendienteTitle(event.target.value),
                })
              }
              onKeyDown={onTaskKey}
            />
            <span id={counterId} className="pr-pendientes__counter" data-near={near}>
              {labels.charCount(length, PENDIENTE_TITLE_MAX)}
            </span>
          </div>

          <div className="pr-pendientes__field">
            <span className="pr-pendientes__label" id={urgencyLabelId}>
              {labels.urgency}
            </span>
            <div className="pr-pendientes__segmented" role="radiogroup" aria-labelledby={urgencyLabelId}>
              {URGENCIES.map((urgency, index) => {
                const checked = draft.urgency === urgency;
                return (
                  <button
                    key={urgency}
                    ref={(node) => {
                      radioRefs.current[index] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    className="pr-pendientes__segment"
                    data-urgency={urgency}
                    onClick={() => onDraftChange({ urgency })}
                    onKeyDown={(event) => onUrgencyKey(event, index)}
                  >
                    <span className="pr-pendientes__segment-dot" aria-hidden />
                    {urgencyName[urgency]}
                  </button>
                );
              })}
            </div>
          </div>

          {attach ? (
            <div className="pr-pendientes__field">
              <label className="pr-pendientes__label" htmlFor={detailId}>
                {labels.detail} <span className="pr-pendientes__optional">{labels.detailOptional}</span>
              </label>
              <textarea
                id={detailId}
                className="pr-pendientes__textarea"
                data-size="detail"
                rows={3}
                maxLength={PENDIENTE_TEXT_MAX}
                placeholder={labels.detailPlaceholder}
                aria-describedby={detailCounterId}
                value={draft.detail}
                onChange={(event) => onDraftChange({ detail: event.target.value.slice(0, PENDIENTE_TEXT_MAX) })}
              />
              <span id={detailCounterId} className="pr-pendientes__counter" data-near={detailNear}>
                {labels.charCount(detailLength, PENDIENTE_TEXT_MAX)}
              </span>
            </div>
          ) : null}

          {attach?.upload ? (
            <PendienteAttachments
              value={draft.files}
              onChange={(update) =>
                attach.onFilesChange(typeof update === 'function' ? update : () => update)
              }
              upload={attach.upload}
              kind="create"
              max={PENDIENTE_CREATE_FILES_MAX}
              disabled={submitting}
            />
          ) : null}

          {attach ? (
            <div role="status">
              {waitNote && filesBusy ? <p className="pr-pendientes__hint">{PENDIENTE_UPLOAD_WAIT}</p> : null}
            </div>
          ) : null}

          {error ? (
            <p className="pr-pendientes__form-error" role="alert">
              <AlertCircle size={16} aria-hidden />
              <span>{error}</span>
            </p>
          ) : null}
        </div>

        <div className="pr-pendientes__form-footer">
          <button
            ref={submitRef}
            type="submit"
            className="pr-pendientes__submit"
            disabled={!valid || submitting}
          >
            {submitting ? labels.submitting : labels.submit}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
