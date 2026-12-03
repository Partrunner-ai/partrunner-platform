import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './Feedback';

describe('EmptyState titleAs', () => {
  it('renders the title as a p by default', () => {
    const { container } = render(<EmptyState title="Sin datos" />);
    expect(container.querySelector('p.pr-empty__title')?.textContent).toBe('Sin datos');
  });

  it('renders a real heading with the same class', () => {
    const { getByRole } = render(<EmptyState title="Sin datos" titleAs="h3" />);
    const heading = getByRole('heading', { level: 3, name: 'Sin datos' });
    expect(heading.className).toBe('pr-empty__title');
  });
});
