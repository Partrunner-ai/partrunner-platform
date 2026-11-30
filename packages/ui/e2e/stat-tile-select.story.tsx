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
