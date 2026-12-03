import { Table } from '../src';

const columns = [
  'Ruta',
  'Cliente',
  'Estado',
  'Conductor',
  'Importe pronosticado',
  'Costo real',
  'Observaciones',
].map((header, index) => ({ key: `c${index}`, header }));

export function TableEmptyNarrowStory({
  mode = 'light',
  stickyFirstColumn = false,
  maxHeight,
}: {
  mode?: 'light' | 'dark';
  stickyFirstColumn?: boolean;
  maxHeight?: number;
}) {
  return (
    <main
      className={mode === 'dark' ? 'dark' : undefined}
      style={{
        boxSizing: 'border-box',
        width: 375,
        minHeight: '100vh',
        padding: 12,
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <Table
        label="Rutas"
        columns={columns}
        rows={[]}
        empty="Sin rutas para este filtro"
        stickyFirstColumn={stickyFirstColumn}
        maxHeight={maxHeight}
      />
    </main>
  );
}
