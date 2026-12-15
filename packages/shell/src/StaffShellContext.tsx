import type { StaffBellSound } from './bellSound';
import type { PreparedPendienteFile } from './pendienteFiles';
import {
  createContext,
  useContext,
  type ReactNode,
} from 'react';

export type StaffTheme = 'light' | 'dark' | 'system';
export type StaffLocale = 'es' | 'en';
/**
 * Mutations are intentionally fire-and-forget at this seam. Host adapters must
 * update optimistically or use navigation-safe transport (`keepalive`/beacon)
 * when an interaction can leave the current app.
 */
export type StaffShellMutation = void;

export interface StaffShellUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
}

export interface StaffShellPreferences {
  theme: StaffTheme;
  locale: StaffLocale;
  /**
   * The apps the person marked as «Mis apps» (registry `sub`s, in the person's
   * order, at most 5). Read by the sidebar of `navigation="unified"`.
   */
  favoriteApps?: readonly string[];
}

export interface StaffNotification {
  id: string;
  title: string;
  body?: string;
  sourceLabel?: string;
  href?: string;
  /** ISO-8601 timestamp. */
  createdAt: string;
  /** Optional server-formatted timestamp for the user's timezone. */
  timeLabel?: string;
  readAt?: string | null;
}

export interface StaffNotificationsState {
  items: readonly StaffNotification[];
  unreadCount: number;
  /**
   * Unread notifications that also arrived after the last time this person
   * opened the bell. This — not `unreadCount` — is what the badge should count.
   *
   * The distinction is the whole point: `unreadCount` only goes down by
   * destroying content, so it becomes a permanent number and stops reading as a
   * signal. In production that already happened — 185 of 219 reads came from
   * three "mark all as read" clicks, and only 7 notifications were ever read one
   * at a time.
   *
   * Optional because a host may still be talking to a backend that does not
   * report it; the badge falls back to `unreadCount`.
   */
  unseenCount?: number;
  /**
   * Sonido de la campana, configurado en Nexus para toda la empresa. Ausente =
   * campana muda, que es como estaba antes de que existiera.
   */
  sound?: StaffBellSound;
  /** Canonical Nexus inbox URL. */
  href: string;
  loading?: boolean;
}

/** `mine` = asignado a mí; `team` = de mi equipo y nadie lo tomó. */
export type StaffPendingBucket = 'mine' | 'team';

export interface StaffPendingItem {
  id: string;
  bucket: StaffPendingBucket;
  /** Lo que se espera de la persona: «Aprobar», «Decidir». */
  verb: string;
  /** La cola de origen: «Tarifas pactadas». */
  queue: string;
  title: string;
  subtitle?: string;
  /** URL absoluta https o ruta del mismo origen. Cualquier otra cosa no es un enlace. */
  href?: string;
  /** «hace 3 h», ya localizado por el anfitrión. */
  ageLabel?: string;
  /** Archivos de un pendiente manual. Con `canAttach`, la fila muestra un clip con el número. */
  fileCount?: number;
  /**
   * Es un pendiente manual: con `canAttach` y `loadPendiente`, su título abre
   * el detalle en la bandeja. Una fila con `fileCount` también lo abre.
   */
  manual?: boolean;
  /**
   * La fila no es manual pero su título abre un detalle de sólo lectura (con
   * `canAttach`, `loadPendiente` y `pendienteFileHref`). La fila conserva su
   * enlace «Abrir».
   */
  opensDetail?: boolean;
}

export interface StaffPendingAppCount {
  mine: number;
  team: number;
}

/**
 * Lo que la persona debe hacer o aprobar. A diferencia de la campana, que sólo
 * informa, esto es trabajo: el shell sólo lo dibuja y el anfitrión lo trae.
 */
export interface StaffPendientesState {
  /** Total asignado a mí (puede ser mayor que los `items` mostrados). */
  mine: number;
  /** Total del equipo que nadie tomó. */
  team: number;
  /** Lo que lista la bandeja (el anfitrión manda ~10 como máximo, primero los míos). */
  items: readonly StaffPendingItem[];
  /** Conteo por app; la llave es el `sub` del registro de apps. */
  byApp?: Readonly<Record<string, StaffPendingAppCount>>;
  /** «Ver todo»: Nexus Inicio #pendientes. */
  href: string;
  loading?: boolean;
  /** Nombre corto del equipo para el título «De <equipo>, sin tomar» (p. ej. «Finanzas»). */
  teamLabel?: string;
  /**
   * La persona puede crear un pendiente para otra persona del equipo («Nuevo
   * pendiente»). Sólo `true` cuenta; el botón además pide `loadPendingPeople`
   * y `createPendiente` en el contexto.
   */
  canCreate?: boolean;
  /**
   * La persona puede adjuntar archivos y escribir el detalle de un pendiente
   * manual, y ver su detalle. Sólo `true` cuenta; ausente o `false` = la
   * bandeja se ve y actúa como en 2.11.
   */
  canAttach?: boolean;
}

