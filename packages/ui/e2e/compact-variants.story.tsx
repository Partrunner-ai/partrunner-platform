import { useState } from 'react';
import { CircleDollarSign, LayoutDashboard, Timer, Truck } from 'lucide-react';
import {
  FilterChip,
  FilterChipRow,
  SegmentedControl,
  StatTile,
  StatTileGrid,
  type BadgeTone,
} from '../src';

const CHIPS: ReadonlyArray<{ value: string; label: string; tone: BadgeTone; count: number }> = [
  { value: 'all', label: 'Todas', tone: 'neutral', count: 128 },
  { value: 'pending', label: 'Pendiente', tone: 'warning', count: 12 },
  { value: 'placed', label: 'Colocada', tone: 'success', count: 96 },
  { value: 'review', label: 'En revisión', tone: 'blue', count: 14 },
  { value: 'cancelled', label: 'Cancelada', tone: 'danger', count: 6 },
];

type View = 'all' | 'mine' | 'team';
type Layout = 'list' | 'board';

/**
 * The 2.9 compact variants side by side with their defaults: the display
 * StatTile, the compact FilterChip row and the compact SegmentedControl.
 */
export function CompactVariants({ dark = false }: { dark?: boolean }) {
  const [status, setStatus] = useState('pending');
  const [view, setView] = useState<View>('all');
  const [layout, setLayout] = useState<Layout>('list');
  return (
    <main
      className={dark ? 'dark' : undefined}
      style={{
        display: 'grid',
        gap: 24,
        padding: 24,
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <section data-testid="display-tiles">
        <StatTileGrid columns={4}>
          <StatTile variant="display" label="Activas en todas las plazas del país" value={128} icon={Truck} />
          <StatTile variant="display" label="Por vencer" value={12} icon={Timer} tone="amber" hint="próximas 48 h" />
          <StatTile variant="display" label="Colocadas" value={96} icon={Truck} tone="green" trendValue={8} />
          <StatTile variant="display" label="Vencidas" value={6} icon={CircleDollarSign} tone="rose" trendValue={-3} />
        </StatTileGrid>
      </section>
      <section data-testid="default-tiles">
        <StatTileGrid columns={4}>
          <StatTile label="Activas" value={128} icon={Truck} />
          <StatTile label="Por vencer" value={12} icon={Timer} tone="amber" hint="próximas 48 h" />
          <StatTile label="Colocadas" value={96} icon={Truck} tone="green" trendValue={8} />
          <StatTile label="Vencidas" value={6} icon={CircleDollarSign} tone="rose" trendValue={-3} />
        </StatTileGrid>
      </section>
      <section data-testid="compact-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <SegmentedControl<View>
          aria-label="Vista compacta"
          size="compact"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'Todas', count: 128 },
            { value: 'mine', label: 'Mis', count: 9 },
            { value: 'team', label: 'Equipo' },
          ]}
        />
        <SegmentedControl<Layout>
          aria-label="Presentación compacta"
          size="compact"
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'list', label: 'Lista' },
            { value: 'board', label: 'Tablero', icon: LayoutDashboard },
          ]}
        />
        <FilterChipRow aria-label="Estado compacto">
          {CHIPS.map((chip) => (
            <FilterChip
              key={chip.value}
              size="compact"
              active={status === chip.value}
              dot={chip.value !== 'all'}
              tone={chip.tone}
              count={chip.count}
              onClick={() => setStatus(chip.value)}
            >
              {chip.label}
            </FilterChip>
          ))}
        </FilterChipRow>
      </section>
      <section data-testid="default-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <SegmentedControl<View>
          aria-label="Vista"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'Todas', count: 128 },
            { value: 'mine', label: 'Mis', count: 9 },
            { value: 'team', label: 'Equipo' },
          ]}
        />
        <FilterChipRow aria-label="Estado">
          {CHIPS.map((chip) => (
            <FilterChip
              key={chip.value}
              active={status === chip.value}
              dot={chip.value !== 'all'}
              tone={chip.tone}
              count={chip.count}
              onClick={() => setStatus(chip.value)}
            >
              {chip.label}
            </FilterChip>
          ))}
        </FilterChipRow>
      </section>
    </main>
  );
}
