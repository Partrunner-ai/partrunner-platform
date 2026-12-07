import { useState } from 'react';
import { Avatar, Button, Disclosure, Dialog, PageHeader, ProgressBar } from '../src';

export function StackedDialogs() {
  const [top, setTop] = useState(true);
  return (
    <>
      <Dialog open onClose={() => {}} title="Base" size="lg">
        <button type="button">Control base</button>
      </Dialog>
      <Dialog open={top} onClose={() => setTop(false)} title="Encima" size="3xl" zIndex={400}>
        <button type="button">Control encima</button>
      </Dialog>
    </>
  );
}

export function WideDialog({ size }: { size: '3xl' | '5xl' }) {
  return (
    <Dialog open onClose={() => {}} title="Ancho" size={size}>
      <button type="button">Control</button>
    </Dialog>
  );
}

export function Pieces() {
  const [toggled, setToggled] = useState(0);
  return (
    <main style={{ width: 720, padding: 24, background: 'var(--pr-bg)', color: 'var(--pr-fg)' }}>
      <PageHeader data-testid="default-header" eyebrow="Operación" title="Planeador" subtitle="Semana 49" />
      <PageHeader
        data-testid="compact-header"
        density="compact"
        eyebrow="Operación"
        title="Planeador"
        subtitle="Semana 49"
        actions={<Button size="sm">Nuevo</Button>}
      />
      <Avatar name="Ana" colorSeed="id-7" referrerPolicy="no-referrer" data-testid="avatar" />
      <ProgressBar data-testid="danger" value={30} tone="danger" label="Peligro" />
      <ProgressBar data-testid="warning" value={30} tone="warning" label="Aviso" />
      <ProgressBar data-testid="max" value={3} max={4} label="Tres de cuatro" />
      <Disclosure
        title="Filtros"
        variant="card"
        headerAction={
          <button type="button" onClick={() => setToggled((n) => n + 1)}>
            Limpiar
          </button>
        }
      >
        Contenido
      </Disclosure>
      <output data-testid="clicks">{toggled}</output>
    </main>
  );
}
