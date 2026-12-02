import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@partrunner-ai/ui';

export function TableStickyStory({ mode = 'light' }: { mode?: 'light' | 'dark' }) {
  return (
    <main
      className={mode === 'dark' ? 'dark' : undefined}
      style={{
        minHeight: '100vh',
        padding: 24,
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <div data-testid="scroll-box" style={{ height: 160, overflow: 'auto' }}>
        <Table aria-label="Rutas" overflow={false} stickyHeader>
          <TableHeader>
            <TableRow>
              <TableHead>Ruta</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 30 }, (_, index) => (
              <TableRow key={index}>
                <TableCell>ROUTE-{index + 1}</TableCell>
                <TableCell>En ruta</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
}
