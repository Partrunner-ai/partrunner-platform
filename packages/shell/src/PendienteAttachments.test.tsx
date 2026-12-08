import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PendienteAttachments,
  releasePendienteAttachments,
  type PendienteAttachment,
} from './PendienteAttachments';
import type { PreparePendienteFileResult } from './pendienteFiles';
import type { StaffPendingFileUploadResult } from './StaffShellContext';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const photo = (name = 'foto.jpg') => new File([new Uint8Array([1, 2, 3])], name, { type: 'image/jpeg' });
const readyPhoto = (name = 'foto.jpg'): PreparePendienteFileResult => ({
  ok: true,
  file: { blob: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }), name, mime: 'image/jpeg', size: 1 },
});

let latest: PendienteAttachment[] = [];
let resetList: () => void = () => {};

function Harness({
  prepare,
  upload,
  max = 3,
  show = true,
}: {
  prepare: (file: File) => Promise<PreparePendienteFileResult>;
  upload: () => Promise<StaffPendingFileUploadResult>;
  max?: number;
  show?: boolean;
}) {
  const [files, setFiles] = useState<PendienteAttachment[]>([]);
  latest = files;
  resetList = () => {
    // Like `stopClose` in the detail panel: release, then empty the list.
    releasePendienteAttachments(files);
    setFiles([]);
  };
  return (
    <form aria-label="Prueba">
      <textarea aria-label="Nota" />
      {show ? (
        <PendienteAttachments value={files} onChange={setFiles} upload={upload} kind="close" max={max} prepare={prepare} />
      ) : null}
    </form>
  );
}

function pasteEvent(types: string[], files: File[]) {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { types, files, items: [], getData: () => (types.includes('text/plain') ? 'Texto de Word' : '') },
  });
  return event;
}

const createUrl = vi.fn(() => 'blob:preview');
const revokeUrl = vi.fn();
const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

beforeEach(() => {
  createUrl.mockClear();
  revokeUrl.mockClear();
  URL.createObjectURL = createUrl;
  URL.revokeObjectURL = revokeUrl;
});
afterEach(() => {
  URL.createObjectURL = original.create;
  URL.revokeObjectURL = original.revoke;
});

describe('PendienteAttachments races', () => {
  it('a file removed while it prepares gets no preview URL and no upload', async () => {
    const wait = deferred<PreparePendienteFileResult>();
    const upload = vi.fn().mockResolvedValue({ ok: true, file: { id: 'x', name: 'foto.jpg', mime: 'image/jpeg', size: 1 } });
    render(<Harness prepare={() => wait.promise} upload={upload} />);
    const form = screen.getByRole('form', { name: 'Prueba' });
    act(() => {
      form.dispatchEvent(pasteEvent(['Files'], [photo()]));
    });
    act(() => {
      screen.getByRole('button', { name: 'Quitar foto.jpg' }).click();
    });
    await act(async () => {
      wait.resolve(readyPhoto());
      await wait.promise;
    });
    expect(createUrl).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(latest).toHaveLength(0);
  });

  it('a list reset while it prepares (close form closed) gets no preview URL and no upload', async () => {
    const wait = deferred<PreparePendienteFileResult>();
    const upload = vi.fn();
    const { rerender } = render(<Harness prepare={() => wait.promise} upload={upload} />);
    act(() => {
      screen.getByRole('form', { name: 'Prueba' }).dispatchEvent(pasteEvent(['Files'], [photo()]));
    });
    expect(latest).toHaveLength(1);
    act(() => resetList());
    rerender(<Harness prepare={() => wait.promise} upload={upload} show={false} />);
    await act(async () => {
      wait.resolve(readyPhoto());
      await wait.promise;
    });
    expect(createUrl).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('a row removed after the field mounts again stops the earlier run', async () => {
    const wait = deferred<PreparePendienteFileResult>();
    const upload = vi.fn();
    const { rerender } = render(<Harness prepare={() => wait.promise} upload={upload} />);
    act(() => {
      screen.getByRole('form', { name: 'Prueba' }).dispatchEvent(pasteEvent(['Files'], [photo()]));
    });
    // The tray closes and opens again: same list, a new field.
    rerender(<Harness prepare={() => wait.promise} upload={upload} show={false} />);
    rerender(<Harness prepare={() => wait.promise} upload={upload} />);
    expect(latest).toHaveLength(1);
    act(() => {
      screen.getByRole('button', { name: 'Quitar foto.jpg' }).click();
    });
    await act(async () => {
      wait.resolve(readyPhoto());
      await wait.promise;
    });
    expect(createUrl).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(latest).toHaveLength(0);
  });

  it('two adds in the same tick never pass the limit', () => {
    const never = new Promise<PreparePendienteFileResult>(() => {});
    render(<Harness prepare={() => never} upload={vi.fn()} max={3} />);
    const form = screen.getByRole('form', { name: 'Prueba' });
    act(() => {
      form.dispatchEvent(pasteEvent(['Files'], [photo('a.jpg'), photo('b.jpg')]));
      form.dispatchEvent(pasteEvent(['Files'], [photo('c.jpg'), photo('d.jpg')]));
    });
    expect(latest.map((item) => item.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(screen.getByText(/hasta 3 archivos/)).toBeTruthy();
  });
});

describe('PendienteAttachments paste', () => {
  it('takes a pasted screenshot (file only) as a file', () => {
    const never = new Promise<PreparePendienteFileResult>(() => {});
    render(<Harness prepare={() => never} upload={vi.fn()} />);
    const event = pasteEvent(['Files'], [photo()]);
    act(() => {
      screen.getByRole('textbox', { name: 'Nota' }).dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(latest).toHaveLength(1);
  });

  it('leaves a Word or Excel copy (picture and text) to the normal text paste', () => {
    const never = new Promise<PreparePendienteFileResult>(() => {});
    render(<Harness prepare={() => never} upload={vi.fn()} />);
    const event = pasteEvent(['text/plain', 'text/html', 'Files'], [photo('image.png')]);
    act(() => {
      screen.getByRole('textbox', { name: 'Nota' }).dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(latest).toHaveLength(0);
  });
});
