/**
 * Archivos de un pendiente manual, del lado del navegador: qué tipo es, cómo
 * se reduce una foto antes de subirla y qué texto ve la persona cuando algo
 * falla. Sin React: lo usan la bandeja del shell y la pantalla Inicio.
 */

/** Límite del servidor por archivo. */
export const PENDIENTE_FILE_MAX_BYTES = 4 * 1024 * 1024;
/** Archivos al crear un pendiente. */
export const PENDIENTE_CREATE_FILES_MAX = 3;
/** Archivos al marcarlo «Hecho». */
export const PENDIENTE_CLOSE_FILES_MAX = 1;
/** Lado largo de una foto después de reducirla. */
export const PENDIENTE_IMAGE_MAX_EDGE = 1600;
/** Detalle al crear y nota al cerrar. */
export const PENDIENTE_TEXT_MAX = 2000;
/** Para `<input type="file" accept>`. HEIC entra para poder convertirlo. */
export const PENDIENTE_FILE_ACCEPT =
  'image/jpeg,image/png,image/webp,application/pdf,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.pdf,.heic,.heif';

const JPEG_QUALITY = 0.85;

export type PendienteFileKind = 'jpeg' | 'png' | 'webp' | 'pdf' | 'heic';

const MIME_KIND: Record<string, PendienteFileKind> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/pjpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'image/heic-sequence': 'heic',
  'image/heif-sequence': 'heic',
};

const EXT_KIND: Record<string, PendienteFileKind> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp',
  pdf: 'pdf',
  heic: 'heic',
  heif: 'heic',
};

const KIND_MIME: Record<Exclude<PendienteFileKind, 'heic'>, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

/**
 * El tipo de un archivo por su MIME y, si el navegador no lo da (pasa con
 * HEIC en Chrome y Windows), por su extensión. `null` = no se acepta.
 */
export function pendienteFileKind(file: { name: string; type: string }): PendienteFileKind | null {
  const mime = file.type.trim().toLowerCase();
  if (mime && MIME_KIND[mime]) return MIME_KIND[mime]!;
  if (mime && mime !== 'application/octet-stream') return null;
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return ext ? (EXT_KIND[ext] ?? null) : null;
}

/** Medidas que caben en `maxEdge` por el lado largo, sin agrandar nunca. */
export function fitWithin(width: number, height: number, maxEdge = PENDIENTE_IMAGE_MAX_EDGE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= maxEdge || long <= 0) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxEdge / long;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Cambia la extensión: «IMG_0001.HEIC» → «IMG_0001.jpg». */
export function renamePendienteFile(name: string, kind: Exclude<PendienteFileKind, 'heic'>): string {
  const ext = kind === 'jpeg' ? 'jpg' : kind;
  const base = name.replace(/\.[^./\\]*$/, '').trim() || 'archivo';
  return `${base}.${ext}`;
}

/** Un archivo listo para subir. */
export interface PreparedPendienteFile {
  blob: Blob;
  name: string;
  mime: string;
  size: number;
  /** Sólo imágenes. */
  width?: number;
  height?: number;
}

export type PendienteFileProblem = 'type' | 'heic' | 'size' | 'empty' | 'decode';

export type PreparePendienteFileResult =
  | { ok: true; file: PreparedPendienteFile }
  | { ok: false; problem: PendienteFileProblem };

/** Una imagen ya abierta por el navegador. */
export interface DecodedPendienteImage {
  width: number;
  height: number;
  /** Dibuja la imagen con estas medidas y la regresa codificada, o `null`. */
  encode: (width: number, height: number, mime: string, quality: number) => Promise<Blob | null>;
  close?: () => void;
}

/** Abre una imagen; rechaza si el navegador no puede (p. ej. HEIC en Chrome). */
export type PendienteImageDecoder = (blob: Blob) => Promise<DecodedPendienteImage>;

export interface PreparePendienteFileOptions {
  maxEdge?: number;
  maxBytes?: number;
  /** Para pruebas: por omisión usa `createImageBitmap` o `<img>` y un canvas. */
  decode?: PendienteImageDecoder;
}

function canvasEncode(
  source: CanvasImageSource,
): DecodedPendienteImage['encode'] {
  return (width, height, mime, quality) =>
    new Promise<Blob | null>((resolve) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(null);
        return;
      }
      if (mime === 'image/jpeg') {
        // JPEG has no alpha: paint white under a transparent image, not black.
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
      }
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    });
}

function decodeWithImageElement(blob: Blob): Promise<DecodedPendienteImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
        encode: canvasEncode(image),
        close: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    image.src = url;
  });
}

/**
 * Abre la imagen con el decodificador del navegador. Safari abre HEIC; Chrome
 * y Firefox no, y entonces rechaza. `createImageBitmap` respeta la rotación
 * EXIF del teléfono; `<img>` es el respaldo.
 */
export const decodePendienteImage: PendienteImageDecoder = async (blob) => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        encode: canvasEncode(bitmap),
        close: () => bitmap.close(),
      };
    } catch {
      /* fall back to <img> */
    }
  }
  return decodeWithImageElement(blob);
};

