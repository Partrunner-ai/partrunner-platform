import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { AlertCircle, Download, ExternalLink, FileText, X } from 'lucide-react';
import type {
  StaffPendienteDetail,
  StaffPendienteFile,
  StaffPendingCloseInput,
  StaffPendingCreateResult,
  StaffPendingFileKind,
  StaffPendingFileUploadResult,
} from './StaffShellContext';
import {
  PendienteAttachments,
  pendienteAttachmentIds,
  pendienteAttachmentsBusy,
  releasePendienteAttachments,
  type PendienteAttachment,
} from './PendienteAttachments';
import { buildPendienteClosePayload, isPendienteClosed } from './pendienteApi';
import { isSafePendienteHref } from './pendientes';
import { PendienteEscapeContext } from './pendienteEscape';
import {
  PENDIENTE_CLOSE_FILES_MAX,
  PENDIENTE_TEXT_MAX,
  formatPendienteFileSize,
  pendienteCloseErrorMessage,
  type PreparedPendienteFile,
} from './pendienteFiles';

export type PendienteCloseAction = 'done' | 'cancel';

export interface PendienteDetailPanelProps {
  /** Id del pendiente o de su item. */
  id: string;
  /**
   * Id del ITEM para cerrar, si `GET [id]` no lo trae (`itemId: null`). En la
   * bandeja es el id de la fila.
   */
  itemId?: string;
  load: (id: string) => Promise<StaffPendienteDetail | null>;
  fileHref: (fileId: string) => string;
  /** «Hecho» y «Cancelar». Sin él, el panel sólo muestra. */
  onClosePendiente?: (input: StaffPendingCloseInput) => Promise<StaffPendingCreateResult>;
  /** Un archivo al marcar «Hecho». Sin él, «Hecho» sólo lleva nota. */
  upload?: (file: PreparedPendienteFile, kind: StaffPendingFileKind) => Promise<StaffPendingFileUploadResult>;
  /** Tras cerrar bien. El anfitrión decide a dónde va la persona. */
  onClosed?: (action: PendienteCloseAction, detail: StaffPendienteDetail) => void;
  /** Hoy; para pruebas. */
  now?: () => Date;
}

const URGENCY: Record<string, string> = { alta: 'Alta', normal: 'Normal', baja: 'Baja' };

function stateInfo(detail: StaffPendienteDetail): { label: string; tone: 'open' | 'done' | 'cancel' } {
  const state = detail.state.toLowerCase();
  if (state.startsWith('cancel')) return { label: 'Cancelado', tone: 'cancel' };
  if (isPendienteClosed(detail)) return { label: 'Hecho', tone: 'done' };
  return { label: 'Abierto', tone: 'open' };
}

const DATE = (() => {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
})();

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return DATE ? DATE.format(date) : date.toLocaleString();
}

function isImage(file: StaffPendienteFile): boolean {
  return file.mime.startsWith('image/');
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; detail: StaffPendienteDetail };

/**
 * Un pendiente manual: qué, para quién, cuándo vence, archivos y, si ya se
 * cerró, la nota. Con `onClosePendiente`, «Hecho» (nota y un archivo) y
 * «Cancelar» (nota). Se carga solo con `load(id)`.
 */
