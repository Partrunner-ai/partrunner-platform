import { Inbox, Pencil, Truck, User } from 'lucide-react';
import {
  EmptyState,
  FilterChip,
  FilterChipRow,
  IconButton,
  StatTile,
  StatTileGrid,
  Table,
  TableBody,
  TableCell,
  TableFrame,
  TableHead,
  TableHeader,
  TableRow,
} from '../src';

type Item =
  | 'chips-invalid'
  | 'subtle-row'
  | 'subtle-sticky'
  | 'subtle-ledger'
  | 'subtle-ledger-sticky'
  | 'frames'
  | 'stat-truncate'
  | 'icon-button-sizes'
  | 'empty-title-as';

/** One review shot of the follow-up props, in a padded box with the page background. */
export function PropsShot({ item, dark = false, width = 720 }: { item: Item; dark?: boolean; width?: number }) {
  return (
    <div className={dark ? 'dark' : undefined}>
      <div
        data-testid="shot"
        style={{
          padding: 24,
          width,
          boxSizing: 'border-box',
          background: 'var(--pr-bg)',
          color: 'var(--pr-fg)',
          fontFamily: 'var(--pr-font-body)',
        }}
      >
        <Body item={item} />
      </div>
    </div>
  );
}

const rows = (
  <>
    <TableHeader>
      <TableRow>
        <TableHead>Ruta</TableHead>
        <TableHead>Cliente</TableHead>
        <TableHead numeric>Importe</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell>ROUTE-001</TableCell>
        <TableCell>Example Co.</TableCell>
        <TableCell numeric>$18,450</TableCell>
      </TableRow>
      <TableRow>
        <TableCell>ROUTE-002</TableCell>
        <TableCell>Northwind</TableCell>
        <TableCell numeric>$22,390</TableCell>
      </TableRow>
      <TableRow tone="subtle" data-testid="subtle-row">
        <TableCell>Total</TableCell>
        <TableCell>2 rutas</TableCell>
        <TableCell numeric>$40,840</TableCell>
      </TableRow>
    </TableBody>
  </>
);

function Body({ item }: { item: Item }) {
  switch (item) {
    case 'chips-invalid':
      return (
        <div style={{ display: 'grid', gap: 6 }}>
          <FilterChipRow aria-label="Estado" aria-describedby="shot-chip-help" invalid>
            <FilterChip>Pendiente</FilterChip>
            <FilterChip>Listo</FilterChip>
            <FilterChip>Cancelado</FilterChip>
          </FilterChipRow>
          <span id="shot-chip-help" style={{ fontSize: 12, color: 'var(--pr-fg-muted)' }}>Elige un estado.</span>
        </div>
      );
    case 'subtle-row':
      return (
        <Table aria-label="Rutas con totales">
          {rows}
        </Table>
      );
    case 'subtle-ledger':
    case 'subtle-ledger-sticky':
      return (
        <Table
          aria-label="Libro con totales"
          density="ledger"
          stickyFirstColumn={item === 'subtle-ledger-sticky'}
        >
          <TableHeader>
            <TableRow>
              <TableHead>Ruta</TableHead>
              <TableHead>Cliente</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <TableRow key={n} tone={n === 2 || n === 5 ? 'subtle' : 'default'} data-testid={`ledger-${n}`}>
                <TableCell>ROUTE-00{n}</TableCell>
                <TableCell>Cliente {n}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      );
    case 'subtle-sticky':
      return (
        <Table aria-label="Rutas con totales, columna fija" stickyFirstColumn>
          {rows}
        </Table>
      );
    case 'frames':
      return (
        <div style={{ display: 'grid', gap: 24 }}>
          <TableFrame>
            <Table aria-label="Sin encabezado" bare>{rows}</Table>
          </TableFrame>
          <TableFrame title="Rutas del día" description="Marco con encabezado propio.">
            <Table aria-label="Con título" bare>{rows}</Table>
          </TableFrame>
        </div>
      );
    case 'stat-truncate':
      return (
        <StatTileGrid columns={4} data-testid="grid">
          <StatTile truncateLabel label="Flotillas con documentos vencidos esta semana" value={7} icon={Inbox} tone="amber" />
          <StatTile truncateLabel label="Rutas sin conductor asignado para mañana" value={12} icon={User} />
          <StatTile truncateLabel label="Colocaciones pendientes de aprobación" value={3} icon={Truck} tone="blue" />
          <StatTile truncateLabel label="Corto" value={1} />
        </StatTileGrid>
      );
    case 'icon-button-sizes':
      return (
        <div style={{ display: 'grid', gap: 12 }}>
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <div key={size} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span style={{ width: 32, fontSize: 12, color: 'var(--pr-fg-muted)' }}>{size}</span>
              {[14, 16, 18, 20].map((iconSize) => (
                <IconButton
                  key={iconSize}
                  label={`Editar ${size} ${iconSize}`}
                  icon={<Pencil />}
                  size={size}
                  iconSize={iconSize}
                  variant="default"
                />
              ))}
            </div>
          ))}
        </div>
      );
    case 'empty-title-as':
      return <EmptyState icon={Inbox} titleAs="h3" title="Sin rutas para este filtro" description="Cambia el filtro o crea una ruta." />;
  }
}
