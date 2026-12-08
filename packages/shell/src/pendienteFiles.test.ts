import { describe, expect, it, vi } from 'vitest';
import {
  PENDIENTE_FILE_MAX_BYTES,
  fitWithin,
  pendienteCloseErrorMessage,
  pendienteFileKind,
  pendienteFileProblemMessage,
  pendienteUploadErrorMessage,
  preparePendienteFile,
  renamePendienteFile,
  type DecodedPendienteImage,
  type PendienteImageDecoder,
} from './pendienteFiles';

function fileOf(name: string, type: string, size = 1000): File {
  const file = new File([new Uint8Array(Math.min(size, 16))], name, { type });
  // jsdom sizes come from the bytes; fake a large size without allocating it.
  if (size !== Math.min(size, 16)) Object.defineProperty(file, 'size', { value: size });
  return file;
}

/** A decoder that "opens" any image at the given size and encodes to blobs of `encodedSize`. */
function fakeDecoder(
  width: number,
  height: number,
  options: { encodedSize?: number; writes?: (mime: string) => string | null; fail?: boolean } = {},
): { decode: PendienteImageDecoder; encode: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> } {
  const close = vi.fn();
  const encode = vi.fn(async (_w: number, _h: number, mime: string) => {
    const type = options.writes ? options.writes(mime) : mime;
    if (type === null) return null;
    const blob = new Blob([new Uint8Array(8)], { type });
    Object.defineProperty(blob, 'size', { value: options.encodedSize ?? 200_000 });
    return blob;
  });
  const decode: PendienteImageDecoder = async () => {
    if (options.fail) throw new Error('cannot decode');
    const image: DecodedPendienteImage = { width, height, encode, close };
    return image;
  };
  return { decode, encode, close };
}

describe('pendienteFileKind', () => {
  it('reads the MIME type first', () => {
    expect(pendienteFileKind({ name: 'a.bin', type: 'image/jpeg' })).toBe('jpeg');
    expect(pendienteFileKind({ name: 'a', type: 'image/png' })).toBe('png');
    expect(pendienteFileKind({ name: 'a', type: 'image/webp' })).toBe('webp');
    expect(pendienteFileKind({ name: 'a', type: 'application/pdf' })).toBe('pdf');
    expect(pendienteFileKind({ name: 'a', type: 'image/heic' })).toBe('heic');
    expect(pendienteFileKind({ name: 'a', type: 'image/heif' })).toBe('heic');
  });

  it('falls back to the extension when the browser gives no type (HEIC on Chrome)', () => {
    expect(pendienteFileKind({ name: 'IMG_0001.HEIC', type: '' })).toBe('heic');
    expect(pendienteFileKind({ name: 'scan.PDF', type: 'application/octet-stream' })).toBe('pdf');
  });

  it('refuses other types, even with an accepted extension', () => {
    expect(pendienteFileKind({ name: 'a.gif', type: 'image/gif' })).toBeNull();
    expect(pendienteFileKind({ name: 'a.jpg', type: 'text/html' })).toBeNull();
    expect(pendienteFileKind({ name: 'notes.txt', type: '' })).toBeNull();
    expect(pendienteFileKind({ name: 'noext', type: '' })).toBeNull();
  });
});

describe('fitWithin', () => {
  it('shrinks the long side to 1600 and keeps the ratio', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });

  it('never makes an image larger', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 10)).toEqual({ width: 1600, height: 10 });
  });

  it('keeps at least 1 px on a very thin image', () => {
    expect(fitWithin(20000, 1)).toEqual({ width: 1600, height: 1 });
  });
});

describe('renamePendienteFile', () => {
  it('changes the extension', () => {
    expect(renamePendienteFile('IMG_0001.HEIC', 'jpeg')).toBe('IMG_0001.jpg');
    expect(renamePendienteFile('foto.de.ruta.webp', 'jpeg')).toBe('foto.de.ruta.jpg');
    expect(renamePendienteFile('.heic', 'jpeg')).toBe('archivo.jpg');
  });
});

