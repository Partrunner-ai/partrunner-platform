import { fireEvent, render } from '@testing-library/react';
import { TrendingUp, Truck } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { StatTile } from './StatTile';

describe('StatTile', () => {
  it('renders label and value', () => {
    const { getByText } = render(<StatTile label="Flotillas" value={42} />);
    expect(getByText('Flotillas')).toBeDefined();
    expect(getByText('42')).toBeDefined();
  });

  it('defaults to the neutral tone class', () => {
    const { container } = render(<StatTile label="Flotillas" value={42} />);
    const root = container.firstElementChild!;
    expect(root.className).toContain('pr-stat-tile--neutral');
    expect(root.className).toContain('pr-stat-tile');
  });

  it('renders the tone modifier for each tone', () => {
    const tones = ['yellow', 'amber', 'blue', 'purple', 'green', 'rose'] as const;
    for (const tone of tones) {
      const { container } = render(<StatTile label="x" value={1} tone={tone} />);
      expect(container.firstElementChild!.className).toContain(`pr-stat-tile--${tone}`);
    }
  });

  it('renders the icon inside the tone chip', () => {
    const { container } = render(<StatTile label="x" value={1} icon={Truck} tone="green" />);
    const chip = container.querySelector('.pr-stat-tile__icon')!;
    expect(chip).not.toBeNull();
    expect(chip.querySelector('svg')).not.toBeNull();
    expect(chip.className).not.toContain('pr-stat-tile__icon--');
  });

  it('hides the icon chip when no icon is given', () => {
    const { container } = render(<StatTile label="x" value={1} />);
    expect(container.querySelector('.pr-stat-tile__icon')).toBeNull();
  });

  it('renders a positive trend with the up modifier and a leading plus', () => {
    const { container, getByText } = render(
      <StatTile label="x" value={1} trendValue={12.5} />,
    );
    const chip = container.querySelector('.pr-stat-tile__trend--up')!;
    expect(chip).not.toBeNull();
    expect(chip.querySelector('svg')).not.toBeNull();
    expect(getByText('+12.5%')).toBeDefined();
  });

  it('renders a negative trend with the down modifier and no plus', () => {
    const { container, getByText } = render(
      <StatTile label="x" value={1} trendValue={-3} />,
    );
    expect(container.querySelector('.pr-stat-tile__trend--down')).not.toBeNull();
    expect(getByText('-3%')).toBeDefined();
  });

  it('renders the trend unit given, for example percentage points', () => {
    const { container } = render(<StatTile label="x" value={1} trendValue={4} trendUnit=" pp" />);
    expect(container.querySelector('.pr-stat-tile__trend')!.textContent).toBe('+4 pp');
  });

  it('hides the whole meta row when trend is null and no footer is given', () => {
    const { container } = render(
      <StatTile label="x" value={1} trendValue={null} />,
    );
    expect(container.querySelector('.pr-stat-tile__meta')).toBeNull();
  });

  it('renders the meta row for a footer alone, without a trend chip', () => {
    const { container, getByText } = render(
      <StatTile label="x" value={1} footer="vs. semana pasada" />,
    );
    expect(container.querySelector('.pr-stat-tile__meta')).not.toBeNull();
    expect(container.querySelector('.pr-stat-tile__trend')).toBeNull();
    expect(getByText('vs. semana pasada')).toBeDefined();
  });

  it('renders the hint line when provided', () => {
    const { getByText } = render(<StatTile label="x" value={1} hint="últimos 30 días" />);
    expect(getByText('últimos 30 días')).toBeDefined();
  });

  it('treats a non-finite trend as absent', () => {
    const { container } = render(
      <StatTile label="x" value={1} trendValue={Number.NaN} />,
    );
    expect(container.querySelector('.pr-stat-tile__trend')).toBeNull();
  });

  it('smoke: renders with an icon and trend together', () => {
    const { container } = render(
      <StatTile label="x" value={1} icon={TrendingUp} trendValue={4} tone="blue" />,
    );
    expect(container.querySelector('.pr-stat-tile__trend--up')).not.toBeNull();
    expect(container.querySelector('.pr-stat-tile__icon')).not.toBeNull();
  });

  it('keeps the default variant without a display class', () => {
    const { container } = render(<StatTile label="x" value={1} tone="blue" />);
    expect(container.firstElementChild!.className).toBe('pr-stat-tile pr-stat-tile--blue');
  });

  it('adds the display modifier for variant="display" next to the tone', () => {
    const { container } = render(
      <StatTile label="Vencidas" value={7} tone="rose" variant="display" className="extra" />,
    );
    expect(container.firstElementChild!.className).toBe(
      'pr-stat-tile pr-stat-tile--rose pr-stat-tile--display extra',
    );
    expect(container.querySelector('.pr-stat-tile__value')?.textContent).toBe('7');
  });

  it('stays a div without onSelect, with no button classes', () => {
    const { container } = render(<StatTile label="x" value={1} active />);
    const root = container.firstElementChild!;
    expect(root.tagName).toBe('DIV');
    expect(root.hasAttribute('aria-pressed')).toBe(false);
    expect(root.className).toBe('pr-stat-tile pr-stat-tile--neutral');
  });

  it('renders a button with aria-pressed and calls onSelect on click', () => {
    const onSelect = vi.fn();
    const { getByRole } = render(
      <StatTile label="Mías" value={3} tone="yellow" onSelect={onSelect} />,
    );
    const button = getByRole('button', { name: /Mías/ });
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.className).toBe('pr-stat-tile pr-stat-tile--yellow pr-stat-tile--button');
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('marks the active button and keeps both variants and every tone working', () => {
    const tones = ['yellow', 'amber', 'blue', 'purple', 'green', 'rose', 'neutral'] as const;
    for (const variant of ['default', 'display'] as const) {
      for (const tone of tones) {
        const { getByRole, unmount } = render(
          <StatTile label="x" value={1} tone={tone} variant={variant} active onSelect={() => {}} />,
        );
        const button = getByRole('button');
        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(button.className).toContain(`pr-stat-tile--${tone}`);
        expect(button.className).toContain('pr-stat-tile--active');
        expect(button.className.includes('pr-stat-tile--display')).toBe(variant === 'display');
        unmount();
      }
    }
  });

  it('keeps an onClick the caller passes next to onSelect', () => {
    const onClick = vi.fn();
    const onSelect = vi.fn();
    const { getByRole } = render(<StatTile label="x" value={1} onClick={onClick} onSelect={onSelect} />);
    fireEvent.click(getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('holds no div or p inside the button, so the markup is valid', () => {
    const { getByRole } = render(
      <StatTile label="x" value={1} hint="h" icon={Truck} trendValue={2} footer="f" onSelect={() => {}} />,
    );
    const button = getByRole('button');
    expect(button.querySelector('div, p')).toBeNull();
    expect(button.querySelector('span.pr-stat-tile__label')).not.toBeNull();
    expect(button.querySelector('span.pr-stat-tile__footer')).not.toBeNull();
  });
});

describe('StatTile truncateLabel', () => {
  it('adds the class and a title with the full string label', () => {
    const { getByText } = render(
      <StatTile label="Flotillas con documentos vencidos" value={3} truncateLabel />,
    );
    const label = getByText('Flotillas con documentos vencidos');
    expect(label.getAttribute('title')).toBe('Flotillas con documentos vencidos');
    expect(label.closest('.pr-stat-tile')?.className).toContain('pr-stat-tile--truncate-label');
  });

  it('sets no title for a node label, and nothing by default', () => {
    const node = render(<StatTile label={<b>Flotillas</b>} value={3} truncateLabel />);
    expect(node.container.querySelector('.pr-stat-tile__label')?.hasAttribute('title')).toBe(false);
    const plain = render(<StatTile label="Flotillas" value={3} />);
    expect(plain.container.querySelector('.pr-stat-tile__label')?.hasAttribute('title')).toBe(false);
    expect(plain.container.querySelector('.pr-stat-tile')?.className).not.toContain('truncate');
  });
});

describe('StatTile inverse and trend', () => {
  it('renders the inverse tone class', () => {
    const { container } = render(<StatTile label="x" value={1} tone="inverse" />);
    expect(container.firstElementChild!.className).toContain('pr-stat-tile--inverse');
  });

  it('draws the sparkline inline under the value by default', () => {
    const { container } = render(<StatTile label="x" value={1} trendData={[1, 2, 3]} />);
    expect(container.querySelector('.pr-stat-tile__spark polyline')).not.toBeNull();
    expect(container.querySelector('.pr-stat-tile__spark--bg')).toBeNull();
    expect(container.firstElementChild!.className).not.toContain('pr-stat-tile--spark-bg');
  });

  it('draws the sparkline behind the content with trendAsBackground', () => {
    const { container } = render(<StatTile label="x" value={1} trendData={[1, 2, 3]} trendAsBackground />);
    expect(container.querySelector('.pr-stat-tile__spark--bg polyline')).not.toBeNull();
    expect(container.firstElementChild!.className).toContain('pr-stat-tile--spark-bg');
  });

  it('draws nothing without two points', () => {
    const { container } = render(<StatTile label="x" value={1} trendData={[1]} />);
    expect(container.querySelector('.pr-sparkline')).toBeNull();
  });
});
