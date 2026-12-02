import { renderStatTile, type StatTileMarkupProps } from '../StatTile';
import type { WithoutHandlers } from './props';

/**
 * `StatTile` props on the server entry. Same as the client props, except that
 * `icon` is an element (`icon={<Truck />}`), not a component (`icon={Truck}`),
 * and there are no event handlers (`onClick`, `onSelect`, ...) and no `active`.
 */
export type StatTileProps = WithoutHandlers<Omit<StatTileMarkupProps, 'active'>>;

/**
 * Server-safe `StatTile`: the same markup and classes as the client tile, as a
 * plain function with no hooks and no ref. Render it from a Server Component.
 */
export function StatTile(props: StatTileProps) {
  return renderStatTile(props);
}
