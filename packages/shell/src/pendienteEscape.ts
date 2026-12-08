import { createContext, type MutableRefObject } from 'react';

/**
 * Escape inside the tray goes back one level at a time. A view inside the tray
 * (the detail panel) puts its own step here; it returns true when it used the key.
 * Internal: not exported from the package.
 */
export type PendienteEscapeStep = MutableRefObject<(() => boolean) | null>;

export const PendienteEscapeContext = createContext<PendienteEscapeStep | null>(null);