/** Una persona a la que se le puede dejar un pendiente. */
export interface StaffPendingPerson {
  id: string;
  name: string;
  /** Dato de apoyo que se muestra tenue, p. ej. el correo. */
  detail?: string;
}

export type StaffPendingUrgency = 'alta' | 'normal' | 'baja';

export interface StaffPendingCreateInput {
  assigneeId: string;
  /** Ya recortado, de 1 a 140 caracteres. */
  title: string;
  urgency: StaffPendingUrgency;
  /** Sólo con `canAttach`: ya recortado, de 1 a 2000 caracteres. Ausente si está vacío. */
  detail?: string;
  /** Sólo con `canAttach`: ids que regresó `uploadPendienteFile`, de 1 a 3. Ausente si no hay. */
  fileIds?: string[];
}

/** `create` = adjunto al crear; `close` = adjunto al marcar «Hecho». */
export type StaffPendingFileKind = 'create' | 'close';

export type StaffPendingFileUploadResult =
  | { ok: true; file: { id: string; name: string; mime: string; size: number } }
  | { ok: false; message?: string };

export interface StaffPendienteFile {
  id: string;
  kind: StaffPendingFileKind;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
}

/** Un pendiente manual, como lo regresa `GET /api/staff-shell/pendientes/[id]`. */
export interface StaffPendienteDetail {
  id: string;
  /** Id del ITEM de Pendientes: es el que se manda al cerrar. */
  itemId: string | null;
  title: string;
  detail: string | null;
  urgency: string;
  dueAt: string | null;
  createdAt: string | null;
  state: string;
  doneAt: string | null;
  closeNote: string | null;
  createdBy: { id: string; name: string | null };
  assignee: { id: string; name: string | null };
  files: StaffPendienteFile[];
  /**
   * Detalle de sólo lectura de una fila que no es manual: sin «Hecho» ni
   * «Cancelar», sin estado ni urgencia. `createdBy` puede venir vacío
   * (`{ id: '', name: null }`) y entonces no se muestra «Lo pidió». `assignee`
   * vacío es un pendiente del equipo, sin responsable.
   */
  readOnly?: boolean;
  /** Bloques de contexto, en texto plano (los saltos de línea se respetan). */
  blocks?: StaffPendienteBlock[];
  /** Acciones al pie; la primera es la principal. Sólo hrefs seguros. */
  links?: StaffPendienteLink[];
}

/** Un bloque de contexto de un detalle de sólo lectura. */
export type StaffPendienteBlock =
  | { kind: 'text'; label: string; text: string }
  | {
      kind: 'messages';
      label: string;
      items: StaffPendienteMessage[];
      /** Mensajes más viejos que no se muestran. */
      more?: number;
    };

export interface StaffPendienteMessage {
  id: string;
  text: string;
  at: string | null;
  author: string | null;
}

export interface StaffPendienteLink {
  label: string;
  href: string;
}

export interface StaffPendingCloseInput {
  /** Id del ITEM de Pendientes. */
  id: string;
  action: 'done' | 'cancel';
  /** Ya recortada, hasta 2000 caracteres. */
  note?: string;
  /** Sólo con `done`: a lo sumo 1 id. */
  fileIds?: string[];
}

export interface StaffPendingCreateResult {
  ok: boolean;
  /**
   * Texto del anfitrión. Con `ok` se agrega a la confirmación («Vence mañana a
   * las 12:00.»); sin `ok` es el motivo del rechazo.
   */
  message?: string;
}

/**
 * One page of the cross-app index that powers the «Ir a» palette in
 * `navigation="unified"` mode. Hosts (Nexus, later) fill it; it is optional.
 */
export interface StaffShellPage {
  /** Registry `sub` of the app that owns the page. */
  app: string;
  label: string;
  /** Absolute URL. */
  href: string;
  /** Section heading shown next to the label. */
  section?: string;
}

/**
 * The host-owned adapter consumed by the shared staff shell.
 *
 * Apps keep ownership of authentication, routing, fetching, and persistence.
 * The package owns presentation and interaction order.
 */
