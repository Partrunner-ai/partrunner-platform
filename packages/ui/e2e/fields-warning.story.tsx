import { Input, Select, Textarea } from '../src';

/** Warning, read-only, affix box and resize none, for light and dark. */
export function FieldsWarning({ dark = false }: { dark?: boolean }) {
  return (
    <main
      className={dark ? 'dark' : undefined}
      style={{
        display: 'grid',
        gap: 16,
        padding: 24,
        width: 360,
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <Input label="Editable" defaultValue="Editable" />
      <Input label="Folio" defaultValue="F-0042" warning="Ese folio se usó antes" />
      <Select
        label="Tipo"
        options={[{ value: 'a', label: 'Conductor' }]}
        warning="El tipo cambia el precio"
      />
      <Textarea label="Notas" defaultValue="Texto" warning="Revisa el texto" resize="none" />
      <Input label="Cliente" defaultValue="Coppel" readOnly />
      <Input label="Monto (MXN)" defaultValue="1,250.00" leading="$" affix="box" />
    </main>
  );
}