describe('preparePendienteFile', () => {
  it('keeps a PDF as it is', async () => {
    const pdf = fileOf('factura.pdf', 'application/pdf', 2000);
    const decoder = fakeDecoder(1, 1);
    const result = await preparePendienteFile(pdf, { decode: decoder.decode });
    expect(result).toEqual({
      ok: true,
      file: { blob: pdf, name: 'factura.pdf', mime: 'application/pdf', size: 2000 },
    });
    expect(decoder.encode).not.toHaveBeenCalled();
  });

  it('refuses a PDF over 4 MB, an empty file and a wrong type', async () => {
    expect(await preparePendienteFile(fileOf('a.pdf', 'application/pdf', PENDIENTE_FILE_MAX_BYTES + 1))).toEqual({
      ok: false,
      problem: 'size',
    });
    expect(await preparePendienteFile(new File([], 'a.pdf', { type: 'application/pdf' }))).toEqual({
      ok: false,
      problem: 'empty',
    });
    expect(await preparePendienteFile(fileOf('a.gif', 'image/gif'))).toEqual({ ok: false, problem: 'type' });
  });

  it('shrinks a large photo to 1600 px as JPEG and sends the new size', async () => {
    const decoder = fakeDecoder(4032, 3024);
    const result = await preparePendienteFile(fileOf('ruta.jpg', 'image/jpeg', 3_500_000), { decode: decoder.decode });
    expect(decoder.encode).toHaveBeenCalledWith(1600, 1200, 'image/jpeg', 0.85);
    expect(result.ok && result.file).toMatchObject({
      name: 'ruta.jpg',
      mime: 'image/jpeg',
      size: 200_000,
      width: 1600,
      height: 1200,
    });
    expect(decoder.close).toHaveBeenCalled();
  });

  it('converts HEIC to JPEG when the browser can open it', async () => {
    const decoder = fakeDecoder(3024, 4032);
    const result = await preparePendienteFile(fileOf('IMG_0042.HEIC', '', 2_000_000), { decode: decoder.decode });
    expect(result.ok && result.file).toMatchObject({ name: 'IMG_0042.jpg', mime: 'image/jpeg', width: 1200, height: 1600 });
  });

  it('gives a HEIC problem when the browser cannot open it', async () => {
    const decoder = fakeDecoder(1, 1, { fail: true });
    expect(await preparePendienteFile(fileOf('IMG_0042.heic', 'image/heic'), { decode: decoder.decode })).toEqual({
      ok: false,
      problem: 'heic',
    });
    expect(await preparePendienteFile(fileOf('a.jpg', 'image/jpeg'), { decode: decoder.decode })).toEqual({
      ok: false,
      problem: 'decode',
    });
  });

  it('leaves a small PNG screenshot untouched', async () => {
    const decoder = fakeDecoder(1200, 800);
    const png = fileOf('captura.png', 'image/png', 300_000);
    const result = await preparePendienteFile(png, { decode: decoder.decode });
    expect(result.ok && result.file.blob).toBe(png);
    expect(result.ok && result.file).toMatchObject({ width: 1200, height: 800, mime: 'image/png' });
    expect(decoder.encode).not.toHaveBeenCalled();
  });

  it('writes WebP as JPEG when the browser cannot write WebP', async () => {
    const decoder = fakeDecoder(2000, 1000, { writes: (mime) => (mime === 'image/webp' ? 'image/png' : mime) });
    const result = await preparePendienteFile(fileOf('a.webp', 'image/webp', 900_000), { decode: decoder.decode });
    expect(result.ok && result.file).toMatchObject({ name: 'a.jpg', mime: 'image/jpeg', width: 1600, height: 800 });
  });

  it('gives a size problem when the encoded photo is still over 4 MB', async () => {
    const decoder = fakeDecoder(4000, 3000, { encodedSize: PENDIENTE_FILE_MAX_BYTES + 1 });
    expect(
      await preparePendienteFile(fileOf('a.jpg', 'image/jpeg', PENDIENTE_FILE_MAX_BYTES + 5), { decode: decoder.decode }),
    ).toEqual({ ok: false, problem: 'size' });
  });

  it('sends a small original when the browser cannot encode', async () => {
    const decoder = fakeDecoder(800, 600, { writes: () => null });
    const jpg = fileOf('a.jpg', 'image/jpeg', 100_000);
    const result = await preparePendienteFile(jpg, { decode: decoder.decode });
    expect(result.ok && result.file.blob).toBe(jpg);
  });
});

describe('Spanish messages', () => {
  it('maps every upload status the server can send', () => {
    expect(pendienteUploadErrorMessage(400, 'file_invalid')).toBe('El archivo está vacío o dañado.');
    expect(pendienteUploadErrorMessage(411, 'length_required')).toMatch(/tamaño/);
    expect(pendienteUploadErrorMessage(413, 'file_too_large')).toBe('El archivo pesa más de 4 MB.');
    expect(pendienteUploadErrorMessage(415, 'file_type')).toMatch(/JPG, PNG, WebP o PDF/);
    expect(pendienteUploadErrorMessage(429, 'too_many')).toBe('Ya subiste muchos archivos hoy. Intenta mañana.');
    expect(pendienteUploadErrorMessage(403, 'forbidden')).toMatch(/permiso/);
    expect(pendienteUploadErrorMessage(404, 'not_available')).toMatch(/no está disponible/);
    expect(pendienteUploadErrorMessage(503, 'unavailable')).toBe('No pudimos subir el archivo. Intenta de nuevo.');
    expect(pendienteUploadErrorMessage(0)).toBe('No pudimos subir el archivo. Intenta de nuevo.');
  });

  it('maps every close status', () => {
    expect(pendienteCloseErrorMessage(400)).toMatch(/Revisa/);
    expect(pendienteCloseErrorMessage(403)).toBe('No puedes cerrar este pendiente.');
    expect(pendienteCloseErrorMessage(404)).toBe('Este pendiente ya no existe.');
    expect(pendienteCloseErrorMessage(409)).toBe('Este pendiente ya estaba cerrado.');
    expect(pendienteCloseErrorMessage(503)).toMatch(/Intenta de nuevo/);
  });

  it('names the file in a preparation problem', () => {
    expect(pendienteFileProblemMessage('heic', 'IMG_1.HEIC')).toMatch(/HEIC «IMG_1.HEIC»/);
    expect(pendienteFileProblemMessage('size', 'a.pdf')).toBe('«a.pdf» pesa más de 4 MB.');
    expect(pendienteFileProblemMessage('type', 'a.gif')).toMatch(/JPG, PNG, WebP o PDF/);
  });
});
