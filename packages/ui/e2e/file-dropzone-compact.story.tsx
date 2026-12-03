import { FileDropzone } from '../src';

const files = [
  new File(['a'.repeat(48_000)], 'rutas-semana-47.csv', { type: 'text/csv' }),
  new File(['b'.repeat(2_400_000)], 'constancia-situacion-fiscal-transportes-del-norte.pdf', {
    type: 'application/pdf',
  }),
];

/** The compact FileDropzone in each state, beside the md one, as in a dialog form. */
export function FileDropzoneCompact({ dark = false, width = 960 }: { dark?: boolean; width?: number }) {
  return (
    <main
      className={dark ? 'dark' : undefined}
      style={{
        display: 'grid',
        gridTemplateColumns: width > 700 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
        alignItems: 'start',
        gap: 24,
        padding: 24,
        width,
        boxSizing: 'border-box',
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <div data-testid="compact-empty">
        <FileDropzone
          size="compact"
          label="Constancia fiscal"
          description="PDF o imagen, hasta 10 MB."
          hint="La revisa Finanzas antes del pago."
          accept=".pdf,image/*"
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
      <div data-testid="compact-files">
        <FileDropzone
          size="compact"
          label="Evidencias"
          description="CSV o PDF."
          multiple
          selectedFiles={files}
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
      <div data-testid="compact-error">
        <FileDropzone
          size="compact"
          label="Archivo de rutas"
          description="CSV de hasta 10 MB."
          error="El archivo no tiene el formato esperado."
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
      <div data-testid="compact-drag">
        <FileDropzone
          size="compact"
          label="Arrastra aquí"
          description="Suelta para subirlo."
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
      <div data-testid="compact-disabled">
        <FileDropzone
          size="compact"
          label="Sin permiso"
          description="Solo Finanzas puede subir."
          disabled
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
      <div data-testid="md-default">
        <FileDropzone
          label="Por defecto (md)"
          description="PDF o imagen, hasta 10 MB."
          onFilesSelected={() => undefined}
          fullWidth
        />
      </div>
    </main>
  );
}