/**
 * Deja un archivo listo para subir:
 * - PDF: tal cual, si no pasa de 4 MB.
 * - Foto (JPEG, WebP, HEIC): se reduce a 1600 px por el lado largo y se vuelve
 *   a codificar (esto también quita la ubicación GPS del teléfono). HEIC sale
 *   como JPEG; si el navegador no lo abre, `problem: 'heic'`.
 * - PNG (capturas de pantalla): sólo se toca si es más grande que 1600 px o
 *   pasa de 4 MB; si como PNG sigue pesando de más, sale como JPEG.
 * Nunca lanza.
 */
export async function preparePendienteFile(
  file: File,
  options: PreparePendienteFileOptions = {},
): Promise<PreparePendienteFileResult> {
  const maxEdge = options.maxEdge ?? PENDIENTE_IMAGE_MAX_EDGE;
  const maxBytes = options.maxBytes ?? PENDIENTE_FILE_MAX_BYTES;
  const decode = options.decode ?? decodePendienteImage;
  const kind = pendienteFileKind(file);
  if (!kind) return { ok: false, problem: 'type' };
  if (file.size === 0) return { ok: false, problem: 'empty' };

  if (kind === 'pdf') {
    if (file.size > maxBytes) return { ok: false, problem: 'size' };
    return { ok: true, file: { blob: file, name: file.name, mime: KIND_MIME.pdf, size: file.size } };
  }

  let image: DecodedPendienteImage;
  try {
    image = await decode(file);
  } catch {
    return { ok: false, problem: kind === 'heic' ? 'heic' : 'decode' };
  }
  try {
    const size = fitWithin(image.width, image.height, maxEdge);
    if (size.width <= 0 || size.height <= 0) return { ok: false, problem: 'decode' };
    const shrinks = size.width !== image.width || size.height !== image.height;

    if (kind === 'png' && !shrinks && file.size <= maxBytes) {
      return {
        ok: true,
        file: { blob: file, name: file.name, mime: KIND_MIME.png, size: file.size, ...size },
      };
    }

    const wanted: Exclude<PendienteFileKind, 'heic' | 'pdf'> = kind === 'heic' ? 'jpeg' : kind;
    const tries: Array<Exclude<PendienteFileKind, 'heic' | 'pdf'>> = wanted === 'jpeg' ? ['jpeg'] : [wanted, 'jpeg'];
    for (const target of tries) {
      let blob: Blob | null = null;
      try {
        blob = await image.encode(size.width, size.height, KIND_MIME[target], JPEG_QUALITY);
      } catch {
        blob = null;
      }
      // A browser that cannot write WebP hands back PNG: treat that as a miss and try JPEG.
      if (!blob || blob.size === 0 || blob.type !== KIND_MIME[target] || blob.size > maxBytes) continue;
      return {
        ok: true,
        file: {
          blob,
          name: target === wanted && kind !== 'heic' ? file.name : renamePendienteFile(file.name, target),
          mime: KIND_MIME[target],
          size: blob.size,
          ...size,
        },
      };
    }
    // Encoding failed: a small original still goes as it is (never a HEIC).
    if (kind !== 'heic' && !shrinks && file.size <= maxBytes) {
      return {
        ok: true,
        file: { blob: file, name: file.name, mime: KIND_MIME[kind], size: file.size, ...size },
      };
    }
    return { ok: false, problem: file.size > maxBytes ? 'size' : 'decode' };
  } finally {
    image.close?.();
  }
}

/** Texto para la persona cuando un archivo no se puede preparar. */
export function pendienteFileProblemMessage(problem: PendienteFileProblem, name: string): string {
  switch (problem) {
    case 'type':
      return `«${name}» no se puede adjuntar. Usa JPG, PNG, WebP o PDF.`;
    case 'heic':
      return `Este navegador no puede abrir la foto HEIC «${name}». Ábrela desde el iPhone o guárdala como JPG.`;
    case 'size':
      return `«${name}» pesa más de 4 MB.`;
    case 'empty':
      return `«${name}» está vacío.`;
    case 'decode':
    default:
      return `No pudimos abrir «${name}». Prueba con otro archivo.`;
  }
}

/**
 * Texto para una respuesta de `POST files`. `code` es el `code` del cuerpo
 * JSON, si llegó. Un `status` 0 es un fallo de red.
 */
export function pendienteUploadErrorMessage(status: number, code?: string): string {
  if (status === 404 && code === 'not_available') return 'Adjuntar archivos no está disponible por ahora.';
  if (status === 415 || code === 'file_type') return 'Ese tipo de archivo no se acepta. Usa JPG, PNG, WebP o PDF.';
  switch (status) {
    case 400:
      return 'El archivo está vacío o dañado.';
    case 411:
      return 'No pudimos leer el tamaño del archivo. Intenta de nuevo.';
    case 413:
      return 'El archivo pesa más de 4 MB.';
    case 429:
      return 'Subiste muchos archivos seguidos. Espera un minuto e intenta de nuevo.';
    case 403:
      return 'No tienes permiso para adjuntar archivos.';
    default:
      return 'No pudimos subir el archivo. Intenta de nuevo.';
  }
}

/** Texto para una respuesta de `POST close` que no fue 200. */
export function pendienteCloseErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Revisa la nota o el archivo e intenta de nuevo.';
    case 403:
      return 'No puedes cerrar este pendiente.';
    case 404:
      return 'Este pendiente ya no existe.';
    case 409:
      return 'Este pendiente ya estaba cerrado.';
    default:
      return 'No pudimos cerrar el pendiente. Intenta de nuevo.';
  }
}

/** «1.2 MB», «340 KB». */
export function formatPendienteFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
