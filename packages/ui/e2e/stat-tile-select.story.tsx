import { useState } from 'react';
import { Inbox, Sparkles, User } from 'lucide-react';
import { SegmentedControl, StatTile, StatTileGrid } from '../src';

type View = 'mine' | 'team' | 'ai';

/**
 * A StatTile that is a button (`onSelect`, `active`) and a SegmentedControl with
 * an option `title` and a `brand` option, in the three sizes.
 */
export function StatTileSelect({ dark = false }: { dark?: boolean }) {
  const [view, setView] = useState<View>('mine');
  const options = [
    { value: 'mine', label: 'Mías', title: 'Asignadas a mí' },
    { value: 'team', label: 'Equipo' },
    { value: 'ai', label: 'IA', icon: Sparkles, brand: true },
  ] as const;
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
      <StatTileGrid columns={4}>
        <StatTile
          variant="display"
          label="Asignadas a mí"
          value={9}
          icon={User}
          tone="yellow"
          active={view === 'mine'}
          onSelect={() => setView('mine')}
        />
        <StatTile
          label="Abiertas del equipo"
          value={41}
          icon={Inbox}
          active={view === 'team'}
          onSelect={() => setView('team')}
        />
        <StatTile label="Sin botón" value={3} />
      </StatTileGrid>
      {(['md', 'lg', 'compact'] as const).map((size) => (
        <SegmentedControl<View>
          key={size}
          aria-label={`Vista ${size}`}
          size={size}
          value={view}
          onChange={setView}
          options={options}
        />
      ))}
    </main>
  );
}

/**
 * A 4-column StatTileGrid of tiles with long, truncated labels, inside a grid
 * page (`main` is an auto-sized grid, like an app shell content area).
 */
export function StatTileTruncate({ dark = false }: { dark?: boolean }) {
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
      <StatTileGrid columns={4} data-testid="truncate-grid">
        <StatTile truncateLabel label="Flotillas con documentos vencidos esta semana" value={7} icon={Inbox} tone="amber" />
        <StatTile truncateLabel label="Rutas sin conductor asignado para mañana" value={12} icon={User} />
        <StatTile truncateLabel label="Colocaciones pendientes de aprobación" value={3} hint="revisión" />
        <StatTile truncateLabel label="Corto" value={1} />
      </StatTileGrid>
      <div data-testid="truncate-loose" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <StatTile truncateLabel label="Flotillas con documentos vencidos esta semana" value={7} />
      </div>
    </main>
  );
}
