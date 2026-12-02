import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../src';

/** Button tones, start alignment and element icon sizes, for light and dark. */
export function ButtonTone({ dark = false }: { dark?: boolean }) {
  return (
    <main
      className={dark ? 'dark' : undefined}
      style={{
        display: 'grid',
        gap: 12,
        padding: 24,
        width: 360,
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="outline" tone="danger">Rechazar</Button>
        <Button variant="outline" tone="success">Reactivar</Button>
        <Button variant="outline">Neutro</Button>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="ghost" tone="danger">Desactivar</Button>
        <Button variant="ghost" tone="success">Activar</Button>
      </div>
      <Button variant="outline" fullWidth align="start">Alineado al inicio</Button>
      <style>{'.size-5{width:20px;height:20px}.h-5{height:20px}.w-5{width:20px}.icon-20{width:20px;height:20px}'}</style>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button icon={<Plus />}>Sin tamaño</Button>
        <Button icon={<Plus className="size-5" />}>Clase de la app</Button>
        <Button icon={<Plus className="h-5 w-5" />}>Clase h w</Button>
        <Button icon={<Plus size={20} />}>Prop size</Button>
        <Button size="xs" icon={<Plus />}>XS</Button>
        {/* An app rule of equal specificity that loads after the package stylesheet. */}
        <Button icon={<Plus className="icon-20" />}>Clase propia (carga después)</Button>
        <Button>
          <Plus /> Hijo
        </Button>
        <Button size="icon" aria-label="Borrar">
          <Trash2 />
        </Button>
        <Button asChild>
          <a href="#x">
            <Plus /> Enlace
          </a>
        </Button>
      </div>
    </main>
  );
}
