import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sparkline } from './Sparkline';

describe('Sparkline', () => {
  it('draws one polyline with a point for each value', () => {
    const { container } = render(<Sparkline data={[1, 3, 2, 5]} />);
    const points = container.querySelector('polyline')!.getAttribute('points')!.split(' ');
    expect(points).toHaveLength(4);
  });

  it('is decorative without a label and an image with one', () => {
    const { container, rerender } = render(<Sparkline data={[1, 2]} />);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    rerender(<Sparkline data={[1, 2]} label="Tendencia" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Tendencia');
  });

  it('draws nothing for fewer than two finite points', () => {
    const { container } = render(<Sparkline data={[4, Number.NaN]} />);
    expect(container.firstChild).toBeNull();
  });

  it('draws a flat series in the middle', () => {
    const { container } = render(<Sparkline data={[2, 2, 2]} height={20} />);
    const ys = container.querySelector('polyline')!.getAttribute('points')!.split(' ').map((p) => p.split(',')[1]);
    expect(new Set(ys)).toEqual(new Set(['10.00']));
  });
});
