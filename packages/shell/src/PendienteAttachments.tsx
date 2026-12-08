import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type SetStateAction,
} from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import type { StaffPendingFileKind, StaffPendingFileUploadResult } from './StaffShellContext';
import {
  PENDIENTE_CREATE_FILES_MAX,
  PENDIENTE_FILE_ACCEPT,
  formatPendienteFileSize,
  pendienteFileProblemMessage,
  pendienteUploadErrorMessage,
  preparePendienteFile,
  type PreparePendienteFileResult,
  type PreparedPendienteFile,
} from './pendienteFiles';

/** Un archivo en el campo «Archivos». Sólo los `ready` se mandan. */
export interface PendienteAttachment {
  /** Llave local, estable mientras vive el borrador. */
  key: string;
  name: string;
  size: number;
  mime: string;
  status: 'preparing' | 'uploading' | 'ready' | 'error';
  /** Id del servidor, con `ready`. */
  id?: string;
  /** Texto para la persona, con `error`. */
  error?: string;
  /** URL local (`blob:`) de la miniatura de una imagen. */
  previewUrl?: string;
}

/** Los ids listos para `fileIds`, en el orden en que se agregaron. */
export function pendienteAttachmentIds(list: readonly PendienteAttachment[]): string[] {
  return list.flatMap((item) => (item.status === 'ready' && item.id ? [item.id] : []));
}

/** Shown when someone tries to send while a file still uploads. */
export const PENDIENTE_UPLOAD_WAIT = 'Espera a que termine de subir el archivo.';

/** Hay algo preparándose o subiendo: el botón de enviar espera. */
export function pendienteAttachmentsBusy(list: readonly PendienteAttachment[]): boolean {
  return list.some((item) => item.status === 'preparing' || item.status === 'uploading');
}

// Files whose prepare or upload is still running. A release marks them, so a
// form that is reset or closed meanwhile gets no preview URL and no upload.
const runningKeys = new Set<string>();
const releasedKeys = new Set<string>();

/** Suelta las miniaturas locales. Llamar al vaciar o descartar un borrador. */
export function releasePendienteAttachments(list: readonly PendienteAttachment[]): void {
  for (const item of list) {
    if (runningKeys.has(item.key)) releasedKeys.add(item.key);
    if (item.previewUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(item.previewUrl);
  }
}

export interface PendienteAttachmentsLabels {
  label: string;
  /** Texto tenue bajo la etiqueta. */
  hint: (max: number) => string;
  add: string;
  /** Sólo en pantallas con puntero fino. */
  dropHint: string;
  preparing: string;
  uploading: string;
  remove: (name: string) => string;
  tooMany: (max: number) => string;
  ready: (name: string) => string;
}

const LABELS: PendienteAttachmentsLabels = {
  label: 'Archivos',
  hint: (max) =>
    max === 1 ? 'Opcional · 1 archivo · JPG, PNG, WebP o PDF' : `Opcional · hasta ${max} · JPG, PNG, WebP o PDF`,
  add: 'Adjuntar archivo',
  dropHint: 'o arrástralo o pégalo aquí',
  preparing: 'Preparando…',
  uploading: 'Subiendo…',
  remove: (name) => `Quitar ${name}`,
  tooMany: (max) => (max === 1 ? 'Sólo puedes adjuntar 1 archivo.' : `Puedes adjuntar hasta ${max} archivos.`),
  ready: (name) => `Archivo listo: ${name}`,
};

export interface PendienteAttachmentsProps {
  value: readonly PendienteAttachment[];
  /** Un `setState` de React: el campo actualiza cada archivo cuando termina de subir. */
  onChange: Dispatch<SetStateAction<PendienteAttachment[]>>;
  upload: (file: PreparedPendienteFile, kind: StaffPendingFileKind) => Promise<StaffPendingFileUploadResult>;
  kind: StaffPendingFileKind;
  /** Por omisión 3. */
  max?: number;
  disabled?: boolean;
  /**
   * También toma «pegar» y «soltar» en el `<form>` que lo contiene, no sólo en
   * la zona. Por omisión `true`.
   */
  captureForm?: boolean;
  labels?: Partial<PendienteAttachmentsLabels>;
  /** Para pruebas. Por omisión `preparePendienteFile`. */
  prepare?: (file: File) => Promise<PreparePendienteFileResult>;
}

let keySeed = 0;
const nextKey = () => `pa-${Date.now().toString(36)}-${(keySeed += 1)}`;

function filesFromTransfer(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (data.files && data.files.length > 0) return Array.from(data.files);
  const out: File[] = [];
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file') {
      const file = item.getAsFile();
      if (file) out.push(file);
    }
  }
  return out;
}

function hasFiles(data: DataTransfer | null): boolean {
  return Array.from(data?.types ?? []).includes('Files');
}

