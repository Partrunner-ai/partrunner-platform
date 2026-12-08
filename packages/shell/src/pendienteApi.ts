import type {
  StaffPendienteDetail,
  StaffPendienteFile,
  StaffPendingCloseInput,
  StaffPendingCreateInput,
  StaffPendingCreateResult,
  StaffPendingFileKind,
  StaffPendingFileUploadResult,
} from './StaffShellContext';
import {
  PENDIENTE_CLOSE_FILES_MAX,
  PENDIENTE_CREATE_FILES_MAX,
  PENDIENTE_TEXT_MAX,
  pendienteCloseErrorMessage,
  pendienteUploadErrorMessage,
  type PreparedPendienteFile,
} from './pendienteFiles';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function dim(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function person(value: unknown): { id: string; name: string | null } | null {
  if (!isRecord(value) || !str(value.id)) return null;
  return { id: value.id as string, name: str(value.name)?.trim() ?? null };
}

function normalizeFile(value: unknown): StaffPendienteFile | null {
  if (!isRecord(value)) return null;
  const id = str(value.id);
  const name = str(value.name);
  const mime = str(value.mime);
  if (!id || !name || !mime) return null;
  const size = typeof value.size === 'number' && value.size >= 0 ? value.size : 0;
  return {
    id,
    kind: value.kind === 'close' ? 'close' : 'create',
    name,
    mime: mime.toLowerCase(),
    size,
    width: dim(value.width),
    height: dim(value.height),
  };
}

/**
 * Lee la respuesta de `GET /api/staff-shell/pendientes/[id]`. Algo malformado
 * da `null` (la vista dice que no se pudo cargar); un archivo malo se descarta.
 */
export function normalizePendienteDetail(value: unknown): StaffPendienteDetail | null {
  if (!isRecord(value)) return null;
  const id = str(value.id);
  const title = str(value.title);
  const createdBy = person(value.createdBy);
  const assignee = person(value.assignee);
  if (!id || !title || !createdBy || !assignee) return null;
  const files = Array.isArray(value.files)
    ? value.files.map(normalizeFile).filter((file): file is StaffPendienteFile => file !== null)
    : [];
  return {
    id,
    itemId: str(value.itemId),
    title,
    detail: str(value.detail),
    urgency: str(value.urgency) ?? 'normal',
    dueAt: str(value.dueAt),
    createdAt: str(value.createdAt),
    state: str(value.state) ?? 'open',
    doneAt: str(value.doneAt),
    closeNote: str(value.closeNote),
    createdBy,
    assignee,
    files,
  };
}

/** Hecho o cancelado: lo que muestra la nota al cerrar y quita los botones. */
export function isPendienteClosed(detail: Pick<StaffPendienteDetail, 'state' | 'doneAt'>): boolean {
  const state = detail.state.toLowerCase();
  return state === 'done' || state.startsWith('cancel') || state === 'closed' || detail.doneAt !== null;
}

/**
 * Cuerpo de `POST close`. `id` es el id del ITEM. La nota va recortada y sólo
 * si tiene texto; `fileIds` sólo con «Hecho», a lo sumo 1.
 */
export function buildPendienteClosePayload(input: StaffPendingCloseInput): {
  id: string;
  action: 'done' | 'cancel';
  note?: string;
  fileIds?: string[];
} {
  const payload: { id: string; action: 'done' | 'cancel'; note?: string; fileIds?: string[] } = {
    id: input.id,
    action: input.action,
  };
  const note = input.note?.trim() ?? '';
  if (note !== '') payload.note = note.slice(0, PENDIENTE_TEXT_MAX);
  const fileIds = (input.fileIds ?? []).filter((id) => typeof id === 'string' && id !== '');
  if (input.action === 'done' && fileIds.length > 0) payload.fileIds = fileIds.slice(0, PENDIENTE_CLOSE_FILES_MAX);
  return payload;
}

/** Cuerpo de `POST` (crear). `detail` y `fileIds` sólo si traen algo. */
export function buildPendienteCreatePayload(input: StaffPendingCreateInput): StaffPendingCreateInput {
  const payload: StaffPendingCreateInput = {
    assigneeId: input.assigneeId,
    title: input.title,
    urgency: input.urgency,
  };
  const detail = input.detail?.trim() ?? '';
  if (detail !== '') payload.detail = detail.slice(0, PENDIENTE_TEXT_MAX);
  const fileIds = (input.fileIds ?? []).filter((id) => typeof id === 'string' && id !== '');
  if (fileIds.length > 0) payload.fileIds = fileIds.slice(0, PENDIENTE_CREATE_FILES_MAX);
  return payload;
}

export interface PendientesHttpClientOptions {
  /** `sub` de la app anfitriona; va como `?app=` en las rutas que escriben. */
  app: string;
  /** Por omisión `/api/staff-shell/pendientes` (mismo origen, por el BFF de la app). */
  basePath?: string;
  /** Por omisión el `fetch` global. */
  fetch?: typeof fetch;
}

/** Lo que el cliente HTTP da; se puede pasar tal cual al contexto del shell. */
export interface PendientesHttpClient {
  createPendiente: (input: StaffPendingCreateInput) => Promise<StaffPendingCreateResult>;
  uploadPendienteFile: (file: PreparedPendienteFile, kind: StaffPendingFileKind) => Promise<StaffPendingFileUploadResult>;
  loadPendiente: (id: string) => Promise<StaffPendienteDetail | null>;
  closePendiente: (input: StaffPendingCloseInput) => Promise<StaffPendingCreateResult>;
  pendienteFileHref: (fileId: string) => string;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

const GENERIC_CREATE_ERROR = 'No pudimos crear el pendiente. Intenta de nuevo.';

/**
 * Cliente de las rutas `/api/staff-shell/pendientes` para las apps que no
 * tienen acciones de servidor propias. Mismo origen y la cookie de sesión
 * (`credentials: 'same-origin'`). Nunca lanza por un estado HTTP: regresa el
 * texto en español para la persona. `loadPendiente` lanza sólo por red o 5xx.
 */
export function createPendientesHttpClient(options: PendientesHttpClientOptions): PendientesHttpClient {
  const base = (options.basePath ?? '/api/staff-shell/pendientes').replace(/\/+$/, '');
  const app = encodeURIComponent(options.app);
  // A plain `fetch` call: the package audit refuses dynamic calls through `globalThis`.
  const doFetch: typeof fetch = (input, init) => (options.fetch ? options.fetch(input, init) : fetch(input, init));
  const jsonInit = (body: unknown): RequestInit => ({
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });

  return {
    async createPendiente(input) {
      let response: Response;
      try {
        response = await doFetch(`${base}?app=${app}`, jsonInit(buildPendienteCreatePayload(input)));
      } catch {
        return { ok: false, message: GENERIC_CREATE_ERROR };
      }
      const body = await readJson(response);
      if (response.ok && isRecord(body) && typeof body.ok === 'boolean') {
        const message = str(body.message);
        return message ? { ok: body.ok, message } : { ok: body.ok };
      }
      return { ok: false, message: (isRecord(body) && str(body.error)) || GENERIC_CREATE_ERROR };
    },

    async uploadPendienteFile(file, kind) {
      const form = new FormData();
      form.append('file', file.blob, file.name);
      if (file.width && file.height) {
        form.append('width', String(file.width));
        form.append('height', String(file.height));
      }
      let response: Response;
      try {
        response = await doFetch(`${base}/files?app=${app}&kind=${kind}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          body: form,
        });
      } catch {
        return { ok: false, message: pendienteUploadErrorMessage(0) };
      }
      const body = await readJson(response);
      if (response.status === 201 && isRecord(body) && str(body.id)) {
        return {
          ok: true,
          file: {
            id: body.id as string,
            name: str(body.name) ?? file.name,
            mime: str(body.mime) ?? file.mime,
            size: typeof body.size === 'number' ? body.size : file.size,
          },
        };
      }
      const code = isRecord(body) ? (str(body.code) ?? undefined) : undefined;
      return { ok: false, message: pendienteUploadErrorMessage(response.status === 201 ? 503 : response.status, code) };
    },

    async loadPendiente(id) {
      const response = await doFetch(`${base}/${encodeURIComponent(id)}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`pendiente ${response.status}`);
      const detail = normalizePendienteDetail(await readJson(response));
      if (!detail) throw new Error('pendiente malformed');
      return detail;
    },

    async closePendiente(input) {
      let response: Response;
      try {
        response = await doFetch(`${base}/close?app=${app}`, jsonInit(buildPendienteClosePayload(input)));
      } catch {
        return { ok: false, message: pendienteCloseErrorMessage(0) };
      }
      const body = await readJson(response);
      if (response.ok && isRecord(body) && body.ok === true) return { ok: true };
      const code = isRecord(body) ? str(body.code) : null;
      // A file sent while the feature is off comes back as 404 not_available, not «no existe».
      if (response.status === 404 && code === 'not_available') {
        return { ok: false, message: pendienteUploadErrorMessage(404, 'not_available') };
      }
      return { ok: false, message: pendienteCloseErrorMessage(response.ok ? 503 : response.status) };
    },

    pendienteFileHref(fileId) {
      return `${base}/files/${encodeURIComponent(fileId)}`;
    },
  };
}
