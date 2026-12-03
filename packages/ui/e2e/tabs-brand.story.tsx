import { Building2, Eye, GanttChart, LayoutGrid, Save, Users } from 'lucide-react';
import { useState } from 'react';
import { SegmentedControl, Tabs, TabsContent, TabsList, TabsTrigger } from '../src';

/** A default md and a line list with a bare 24x24 icon: the icon keeps its size. */
export function TabsDefaultIcon() {
  return (
    <main style={{ display: 'grid', gap: 12, padding: 24 }}>
      <Tabs defaultValue="a">
        <TabsList aria-label="Predeterminado">
          <TabsTrigger value="a"><Users aria-hidden />Flotas</TabsTrigger>
        </TabsList>
      </Tabs>
      <Tabs defaultValue="a">
        <TabsList variant="line" aria-label="Línea">
          <TabsTrigger value="a"><Users aria-hidden />Flotas</TabsTrigger>
        </TabsList>
      </Tabs>
    </main>
  );
}

const caption = { margin: 0, fontSize: 12, color: 'var(--pr-fg-muted)' } as const;

/** The brand SegmentedControl that Ventas uses to switch views, beside the brand Tabs. */
export function TabsBrand({ dark = false, width = 960 }: { dark?: boolean; width?: number }) {
  const [view, setView] = useState('company');
  const [lines, setLines] = useState('cards');
  return (
    <main
      className={dark ? 'dark' : undefined}
      style={{
        display: 'grid',
        gap: 20,
        gridTemplateColumns: 'minmax(0, 1fr)',
        padding: 24,
        width,
        boxSizing: 'border-box',
        background: 'var(--pr-bg)',
        color: 'var(--pr-fg)',
        fontFamily: 'var(--pr-font-body)',
      }}
    >
      <section data-testid="pair-md" style={{ display: 'grid', gap: 8, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <p style={caption}>SegmentedControl brand (md)</p>
        <SegmentedControl
          aria-label="Vista de proyecciones (segmented)"
          value={view}
          onChange={setView}
          options={[
            { value: 'company', label: 'COMPANY', icon: Building2, brand: true },
            { value: 'sales', label: 'Sales / CS', icon: Users, brand: true },
            { value: 'forecast', label: 'Captura Forecast', icon: Save, brand: true },
          ]}
        />
        <p style={caption}>Tabs variant=&quot;brand&quot; (md)</p>
        <Tabs value={view} onValueChange={setView}>
          <TabsList variant="brand" aria-label="Vista de proyecciones">
            <TabsTrigger value="company">
              <Building2 aria-hidden />
              COMPANY
            </TabsTrigger>
            <TabsTrigger value="sales">
              <Users aria-hidden />
              Sales / CS
            </TabsTrigger>
            <TabsTrigger value="forecast">
              <Save aria-hidden />
              Captura Forecast
            </TabsTrigger>
          </TabsList>
          <TabsContent value="company">Tablero por cliente</TabsContent>
          <TabsContent value="sales">Tablero por ejecutivo</TabsContent>
          <TabsContent value="forecast">Captura del forecast</TabsContent>
        </Tabs>
      </section>

      <section data-testid="pair-compact" style={{ display: 'grid', gap: 8, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <p style={caption}>SegmentedControl brand (compact)</p>
        <SegmentedControl
          aria-label="Vista de líneas (segmented)"
          size="compact"
          value={lines}
          onChange={setLines}
          options={[
            { value: 'cards', label: 'Tarjetas por CEDIS', icon: LayoutGrid, brand: true },
            { value: 'timeline', label: 'Línea de tiempo', icon: GanttChart, brand: true },
            { value: 'client', label: 'Vista cliente', icon: Eye, brand: true },
          ]}
        />
        <p style={caption}>Tabs variant=&quot;brand&quot; size=&quot;compact&quot;</p>
        <Tabs value={lines} onValueChange={setLines}>
          <TabsList variant="brand" size="compact" aria-label="Vista de líneas">
            <TabsTrigger value="cards">
              <LayoutGrid aria-hidden />
              Tarjetas por CEDIS
            </TabsTrigger>
            <TabsTrigger value="timeline">
              <GanttChart aria-hidden />
              Línea de tiempo
            </TabsTrigger>
            <TabsTrigger value="client">
              <Eye aria-hidden />
              Vista cliente
            </TabsTrigger>
          </TabsList>
          <TabsContent value="cards">Tarjetas</TabsContent>
          <TabsContent value="timeline">Línea de tiempo</TabsContent>
          <TabsContent value="client">Vista cliente</TabsContent>
        </Tabs>
      </section>

      <section data-testid="others" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, minWidth: 0 }}>
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <p style={caption}>Tabs default size=&quot;compact&quot;</p>
          <Tabs defaultValue="a">
            <TabsList size="compact" aria-label="Compacto por defecto">
              <TabsTrigger value="a">Resumen</TabsTrigger>
              <TabsTrigger value="b">Historial</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <p style={caption}>Tabs brand vertical</p>
          <Tabs defaultValue="a" orientation="vertical">
            <TabsList variant="brand" aria-label="Vertical">
              <TabsTrigger value="a">
                <Building2 aria-hidden />
                Company
              </TabsTrigger>
              <TabsTrigger value="b">
                <Users aria-hidden />
                Sales
              </TabsTrigger>
              <TabsTrigger value="c" disabled>
                <Save aria-hidden />
                Forecast
              </TabsTrigger>
            </TabsList>
            <TabsContent value="a">Panel Company</TabsContent>
            <TabsContent value="b">Panel Sales</TabsContent>
          </Tabs>
        </div>
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <p style={caption}>Tabs default (sin cambio)</p>
          <Tabs defaultValue="a">
            <TabsList aria-label="Por defecto">
              <TabsTrigger value="a">Conversación</TabsTrigger>
              <TabsTrigger value="b">Perfil</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </section>
    </main>
  );
}