/**
 * Files to take from a paste. A copy from Word or Excel carries a picture and
 * the text: then the text paste wins and no file is taken.
 */
function pastedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (Array.from(data.types ?? []).includes('text/plain')) return [];
  return filesFromTransfer(data);
}

/**
 * Campo «Archivos»: elegir, pegar o arrastrar. Cada archivo se prepara en el
 * navegador (foto a 1600 px, HEIC a JPEG) y se sube en cuanto entra, para que
 * enviar el formulario sea inmediato. Controlado: la lista vive en el padre.
 */
export function PendienteAttachments({
  value,
  onChange,
  upload,
  kind,
  max = PENDIENTE_CREATE_FILES_MAX,
  disabled = false,
  captureForm = true,
  labels: overrides,
  prepare = preparePendienteFile,
}: PendienteAttachmentsProps) {
  const labels = { ...LABELS, ...overrides };
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const hintId = `${baseId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const pendingFocus = useRef<number | 'add' | null>(null);

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  // Keys that are still in the list, updated at once (not on render): two adds in
  // one tick see each other, and a file removed while it prepares is not uploaded.
  const liveKeys = useRef(new Set<string>());
  const seenKeys = useRef(new Set<string>());
  const valueKeys = new Set(value.map((item) => item.key));
  for (const key of valueKeys) {
    seenKeys.current.add(key);
    liveKeys.current.add(key);
  }
  for (const key of Array.from(liveKeys.current)) {
    // Seen before and gone now: the parent removed it (reset, close form closed).
    if (seenKeys.current.has(key) && !valueKeys.has(key)) liveKeys.current.delete(key);
  }

  const update = useCallback(
    (key: string, patch: Partial<PendienteAttachment>) => {
      onChange((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
    },
    [onChange],
  );

  const run = useCallback(
    async (key: string, file: File) => {
      runningKeys.add(key);
      try {
        const isLive = () => liveKeys.current.has(key) && !releasedKeys.has(key);
        let prepared: PreparePendienteFileResult;
        try {
          prepared = await prepare(file);
        } catch {
          prepared = { ok: false, problem: 'decode' };
        }
        if (!prepared.ok) {
          const error = pendienteFileProblemMessage(prepared.problem, file.name);
          update(key, { status: 'error', error });
          setLive(error);
          return;
        }
        // Removed while it was being prepared: no preview and no upload.
        if (!isLive()) return;
        const ready = prepared.file;
        const previewUrl =
          ready.mime.startsWith('image/') && typeof URL.createObjectURL === 'function'
            ? URL.createObjectURL(ready.blob)
            : undefined;
        update(key, { status: 'uploading', name: ready.name, size: ready.size, mime: ready.mime, previewUrl });
        let result: StaffPendingFileUploadResult;
        try {
          result = await upload(ready, kind);
        } catch {
          result = { ok: false };
        }
        if (!isLive()) {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          return;
        }
        if (result.ok) {
          update(key, { status: 'ready', id: result.file.id });
          setLive(labels.ready(ready.name));
        } else {
          const error = result.message?.trim() || pendienteUploadErrorMessage(0);
          update(key, { status: 'error', error });
          setLive(`${ready.name}: ${error}`);
        }
      } finally {
        runningKeys.delete(key);
        releasedKeys.delete(key);
      }
    },
    // `labels.ready` is a plain function from props or the defaults.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prepare, upload, kind, update],
  );

  const addFiles = useCallback(
    (files: readonly File[]) => {
      if (disabledRef.current || files.length === 0) return;
      const room = Math.max(0, max - liveKeys.current.size);
      const taken = files.slice(0, room);
      setNotice(files.length > room ? labels.tooMany(max) : null);
      if (taken.length === 0) return;
      const entries = taken.map((file) => ({
        file,
        entry: {
          key: nextKey(),
          name: file.name || 'archivo',
          size: file.size,
          mime: file.type,
          status: 'preparing' as const,
        },
      }));
      for (const { entry } of entries) liveKeys.current.add(entry.key);
      onChange((prev) => [...prev, ...entries.map(({ entry }) => entry)]);
      for (const { file, entry } of entries) void run(entry.key, file);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [max, onChange, run],
  );

  const remove = (index: number) => {
    const item = value[index];
    if (!item) return;
    // Always: a run that is still preparing may belong to an earlier mount.
    releasePendienteAttachments([item]);
    liveKeys.current.delete(item.key);
    setNotice(null);
    // Focus the next remove button, or the add button when the list empties.
    pendingFocus.current = value.length > 1 ? Math.min(index, value.length - 2) : 'add';
    onChange((prev) => prev.filter((entry) => entry.key !== item.key));
  };

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === 'add') addRef.current?.focus();
    else listRef.current?.querySelectorAll<HTMLButtonElement>('[data-remove]')[target]?.focus();
  });

  // Paste and drop anywhere in the form: a screenshot pasted into «Detalle» lands here.
  useEffect(() => {
    if (!captureForm) return;
    const form = zoneRef.current?.closest('form');
    if (!form) return;
    const onPaste = (event: ClipboardEvent) => {
      const files = pastedFiles(event.clipboardData);
      if (files.length === 0) return;
      event.preventDefault();
      addFiles(files);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget instanceof Node && form.contains(event.relatedTarget)) return;
      setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      setDragging(false);
      addFiles(filesFromTransfer(event.dataTransfer));
    };
    form.addEventListener('paste', onPaste);
    form.addEventListener('dragover', onDragOver);
    form.addEventListener('dragleave', onDragLeave);
    form.addEventListener('drop', onDrop);
    return () => {
      form.removeEventListener('paste', onPaste);
      form.removeEventListener('dragover', onDragOver);
      form.removeEventListener('dragleave', onDragLeave);
      form.removeEventListener('drop', onDrop);
    };
  }, [captureForm, addFiles]);

  // Without a form the zone itself takes the drop.
  const zoneDrop = captureForm
    ? {}
    : {
        onDragOver: (event: ReactDragEvent<HTMLDivElement>) => {
          if (!hasFiles(event.dataTransfer)) return;
          event.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: (event: ReactDragEvent<HTMLDivElement>) => {
          event.preventDefault();
          setDragging(false);
          addFiles(filesFromTransfer(event.dataTransfer));
        },
        onPaste: (event: ReactClipboardEvent<HTMLDivElement>) => {
          const files = pastedFiles(event.clipboardData);
          if (files.length === 0) return;
          event.preventDefault();
          addFiles(files);
        },
      };

  const full = value.length >= max;

  return (
    <div
      ref={zoneRef}
      className="pr-pendientes__field pr-attach"
      role="group"
      aria-labelledby={labelId}
      aria-describedby={hintId}
      data-dragging={dragging ? 'true' : undefined}
      {...zoneDrop}
    >
      <div className="pr-attach__head">
        <span className="pr-pendientes__label" id={labelId}>
          {labels.label}
        </span>
        <span className="pr-attach__hint" id={hintId}>
          {labels.hint(max)}
        </span>
      </div>

      {value.length > 0 ? (
        <ul ref={listRef} className="pr-attach__list">
          {value.map((item, index) => {
            const isImage = item.mime.startsWith('image/');
            const status =
              item.status === 'preparing'
                ? labels.preparing
                : item.status === 'uploading'
                  ? labels.uploading
                  : item.status === 'ready'
                    ? formatPendienteFileSize(item.size)
                    : null;
            return (
              <li key={item.key} className="pr-attach__item" data-status={item.status}>
                <span className="pr-attach__thumb" aria-hidden>
                  {isImage && item.previewUrl ? <img src={item.previewUrl} alt="" /> : <FileText size={16} />}
                  {item.status === 'preparing' || item.status === 'uploading' ? (
                    <span className="pr-attach__spinner" />
                  ) : null}
                </span>
                <span className="pr-attach__copy">
                  <span className="pr-attach__name">{item.name}</span>
                  {item.status === 'error' ? (
                    <span className="pr-attach__error" role="alert">
                      {item.error}
                    </span>
                  ) : (
                    <span className="pr-attach__meta">{status}</span>
                  )}
                </span>
                <button
                  type="button"
                  className="pr-pendientes__clear"
                  data-remove=""
                  aria-label={labels.remove(item.name)}
                  title={labels.remove(item.name)}
                  disabled={disabled}
                  onClick={() => remove(index)}
                >
                  <X size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {!full ? (
        <div className="pr-attach__zone" data-dragging={dragging ? 'true' : undefined}>
          <button
            ref={addRef}
            type="button"
            className="pr-attach__add"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip size={16} aria-hidden />
            {labels.add}
          </button>
          <span className="pr-attach__drop" aria-hidden>
            {labels.dropHint}
          </span>
          <input
            ref={inputRef}
            className="pr-sr-only"
            type="file"
            tabIndex={-1}
            aria-hidden
            accept={PENDIENTE_FILE_ACCEPT}
            multiple={max - value.length > 1}
            disabled={disabled}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              // Reset so picking the same file again still fires `change`.
              event.target.value = '';
              addFiles(files);
            }}
          />
        </div>
      ) : null}

      {notice ? (
        <p className="pr-attach__notice" role="alert">
          {notice}
        </p>
      ) : null}
      <span className="pr-sr-only" aria-live="polite">
        {live}
      </span>
    </div>
  );
}