export interface StaffShellContextValue {
  user: StaffShellUser;
  profileHref: string;
  preferences: StaffShellPreferences;
  notifications: StaffNotificationsState;
  setTheme: (theme: StaffTheme) => StaffShellMutation;
  setLocale: (locale: StaffLocale) => StaffShellMutation;
  /** Must be optimistic or navigation-safe; destination links do not await it. */
  markNotificationRead?: (id: string) => StaffShellMutation;
  markAllNotificationsRead?: () => StaffShellMutation;
  /**
   * Called once each time the panel opens. Seeing is not reading: this clears
   * the badge and must NOT touch read state — the unread inbox stays intact so
   * the person can still work through it.
   *
   * Optional, and the panel opens whether or not the host provides it.
   */
  markNotificationsSeen?: () => StaffShellMutation;
  /**
   * Vuelve a pedir el snapshot. El shell lo llama cada minuto mientras la
   * pestaña está a la vista y al volver a ella, para que todas las apps vean
   * lo mismo que Nexus sin recargar y el aviso de llegada pueda sonar. Debe
   * ser silencioso al fallar: el siguiente intento lo repara.
   *
   * Opcional; sin él la campana sólo cambia al recargar, como antes.
   */
  refreshNotifications?: () => StaffShellMutation;
  /**
   * Pendientes de la persona (bandeja junto a la campana y conteos en el menú
   * y en los mosaicos de apps). Ausente = no se dibuja nada, como antes.
   */
  pendientes?: StaffPendientesState;
  /**
   * Vuelve a pedir los pendientes. Se llama una vez cada vez que se abre la
   * bandeja. Sin él, la bandeja usa `refreshNotifications` (el mismo snapshot).
   */
  refreshPendientes?: () => StaffShellMutation;
  /**
   * Toma un pendiente del equipo (botón «Lo tomo»). Debe rechazar si no se
   * pudo tomar. Al terminar bien, la bandeja llama `refreshPendientes`. Sin él,
   * las filas del equipo sólo tienen «Abrir».
   */
  claimPendiente?: (id: string) => Promise<void>;
  /**
   * Las personas a las que se les puede dejar un pendiente. La bandeja lo llama
   * una vez, al abrir el formulario «Nuevo pendiente» por primera vez, y guarda
   * la lista mientras está montada. Debe rechazar si no pudo cargar.
   */
  loadPendingPeople?: () => Promise<StaffPendingPerson[]>;
  /**
   * Crea un pendiente manual para otra persona. Un rechazo esperado regresa
   * `{ ok: false, message }`; una excepción se muestra como error genérico. Al
   * terminar bien, la bandeja llama `refreshPendientes`.
   */
  createPendiente?: (input: StaffPendingCreateInput) => Promise<StaffPendingCreateResult>;
  /**
   * Sube un archivo ya preparado (`preparePendienteFile`). Con `canAttach` y
   * esto, el formulario muestra «Archivos» y el cierre «Hecho» acepta uno.
   * `createPendientesHttpClient` lo implementa con `POST files`.
   */
  uploadPendienteFile?: (file: PreparedPendienteFile, kind: StaffPendingFileKind) => Promise<StaffPendingFileUploadResult>;
  /**
   * Trae un pendiente manual por su id o el id de su item. `null` = no existe
   * o la persona no lo puede ver. Con `canAttach`, esto y `pendienteFileHref`,
   * el título de una fila manual abre el detalle.
   */
  loadPendiente?: (id: string) => Promise<StaffPendienteDetail | null>;
  /** «Hecho» o «Cancelar» desde el detalle. Mismo trato que `createPendiente`. */
  closePendiente?: (input: StaffPendingCloseInput) => Promise<StaffPendingCreateResult>;
  /** URL del mismo origen que entrega un archivo (imagen en línea, PDF como descarga). */
  pendienteFileHref?: (fileId: string) => string;
  signOut?: () => StaffShellMutation;
  /** Optional cross-app page index for the «Ir a» palette (`navigation="unified"`). */
  pages?: readonly StaffShellPage[];
  /**
   * Saves `preferences.favoriteApps`. The shell passes the subs in
   * `APP_NAV_ORDER`, at most 5. Must be optimistic (like `setTheme`). Without it
   * the list is read-only. When it throws or returns a promise that rejects, the
   * shell puts the previous list back and shows «No se pudo guardar».
   */
  setFavoriteApps?: (subs: readonly string[]) => StaffShellMutation | Promise<unknown>;
}

const StaffShellContext = createContext<StaffShellContextValue | null>(null);

export interface StaffShellProviderProps {
  value: StaffShellContextValue;
  children: ReactNode;
}

export function StaffShellProvider({
  value,
  children,
}: StaffShellProviderProps) {
  return (
    <StaffShellContext.Provider value={value}>
      {children}
    </StaffShellContext.Provider>
  );
}

export function useStaffShell(): StaffShellContextValue {
  const value = useContext(StaffShellContext);
  if (!value) {
    throw new Error('useStaffShell must be used within StaffShellProvider');
  }
  return value;
}

/**
 * Like `useStaffShell`, but returns `null` outside a provider. For shell parts
 * that work without a host adapter. Not part of the public API.
 */
export function useOptionalStaffShell(): StaffShellContextValue | null {
  return useContext(StaffShellContext);
}
