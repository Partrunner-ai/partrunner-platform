import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar, ProgressRing } from './Progress';

describe('ProgressRing', () => {
  it('announces the rounded percentage by default', () => {
    render(<ProgressRing value={66.6} />);
    expect(screen.getByRole('img', { name: '67%' })).toBeTruthy();
    expect(screen.getByText('67%')).toBeTruthy();
  });

  it('clamps out-of-range values instead of distorting the ring', () => {
    render(<ProgressRing value={140} />);
    expect(screen.getByRole('img', { name: '100%' })).toBeTruthy();
  });

  it('can drop the centre label while keeping the accessible name', () => {
    render(<ProgressRing value={30} showValue={false} label="Expediente 30%" />);
    expect(screen.getByRole('img', { name: 'Expediente 30%' })).toBeTruthy();
    expect(screen.queryByText('30%')).toBeNull();
  });

  it('strokes the value arc with the brand sweep', () => {
    const { container } = render(<ProgressRing value={50} />);
    const value = container.querySelector('.pr-progress-ring__value');
    expect(value!.getAttribute('stroke')).toMatch(/^url\(#/);
  });
});

describe('ProgressBar', () => {
  it('exposes the value through the progressbar role', () => {
    render(<ProgressBar value={40} label="Documentos" />);
    const bar = screen.getByRole('progressbar', { name: 'Documentos' });
    expect(bar.getAttribute('aria-valuenow')).toBe('40');
  });

  it('turns success on completion by default', () => {
    render(<ProgressBar value={100} />);
    expect(screen.getByRole('progressbar').className).toContain('pr-progress-bar--complete');
  });

  it('keeps the accent when completion has no meaning', () => {
    render(<ProgressBar value={100} completeTone={false} />);
    expect(screen.getByRole('progressbar').className).not.toContain('pr-progress-bar--complete');
  });

  it('adds a tone class only for non-default tones', () => {
    const { rerender } = render(<ProgressBar value={40} />);
    expect(screen.getByRole('progressbar').className).not.toMatch(/--(danger|warning|success)/);
    for (const tone of ['danger', 'warning', 'success'] as const) {
      rerender(<ProgressBar value={40} tone={tone} />);
      expect(screen.getByRole('progressbar').className).toContain(`pr-progress-bar--${tone}`);
    }
  });

  it('scales the fill and the aria range to max', () => {
    render(<ProgressBar value={3} max={4} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-label')).toBe('75%');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('75%');
  });

  it('keeps 0 to 100 when max is not set or is invalid', () => {
    const { rerender } = render(<ProgressBar value={40} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('100');
    rerender(<ProgressBar value={40} max={0} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('100');
  });
});
