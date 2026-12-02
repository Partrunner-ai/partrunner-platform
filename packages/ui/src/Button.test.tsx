import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArrowRight, Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Spinner } from './Feedback';
import { IconTile } from './IconTile';
import { Badge } from './Badge';
import { Avatar } from './Avatar';
import { StatusDot } from './StatusDot';

describe('Button', () => {
  it('renders a real button by default', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Guardar</Button>);

    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.className).toContain('pr-btn--primary');
    expect(button.className).toContain('pr-btn--md');

    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('keeps the caller className instead of replacing it', () => {
    render(<Button className="mi-clase">Guardar</Button>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('pr-btn');
    expect(button.className).toContain('mi-clase');
  });

  it('can opt out of tactile press motion', () => {
    render(<Button static>Guardar</Button>);
    expect(screen.getByRole('button').className).toContain('pr-btn--static');
  });

  describe('loading', () => {
    it('blocks interaction and swaps the leading icon for a spinner', async () => {
      const onClick = vi.fn();
      render(
        <Button loading icon={ArrowRight} onClick={onClick}>
          Guardar
        </Button>,
      );

      const button = screen.getByRole('button') as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.dataset.loading).toBe('true');
      expect(button.getAttribute('aria-busy')).toBe('true');
      expect(button.querySelector('.pr-btn__spinner')).not.toBeNull();

      await userEvent.click(button);
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('icon', () => {
    // Both supported icon shapes should render consistently.
    it('sizes a lucide component to the button', () => {
      render(
        <Button size="xs" icon={ArrowRight}>
          Ir
        </Button>,
      );
      const svg = screen.getByRole('button').querySelector('svg');
      expect(svg?.getAttribute('width')).toBe('14');
    });

    it('leaves an already-rendered element exactly as given', () => {
      render(<Button icon={<ArrowRight size={22} data-testid="icono" />}>Ir</Button>);
      // The caller sized it; we must not override that.
      expect(screen.getByTestId('icono').getAttribute('width')).toBe('22');
    });

    it('drops the icon while loading, whichever shape it is', () => {
      render(
        <Button loading icon={<ArrowRight data-testid="icono" />}>
          Ir
        </Button>,
      );
      expect(screen.queryByTestId('icono')).toBeNull();
      expect(screen.getByRole('button').querySelector('.pr-btn__spinner')).not.toBeNull();
    });
  });

  describe('asChild', () => {
    it('renders the child element and keeps the styling', () => {
      render(
        <Button asChild variant="ghost">
          <a href="/rutas">Rutas</a>
        </Button>,
      );

      const link = screen.getByRole('link', { name: 'Rutas' });
      expect(link.tagName).toBe('A');
      expect(link.getAttribute('href')).toBe('/rutas');
      expect(link.className).toContain('pr-btn--ghost');
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('puts the icon inside the slotted element, not beside it', () => {
      render(
        <Button asChild icon={ArrowRight}>
          <a href="/rutas">Rutas</a>
        </Button>,
      );

      const link = screen.getByRole('link');
      // The icon has to be a child of the anchor, or it renders outside the
      // clickable area and outside the button's own box.
      expect(link.querySelector('svg')).not.toBeNull();
      expect(link.textContent).toContain('Rutas');
    });

    it('composes the child handler with ours rather than clobbering it', async () => {
      const order: string[] = [];
      render(
        <Button asChild onClick={() => order.push('button')}>
          <a href="#x" onClick={() => order.push('child')}>
            Rutas
          </a>
        </Button>,
      );

      await userEvent.click(screen.getByRole('link'));
      expect(order).toEqual(['child', 'button']);
    });

    it('expresses disabled for assistive tech, since anchors have no disabled', () => {
      render(
        <Button asChild disabled>
          <a href="/rutas">Rutas</a>
        </Button>,
      );

      const link = screen.getByRole('link');
      expect(link.getAttribute('aria-disabled')).toBe('true');
      expect(link.hasAttribute('disabled')).toBe(false);
    });

    it('forwards the ref to the slotted element', () => {
      const ref = createRef<HTMLButtonElement>();
      render(
        <Button asChild ref={ref}>
          <a href="/rutas">Rutas</a>
        </Button>,
      );
      expect(ref.current?.tagName).toBe('A');
    });
  });
});

describe('the link variant', () => {
  it('carries its own class so the CSS can strip the fill and the padding', () => {
    render(<Button variant="link">Asignarme</Button>);
    const button = screen.getByRole('button', { name: 'Asignarme' });
    expect(button.className).toContain('pr-btn--link');
    expect(button.className).toContain('pr-btn');
  });

  it('is still a button, so it keeps the disabled contract', () => {
    render(
      <Button variant="link" disabled>
        Asignarme
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Asignarme' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('composes with asChild, for when it really is a link', () => {
    render(
      <Button asChild variant="link">
        <a href="/informe">Ver informe</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Ver informe' });
    expect(link.className).toContain('pr-btn--link');
    expect(link.getAttribute('href')).toBe('/informe');
  });
  describe('tone', () => {
    it('adds the tone class on outline and ghost', () => {
      const { rerender } = render(
        <Button variant="outline" tone="danger">Rechazar</Button>,
      );
      expect(screen.getByRole('button').className).toBe(
        'pr-btn pr-btn--outline pr-btn--md pr-btn--tone-danger',
      );
      rerender(<Button variant="ghost" tone="success">Reactivar</Button>);
      expect(screen.getByRole('button').className).toBe(
        'pr-btn pr-btn--ghost pr-btn--md pr-btn--tone-success',
      );
    });

    it('adds no tone class on other variants or for neutral', () => {
      const { rerender } = render(<Button tone="danger">Guardar</Button>);
      expect(screen.getByRole('button').className).toBe('pr-btn pr-btn--primary pr-btn--md');
      rerender(<Button variant="danger" tone="success">Borrar</Button>);
      expect(screen.getByRole('button').className).not.toContain('tone');
      rerender(<Button variant="outline">Cancelar</Button>);
      expect(screen.getByRole('button').className).toBe('pr-btn pr-btn--outline pr-btn--md');
      rerender(<Button variant="outline" tone="neutral">Cancelar</Button>);
      expect(screen.getByRole('button').className).not.toContain('tone');
    });
  });

  describe('align', () => {
    it('adds the start class only for start', () => {
      const { rerender } = render(<Button align="start" fullWidth>Fila</Button>);
      expect(screen.getByRole('button').className).toBe(
        'pr-btn pr-btn--primary pr-btn--md pr-btn--align-start pr-btn--block',
      );
      rerender(<Button align="center">Fila</Button>);
      expect(screen.getByRole('button').className).not.toContain('align');
    });
  });

  describe('element icons', () => {
    const svgOf = () => screen.getByRole('button').querySelector('svg')!;

    it('renders a lucide element exactly as given, with no size prop added', () => {
      render(<Button icon={<Plus />}>Nuevo</Button>);
      // Lucide default; the 16px comes from CSS, not from a cloned prop.
      expect(svgOf().getAttribute('width')).toBe('24');
      expect(svgOf().getAttribute('height')).toBe('24');
    });

    it('wraps only the element icon in the icon slot', () => {
      render(
        <>
          <Button icon={<Plus data-testid="a" />}>Uno</Button>
          <Button icon={ArrowRight}>Dos</Button>
          <Button>
            <Plus data-testid="c" /> Tres
          </Button>
        </>,
      );
      expect(screen.getByTestId('a').parentElement!.className).toBe('pr-btn__icon');
      expect(screen.getByTestId('a').getAttributeNames()).not.toContain('size');
      expect(screen.getByRole('button', { name: 'Dos' }).querySelector('.pr-btn__icon')).toBeNull();
      expect(screen.getByTestId('c').parentElement!.tagName).toBe('BUTTON');
    });

    it('adds no props to an app wrapper component', () => {
      const received: Record<string, unknown>[] = [];
      function AppIcon(props: Record<string, unknown>) {
        received.push(props);
        return <span data-testid="app-icon" />;
      }
      render(<Button icon={<AppIcon tone="x" />}>Nuevo</Button>);
      expect(received[0]).toEqual({ tone: 'x' });
    });

    it('adds no props to a StatusDot', () => {
      const outside = render(<StatusDot tone="success" data-testid="d" />);
      const html = outside.getByTestId('d').outerHTML;
      outside.unmount();
      render(<Button icon={<StatusDot tone="success" data-testid="d" />}>Nuevo</Button>);
      expect(screen.getByTestId('d').outerHTML).toBe(html);
    });

    it('keeps a plain element icon out of the accessibility tree', () => {
      render(<Button icon={<Plus />}>Nuevo</Button>);
      expect(screen.getByRole('button', { name: 'Nuevo' })).toBeTruthy();
      expect(svgOf().getAttribute('aria-hidden')).toBe('true');
    });

    it('keeps the accessible name of an icon-only button', () => {
      render(<Button size="icon" icon={<Plus aria-label="Eliminar" />} />);
      expect(screen.getByRole('button', { name: 'Eliminar' })).toBeTruthy();
      expect(svgOf().getAttribute('aria-hidden')).toBeNull();
    });

    it('does not give the package Spinner a pixel size', () => {
      render(<Button icon={<Spinner data-testid="sp" />}>Nuevo</Button>);
      const sp = screen.getByTestId('sp');
      expect(sp.getAttribute('role')).toBe('status');
      expect(sp.getAttribute('aria-hidden')).toBeNull();
      // md Spinner, as in 2.10.0: 18px, not the button's 16px.
      expect(sp.querySelector('svg')!.getAttribute('width')).toBe('18');
    });

    it('renders package components with their own size scale as outside a Button', () => {
      const outside = render(
        <div>
          <IconTile icon={Plus} data-testid="t" />
          <Badge data-testid="b">Ok</Badge>
          <Avatar name="Ada Lovelace" data-testid="a" />
        </div>,
      );
      const html = (id: string) => outside.getByTestId(id).outerHTML;
      const [t, b, a] = [html('t'), html('b'), html('a')];
      outside.unmount();
      render(
        <>
          <Button icon={<IconTile icon={Plus} data-testid="t" />}>Uno</Button>
          <Button icon={<Badge data-testid="b">Ok</Badge>}>Dos</Button>
          <Button icon={<Avatar name="Ada Lovelace" data-testid="a" />}>Tres</Button>
        </>,
      );
      expect(screen.getByTestId('t').outerHTML).toBe(t);
      expect(screen.getByTestId('b').outerHTML).toBe(b);
      expect(screen.getByTestId('a').outerHTML).toBe(a);
      expect(t).not.toContain('--16');
    });

    it('keeps an explicit size prop on the element', () => {
      render(<Button icon={<Plus size={20} />}>Nuevo</Button>);
      expect(svgOf().getAttribute('width')).toBe('20');
    });

    it('keeps an app size class on the element', () => {
      render(<Button icon={<Plus className="size-5" />}>Nuevo</Button>);
      expect(svgOf().getAttribute('class')).toContain('size-5');
    });

    it('leaves a raw svg untouched', () => {
      render(
        <Button icon={<svg data-testid="raw" width="30" height="30" />}>Nuevo</Button>,
      );
      const raw = screen.getByTestId('raw');
      expect(raw.getAttribute('width')).toBe('30');
      expect(raw.getAttribute('aria-hidden')).toBeNull();
    });
  });
});
