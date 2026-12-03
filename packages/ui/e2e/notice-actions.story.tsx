import { Button, Notice } from '../src';

/**
 * `before` turns the 2.12 action alignment rules off with a later stylesheet, so a
 * review can see the old layout beside the new one. Tests use the default.
 */
const BEFORE = `
.notice-before .pr-notice__actions { margin-block: 0; min-height: 0; }
.notice-before .pr-notice--md { row-gap: 8px; padding-block: 12px; }
.notice-before .pr-notice--sm { row-gap: 4px; padding-block: 8px; }
`;

export function NoticeActions({
  dark = false,
  width = 720,
  before = false,
}: {
  dark?: boolean;
  width?: number;
  before?: boolean;
}) {
  return (
    <main
      className={[dark ? 'dark' : null, before ? 'notice-before' : null].filter(Boolean).join(' ') || undefined}
      style={{
        display: 'grid',
        gap: 12,
        padding: 24,
        width,
        boxSizing: 'border-box',
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      {before ? <style>{BEFORE}</style> : null}
      <Notice
        data-testid="sm-one-line"
        tone="danger"
        size="sm"
        role="status"
        actions={
          <Button type="button" variant="ghost" size="sm">
            Reintentar
          </Button>
        }
      >
        No pudimos cargar la cobertura de cierre.
      </Notice>
      <Notice
        data-testid="md-one-line"
        tone="warning"
        actions={
          <Button type="button" variant="outline" size="sm">
            Revisar
          </Button>
        }
      >
        Faltan 3 constancias fiscales para liberar el pago.
      </Notice>
      <Notice
        data-testid="md-title-body"
        tone="info"
        title="Pago de la semana 47 retenido"
        actions={
          <Button type="button" variant="outline" size="sm">
            Ver detalle
          </Button>
        }
      >
        Falta la constancia de situación fiscal vigente. Cuando la flota la suba, Finanzas libera
        el pago en la siguiente corrida y el aviso desaparece de esta página.
      </Notice>
      <Notice
        data-testid="sm-dismiss"
        tone="success"
        size="sm"
        onDismiss={() => undefined}
        actions={
          <Button type="button" variant="ghost" size="sm">
            Deshacer
          </Button>
        }
      >
        Guardamos el plan de pagos.
      </Notice>
      <Notice
        data-testid="md-two-actions"
        tone="neutral"
        actions={
          <>
            <Button type="button" variant="ghost" size="sm">
              Descartar
            </Button>
            <Button type="button" variant="primary" size="sm">
              Publicar
            </Button>
          </>
        }
      >
        Hay un borrador sin publicar.
      </Notice>
      <Notice
        data-testid="md-lg-button"
        tone="info"
        actions={
          <Button type="button" variant="outline" size="lg">
            Abrir reporte
          </Button>
        }
      >
        Hay un reporte nuevo.
      </Notice>
      <Notice
        data-testid="sm-title-body"
        tone="info"
        size="sm"
        title="Pago retenido"
        actions={
          <Button type="button" variant="outline" size="sm">
            Ver detalle
          </Button>
        }
      >
        Falta la constancia de situación fiscal vigente. Cuando la flota la suba, Finanzas libera
        el pago en la siguiente corrida y el aviso desaparece de esta página.
      </Notice>
      <Notice data-testid="no-actions" tone="info" size="sm">
        Sin acciones: este aviso no cambia.
      </Notice>
    </main>
  );
}