export function PendienteDetailPanel({
  id,
  itemId,
  load,
  fileHref,
  onClosePendiente,
  upload,
  onClosed,
  now = () => new Date(),
}: PendienteDetailPanelProps) {
  const baseId = useId();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<PendienteCloseAction | null>(null);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<PendienteAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<StaffPendienteFile | null>(null);
  const sendingRef = useRef(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const viewerCloseRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<'note' | 'actions' | 'viewer' | 'return' | null>(null);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    let request: Promise<StaffPendienteDetail | null>;
    try {
      request = Promise.resolve(load(id));
    } catch (failure) {
      request = Promise.reject(failure);
    }
    request.then(
      (detail) => {
        if (live) setState(detail ? { status: 'ready', detail } : { status: 'missing' });
      },
      () => {
        if (live) setState({ status: 'error' });
      },
    );
    return () => {
      live = false;
    };
  }, [id, load, attempt]);

  useEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    focusAfter.current = null;
    if (target === 'note') noteRef.current?.focus();
    else if (target === 'viewer') viewerCloseRef.current?.focus();
    else if (target === 'return') returnFocus.current?.focus();
    else actionsRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  });

  // Drop local previews when the panel goes away.
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => releasePendienteAttachments(filesRef.current), []);

  const startClose = (action: PendienteCloseAction) => {
    setMode(action);
    setError(null);
    focusAfter.current = 'note';
  };

  const stopClose = () => {
    releasePendienteAttachments(files);
    setFiles([]);
    setNote('');
    setError(null);
    setMode(null);
    focusAfter.current = 'actions';
  };

  const openViewer = (file: StaffPendienteFile, from: HTMLElement) => {
    returnFocus.current = from;
    setViewer(file);
    focusAfter.current = 'viewer';
  };

  const closeViewer = useCallback(() => {
    setViewer(null);
    focusAfter.current = 'return';
  }, []);

  // Escape from the tray: the picture closes first. An empty close form goes
  // back to the detail; a close form with a note or a file stays, so the
  // draft is not lost. Anything else is the tray's step (back to the list).
  const escapeStep = useContext(PendienteEscapeContext);
  useEffect(() => {
    if (!escapeStep) return;
    escapeStep.current = () => {
      if (viewer) {
        closeViewer();
        return true;
      }
      if (mode) {
        if (note.trim() === '' && files.length === 0) stopClose();
        return true;
      }
      return false;
    };
    return () => {
      escapeStep.current = null;
    };
  });

  const onViewerKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      // Escape closes the picture first, not the whole tray.
      event.stopPropagation();
      event.preventDefault();
      closeViewer();
    }
  };

  if (state.status === 'loading') {
    return (
      <div className="pr-pdetail">
        <p className="pr-notifications__empty" role="status">
          Cargando pendiente…
        </p>
      </div>
    );
  }
  if (state.status === 'missing') {
    return (
      <div className="pr-pdetail">
        <p className="pr-notifications__empty" role="status">
          No encontramos este pendiente, o ya no lo puedes ver.
        </p>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="pr-pdetail">
        <div className="pr-pdetail__body">
          <div className="pr-pendientes__hint" data-tone="error" role="alert">
            <span>No pudimos cargar este pendiente.</span>
            <button type="button" className="pr-pendientes__retry" onClick={() => setAttempt((value) => value + 1)}>
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const detail = state.detail;
  const info = stateInfo(detail);
  const closed = info.tone !== 'open';
  const closeItemId = detail.itemId ?? itemId ?? null;
  const readOnly = detail.readOnly === true;
  const canClose = !readOnly && !closed && onClosePendiente !== undefined && closeItemId !== null;
  const createFiles = detail.files.filter((file) => file.kind !== 'close');
  const closeFiles = detail.files.filter((file) => file.kind === 'close');
  const due = formatDate(detail.dueAt);
  const overdue = !closed && detail.dueAt !== null && new Date(detail.dueAt).getTime() < now().getTime();
  const created = formatDate(detail.createdAt);
  const blocks = detail.blocks ?? [];
  const links = (detail.links ?? []).filter((link) => isSafePendienteHref(link.href));
  const closedAt = formatDate(detail.doneAt);
  const urgency = detail.urgency.toLowerCase();
  const titleId = `${baseId}-title`;
  const noteId = `${baseId}-note`;
  const noteCounterId = `${baseId}-note-count`;
  const busy = pendienteAttachmentsBusy(files);

  const submit = async () => {
    if (!mode || !onClosePendiente || !closeItemId || sendingRef.current || busy) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    let result: StaffPendingCreateResult | undefined;
    try {
      result = await onClosePendiente(
        buildPendienteClosePayload({
          id: closeItemId,
          action: mode,
          note,
          fileIds: mode === 'done' ? pendienteAttachmentIds(files) : [],
        }),
      );
    } catch {
      result = undefined;
    }
    sendingRef.current = false;
    setSending(false);
    if (result?.ok === true) {
      releasePendienteAttachments(files);
      setFiles([]);
      onClosed?.(mode, detail);
      return;
    }
    const message = typeof result?.message === 'string' ? result.message.trim() : '';
    setError(message || pendienteCloseErrorMessage(0));
  };

  const renderFiles = (list: readonly StaffPendienteFile[]) => {
    const images = list.filter(isImage);
    const others = list.filter((file) => !isImage(file));
    return (
      <>
        {images.length > 0 ? (
          <ul className="pr-pdetail__thumbs">
            {images.map((file) => (
              <li key={file.id}>
                <button
                  type="button"
                  className="pr-pdetail__thumb"
                  aria-label={`Ver ${file.name}`}
                  onClick={(event) => openViewer(file, event.currentTarget)}
                >
                  <img src={fileHref(file.id)} alt="" loading="lazy" decoding="async" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {others.length > 0 ? (
          <ul className="pr-pdetail__docs">
            {others.map((file) => (
              <li key={file.id}>
                <a className="pr-pdetail__doc" href={fileHref(file.id)} download={file.name}>
                  <span className="pr-attach__thumb" aria-hidden>
                    <FileText size={16} />
                  </span>
                  <span className="pr-attach__copy">
                    <span className="pr-attach__name">{file.name}</span>
                    <span className="pr-attach__meta">PDF · {formatPendienteFileSize(file.size)}</span>
                  </span>
                  <Download size={16} aria-hidden className="pr-pdetail__doc-icon" />
                  <span className="pr-sr-only">Descargar</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </>
    );
  };

  return (
    <article className="pr-pdetail" aria-labelledby={titleId}>
      <div className="pr-pdetail__body">
        {readOnly ? null : (
          <div className="pr-pdetail__tags">
            <span className="pr-pdetail__state" data-tone={info.tone}>
              {info.label}
            </span>
            <span className="pr-pdetail__urgency" data-urgency={urgency}>
              <span className="pr-pendientes__segment-dot" aria-hidden />
              Urgencia {URGENCY[urgency] ?? detail.urgency}
            </span>
          </div>
        )}
        <h3 className="pr-pdetail__title" id={titleId}>
          {detail.title}
        </h3>
        {detail.detail ? <p className="pr-pdetail__text">{detail.detail}</p> : null}

        {blocks.map((block, index) => (
          <section key={index} className="pr-pdetail__section" aria-label={block.label}>
            <h4 className="pr-pdetail__subhead">{block.label}</h4>
            {block.kind === 'text' ? (
              <p className="pr-pdetail__text">{block.text}</p>
            ) : (
              <>
                <ul className="pr-pdetail__messages">
                  {block.items.map((message) => {
                    const at = formatDate(message.at);
                    return (
                      <li key={message.id} className="pr-pdetail__message">
                        {message.author || at ? (
                          <span className="pr-pdetail__message-meta">
                            {message.author ? <b>{message.author}</b> : null}
                            {message.author && at ? ' · ' : null}
                            {at}
                          </span>
                        ) : null}
                        <p className="pr-pdetail__text">{message.text}</p>
                      </li>
                    );
                  })}
                </ul>
                {block.more ? (
                  <p className="pr-pdetail__more">
                    y {block.more} más en el ticket
                  </p>
                ) : null}
              </>
            )}
          </section>
        ))}

        <dl className="pr-pdetail__facts">
          {detail.createdBy.id !== '' || detail.createdBy.name !== null || !readOnly ? (
            <div>
              <dt>Lo pidió</dt>
              <dd>{detail.createdBy.name ?? '—'}</dd>
            </div>
          ) : null}
          <div>
            <dt>Para</dt>
            <dd>{detail.assignee.name ?? '—'}</dd>
          </div>
          {due ? (
            <div>
              <dt>Vence</dt>
              <dd data-overdue={overdue ? 'true' : undefined}>
                {due}
                {overdue ? ' · vencido' : ''}
              </dd>
            </div>
          ) : null}
          {created ? (
            <div>
              <dt>Creado</dt>
              <dd>{created}</dd>
            </div>
          ) : null}
        </dl>

        {createFiles.length > 0 ? (
          <section className="pr-pdetail__section" aria-label={`Archivos (${createFiles.length})`}>
            <h4 className="pr-pdetail__subhead">Archivos · {createFiles.length}</h4>
            {renderFiles(createFiles)}
          </section>
        ) : null}

        {closed && (detail.closeNote || closeFiles.length > 0 || closedAt) ? (
          <section className="pr-pdetail__closed" data-tone={info.tone} aria-label="Al cerrar">
            <h4 className="pr-pdetail__subhead">
              {info.tone === 'cancel' ? 'Cancelado' : 'Hecho'}
              {closedAt ? ` · ${closedAt}` : ''}
            </h4>
            {detail.closeNote ? <p className="pr-pdetail__text">{detail.closeNote}</p> : null}
            {closeFiles.length > 0 ? renderFiles(closeFiles) : null}
          </section>
        ) : null}

        {mode ? (
          <form
            className="pr-pdetail__close"
            noValidate
            aria-busy={sending || undefined}
            aria-label={mode === 'done' ? 'Marcar como hecho' : 'Cancelar pendiente'}
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <fieldset className="pr-pendientes__fieldset" disabled={sending}>
              <div className="pr-pendientes__field">
                <label className="pr-pendientes__label" htmlFor={noteId}>
                  {mode === 'done' ? 'Nota (opcional)' : 'Motivo (opcional)'}
                </label>
                <textarea
                  ref={noteRef}
                  id={noteId}
                  className="pr-pendientes__textarea"
                  rows={3}
                  maxLength={PENDIENTE_TEXT_MAX}
                  placeholder={mode === 'done' ? 'Qué se hizo, para quien lo pidió' : 'Por qué ya no hace falta'}
                  aria-describedby={noteCounterId}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value.slice(0, PENDIENTE_TEXT_MAX));
                    setError(null);
                  }}
                />
                <span id={noteCounterId} className="pr-pendientes__counter" data-near={note.length >= PENDIENTE_TEXT_MAX ? 'full' : note.length >= 1800 ? 'near' : undefined}>
                  {note.length}/{PENDIENTE_TEXT_MAX}
                </span>
              </div>
              {mode === 'done' && upload ? (
                <PendienteAttachments
                  value={files}
                  onChange={setFiles}
                  upload={upload}
                  kind="close"
                  max={PENDIENTE_CLOSE_FILES_MAX}
                  disabled={sending}
                />
              ) : null}
              {error ? (
                <p className="pr-pendientes__form-error" role="alert">
                  <AlertCircle size={16} aria-hidden />
                  <span>{error}</span>
                </p>
              ) : null}
              <div className="pr-pdetail__buttons">
                <button
                  type="submit"
                  className="pr-pendientes__submit"
                  data-tone={mode === 'cancel' ? 'danger' : undefined}
                  disabled={sending || busy}
                >
                  {sending
                    ? mode === 'done'
                      ? 'Guardando…'
                      : 'Cancelando…'
                    : mode === 'done'
                      ? 'Marcar hecho'
                      : 'Cancelar pendiente'}
                </button>
                <button type="button" className="pr-pendientes__action" onClick={stopClose}>
                  Volver
                </button>
              </div>
            </fieldset>
          </form>
        ) : null}
      </div>

      {canClose && !mode ? (
        <div ref={actionsRef} className="pr-pendientes__form-footer pr-pdetail__buttons">
          <button type="button" className="pr-pendientes__submit" onClick={() => startClose('done')}>
            Hecho
          </button>
          <button type="button" className="pr-pendientes__action" onClick={() => startClose('cancel')}>
            Cancelar pendiente
          </button>
        </div>
      ) : null}

      {links.length > 0 ? (
        <div className="pr-pendientes__form-footer pr-pdetail__buttons pr-pdetail__links">
          {links.map((link, index) => {
            const external = /^https?:\/\//i.test(link.href);
            return (
              <a
                key={`${link.href}-${index}`}
                className={index === 0 ? 'pr-pendientes__submit pr-pdetail__link' : 'pr-pendientes__action pr-pdetail__link'}
                href={link.href}
                {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {link.label}
                {external ? <ExternalLink size={14} aria-hidden /> : null}
              </a>
            );
          })}
        </div>
      ) : null}

      {viewer ? (
        <div
          className="pr-pdetail__viewer"
          role="dialog"
          aria-label={viewer.name}
          onKeyDown={onViewerKey}
        >
          <div className="pr-pdetail__viewer-bar">
            <span className="pr-attach__name">{viewer.name}</span>
            <a className="pr-pendientes__viewall" href={fileHref(viewer.id)} target="_blank" rel="noreferrer">
              Abrir aparte
            </a>
            <button
              ref={viewerCloseRef}
              type="button"
              className="pr-pendientes__clear"
              aria-label="Cerrar imagen"
              title="Cerrar imagen"
              onClick={closeViewer}
            >
              <X size={16} aria-hidden />
            </button>
          </div>
          <img className="pr-pdetail__viewer-img" src={fileHref(viewer.id)} alt={viewer.name} />
        </div>
      ) : null}
    </article>
  );
}
