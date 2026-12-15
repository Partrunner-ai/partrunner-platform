import type {
  StaffPendientesState,
  StaffPendingAppCount,
  StaffPendingItem,
} from './StaffShellContext';

/** Lo que viaja en el snapshot: lo mismo que el estado, sin `loading`. */
export type StaffPendientesSnapshot = Omit<StaffPendientesState, 'loading'>;

/** La bandeja lista a lo sumo esto; el resto se cuenta pero no se manda. */
const PENDIENTES_ITEMS_MAX = 20;

/**
 * Un enlace seguro es `https://…`, `http://localhost…` o una ruta que empieza
 * con `/` pero no con `//`. Todo lo demás (`javascript:`, `data:`, `//evil`,
 * vacío) no es un enlace.
 */
export function isSafePendienteHref(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  // A backslash reads as `/` in a browser (`/\evil.com`); controls and spaces are never part of a link.
  if (/[\\\s]/.test(value) || [...value].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)) {
    return false;
  }
  if (/^https:\/\/\S/i.test(value)) return true;
  if (/^http:\/\/localhost(?::\d+)?(?=[/?#]|$)/i.test(value)) return true;
  return value.startsWith('/') && !value.startsWith('//');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeItem(value: unknown): StaffPendingItem | undefined {
  if (!isRecord(value)) return undefined;
  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.verb) ||
    !isNonEmptyString(value.queue) ||
    !isNonEmptyString(value.title) ||
    (value.bucket !== 'mine' && value.bucket !== 'team')
  ) {
    return undefined;
  }
  const { subtitle, href, ageLabel } = value;
  if (subtitle !== undefined && typeof subtitle !== 'string') return undefined;
  if (href !== undefined && typeof href !== 'string') return undefined;
  if (ageLabel !== undefined && typeof ageLabel !== 'string') return undefined;
  const item: StaffPendingItem = {
    id: value.id,
    bucket: value.bucket,
    verb: value.verb,
    queue: value.queue,
    title: value.title,
  };
  if (subtitle !== undefined) item.subtitle = subtitle;
  if (isSafePendienteHref(href)) item.href = href;
  if (ageLabel !== undefined) item.ageLabel = ageLabel;
  // A bad count or flag is dropped; the row stays.
  if (isCount(value.fileCount) && value.fileCount > 0) item.fileCount = value.fileCount;
  if (value.manual === true) item.manual = true;
  if (value.opensDetail === true) item.opensDetail = true;
  return item;
}

function normalizeByApp(
  value: unknown,
): Record<string, StaffPendingAppCount> | undefined {
  if (!isRecord(value)) return undefined;
  const byApp: Record<string, StaffPendingAppCount> = Object.create(null);
  for (const [sub, count] of Object.entries(value)) {
    // Own keys only (null prototype); `__proto__` would still read as a real app key, so skip it.
    if (sub === '__proto__') continue;
    if (isRecord(count) && isCount(count.mine) && isCount(count.team)) {
      byApp[sub] = { mine: count.mine, team: count.team };
    }
  }
  return byApp;
}

/**
 * Lee el bloque `pendientes` de un snapshot. Un bloque malformado da
 * `undefined` (nunca debe tumbar el snapshot ni la campana); un ítem malo se
 * descarta y el resto se queda. Lo usan `parseStaffShellSnapshot` y los
 * anfitriones que arman el bloque por su cuenta.
 */
export function normalizePendientes(
  value: unknown,
): StaffPendientesSnapshot | undefined {
  if (
    !isRecord(value) ||
    !isCount(value.mine) ||
    !isCount(value.team) ||
    !isSafePendienteHref(value.href) ||
    !Array.isArray(value.items)
  ) {
    return undefined;
  }
  const items = value.items
    .map(normalizeItem)
    .filter((item): item is StaffPendingItem => item !== undefined)
    .slice(0, PENDIENTES_ITEMS_MAX);
  const result: StaffPendientesSnapshot = {
    mine: value.mine,
    team: value.team,
    items,
    href: value.href,
  };
  if (isNonEmptyString(value.teamLabel) && value.teamLabel.trim().length <= 40) result.teamLabel = value.teamLabel.trim();
  // Only a strict `true` turns on «Nuevo pendiente»; `"true"`, `1` or `false` leave the key out.
  if (value.canCreate === true) result.canCreate = true;
  // Same rule for files and detail: only a strict `true`.
  if (value.canAttach === true) result.canAttach = true;
  if (value.byApp !== undefined) {
    const byApp = normalizeByApp(value.byApp);
    if (byApp) return { ...result, byApp };
  }
  return result;
}

export type PendingTone = 'mine' | 'team';

/** `mine` si algo está asignado a la persona; `team` si sólo hay del equipo sin tomar. */
export function pendingTone(count: { mine: number; team: number }): PendingTone {
  return count.mine > 0 ? 'mine' : 'team';
}

/** «99+» a partir de 100, como el badge de la campana. */
export function formatPendingCount(total: number): string {
  return total > 99 ? '99+' : String(total);
}

/**
 * El conteo de una app para su mosaico, o `null` si no hay nada que mostrar.
 * Sin anfitrión (`pendientes` ausente) no hay conteos ni error.
 */
export function appPendingCount(
  pendientes: StaffPendientesState | undefined,
  sub: string,
): { total: number; tone: PendingTone } | null {
  const byApp = pendientes?.byApp;
  if (!byApp || !Object.prototype.hasOwnProperty.call(byApp, sub)) return null;
  const count = byApp[sub];
  if (!count) return null;
  const total = count.mine + count.team;
  return total > 0 ? { total, tone: pendingTone(count) } : null;
}

/** «, 3 pendientes» para el nombre accesible de un mosaico. */
export function pendingNameSuffix(total: number, locale: 'es' | 'en'): string {
  return locale === 'es' ? `, ${total} pendientes` : `, ${total} to-dos`;
}
