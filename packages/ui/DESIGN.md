# Design manual for agents

How to build a PartRunner screen with `@partrunner-ai/ui`. Read this file before you write or
change a screen. In an app it is at `node_modules/@partrunner-ai/ui/DESIGN.md`.

This file describes the package version it ships with. If a component named here is not exported
by the version the app has installed, upgrade the package first. Do not build a local copy.

The visual language (palette, radii, shadows, type faces) is in `docs/crystal-guide.md` of the
platform repository. You do not need it to build a screen: the components already apply it.

## The rule

A screen is a **recipe** filled with **package components**. You do not write CSS for a screen.
If you write a class for colour or type, a `style`, a `<table>`, or a colour value, stop: a
component does that job.

## 1. Work method

Do these five steps in order. Do not start with code.

1. **Write the job in one sentence.** "A Finance analyst finds the fleets with an unpaid charge and
   makes a payment plan for one." The sentence names the person, the thing they look for, and the
   one action that matters most. That action is the screen's primary action.
2. **Pick one recipe** from section 2. If none fits, pick the nearest and change the least.
3. **Copy the recipe's full example** from `recipes/` in this package and fill it from the
   component table in section 3. Use the app's existing data and text.
4. **Write every state** from section 5: loading, empty, error, no permission.
5. **Look at the screen.** Run it, take a screenshot at 1440 px and at 390 px, and answer the
   checklist in section 8. Fix each "no". A screen you did not look at is not finished.

When you change an existing screen: keep its content, its flow and its words. Change the
structure only where a rule in this manual is broken.

## 2. Recipes

Each recipe has a full example that compiles, with all four states, in this package:

| Recipe | Use it when | Full example |
|---|---|---|
| List page | the person finds records, then acts on one | `recipes/list-page.md` |
| Inbox | the person works through many records, one open at a time | `recipes/inbox.md` |
| Record page | the person reads one record and acts on it | `recipes/record-page.md` |
| Form | the person creates or changes one record | `recipes/form.md` |
| Work queue | the person makes the same decision on many records | `recipes/work-queue.md` |

The skeletons below show the structure only. Take prop details from the full example.
`recipes/states.md` shows the four states of section 5 on one region. `recipes/feedback.md` shows
the four feedback channels of section 5 on one screen.
`Page` spaces its direct children. Inside any other container use `Stack` for the gaps.

### 2.1 List page

```tsx
<Page>
  <PageHeader title="Colocadas" actions={<Button variant="primary">Nueva colocada</Button>} />
  <StatTileGrid columns={4}>…</StatTileGrid>            {/* optional, at most 4 tiles */}
  <FilterChipRow aria-label="Estado">…</FilterChipRow>  {/* optional, one field, ≤ 7 values */}
  <Toolbar>
    <SearchField aria-label="Buscar" placeholder="Buscar conductor o placa" />
    <DateRangeFilter aria-label="Ventana de fechas" value={range} onChange={setRange}
      presets={DATE_PRESETS} labels={DATE_LABELS} locale="es-MX" size="sm" />
    <MultiSelect variant="filter" aria-label="Filtrar por proyecto" placeholder="Proyecto"
      options={PROJECTS} value={projects} onChange={setProjects} />
  </Toolbar>
  <TableFrame title="Colocadas" count={total}
    footer={<Pagination aria-label="Paginación" page={page} pageSize={25} totalItems={total}
      onPageChange={setPage}
      labels={{ previous: 'Página anterior', next: 'Página siguiente',
        summary: ({ start, end, totalItems }) => `${start}–${end} de ${totalItems}` }} />}>
    <Table<Placement> bare label="Colocadas" rows={rows} getRowKey={(row) => row.id}
      loading={loading} empty={<EmptyState title="Sin colocadas en esta ventana" />}
      columns={[
        { key: 'driver', header: 'Conductor' },
        { key: 'date', header: 'Fecha', render: (row) => formatDate(row.date), hideOnMobile: true },
        { key: 'rate', header: 'Tarifa semanal', numeric: true, render: (row) => formatMoney(row.rate) },
        { key: 'status', header: 'Estado', render: (row) => <Badge tone={TONE[row.status]}>{LABEL[row.status]}</Badge> },
      ]} />
  </TableFrame>
</Page>
```

`Pagination`, `DateRangeFilter` and `MultiSelect` have English default labels: always pass the
Spanish ones. On a phone a table keeps 2 or 3 columns: set `hideOnMobile` on the rest.

### 2.2 Inbox

Use it for conversations, cases, tickets and document review. The list stays visible while the
person reads one record.

```tsx
<Page width="wide">
  <PageHeader title="Bandeja de flotas" />
  <Toolbar>
    <FilterChipRow aria-label="Vista">
      <FilterChip active={view === 'reply'} count={counts.reply} onClick={() => setView('reply')}>
        Esperan respuesta</FilterChip>
      <FilterChip active={view === 'overdue'} count={counts.overdue} tone="danger" dot
        onClick={() => setView('overdue')}>Vencidas</FilterChip>
      …
    </FilterChipRow>
    <ToolbarSpacer />
    <MultiSelect variant="filter" aria-label="Atiende" placeholder="Atiende"
      options={PEOPLE} value={people} onChange={setPeople} />
  </Toolbar>
  <SplitView
    listLabel="Flotas"
    listHeader={<SearchField aria-label="Buscar flota" placeholder="Buscar flota" />}
    list={
      <ItemList aria-label="Flotas">
        {fleets.map((fleet) => (
          <ItemRow key={fleet.id} selected={fleet.id === openId}
            tone={fleet.urgency ?? undefined} unread={fleet.nextStep === 'reply'}
            leading={<Avatar name={fleet.name} size="sm" tone={toneFromString(fleet.id)} decorative />}
            title={fleet.name}
            description={<><strong>{fleet.lastSpeaker}:</strong> {fleet.lastMessage}</>}
            meta={fleet.lastSeen}
            footer={<>
              {fleet.urgency ? <Badge tone={fleet.urgency} size="sm">{fleet.signal}</Badge> : null}
              2 aclaraciones · 1 chat · Atiende Ana Ruiz
            </>}
            href={`/bandeja?f=${fleet.id}`} LinkComponent={Link} />   {/* or onClick */}
        ))}
      </ItemList>
    }
    detailLabel="Conversación"
    detailOpen={openId != null}
    onBack={() => router.push('/bandeja')}
    detail={
      fleet == null
        ? <EmptyState icon={Inbox} title="Elige una flota" description="Aquí ves todo lo que tiene abierto." />
        : <Stack>
            <SectionHeading title={fleet.name} description={fleet.rfc}
              actions={<Button variant="secondary">Marcar resuelta</Button>} />
            <Tabs defaultValue="chat">
              <TabsList>
                <TabsTrigger value="chat">Conversación</TabsTrigger>
                <TabsTrigger value="cases">Aclaraciones</TabsTrigger>
                <TabsTrigger value="profile">Perfil</TabsTrigger>
              </TabsList>
              <TabsContent value="chat">…</TabsContent>
              <TabsContent value="cases">…</TabsContent>
              <TabsContent value="profile"><DetailList layout="inline">…</DetailList></TabsContent>
            </Tabs>
          </Stack>
    }
  />
</Page>
```

- When the open record is in the URL, the row is a link: `href` and the router's `LinkComponent`.
  Use `onClick` only when the selection is local state.
- An inbox for work is a ticket desk. Each row answers four questions: who (the `Avatar` and the
  title), what was said last and by whom (the description starts with the speaker: «Flota:»,
  «Soporte:», «Asistente:»), how long it waits (a `Badge` at the start of the `footer`), and what is open
  and who has it (the text of the `footer`). The time of the last message is the `meta`. Do not
  use `trailing` in a ticket desk: a badge there pushes the time and cuts the title.
- `density="compact"` is for a dense work queue: three text lines in 59 px a row (60 px with the
  divider), 62 px when the footer starts with a `sm` `Badge` (63 px with the divider). Use the default `comfortable` for a short list. The footer of a compact row takes a `sm`
  `Badge`; a `md` badge makes the row 64 px (65 px with the divider). An app must not restyle the row parts
  (`.pr-item-row__*`): the package gives the rhythm.
- Give each record one next step: ours to reply, ours to work, or theirs. Sort in that order.
  Urgency colour (`tone` on the row and on the badge) shows only when the next step is ours. A
  record that waits for the other side stays quiet.
- Filters go in a `Toolbar` above the `SplitView`: quick views with counts as `FilterChip`s,
  people and reasons as `MultiSelect variant="filter"`. The list heading shows the count
  («5 de 63 flotas»).
- In a conversation, every message shows who speaks: an `Avatar` and the name once for each
  group of messages. A person and a bot never look the same: use a different bubble tint and
  name. An event in the thread («Aclaración abierta») is a centred line with a `Badge` and a
  link, not a message bubble.
- More than 20 rows need a `SearchField` in `listHeader`.
- Items inside the detail pane are not cards (the pane already has a border). Use
  `SectionHeading`, `DetailList`, `Disclosure` and `Separator`.
- Chat bubbles and the message composer have no package component yet. They are the one place
  where app CSS is allowed: `--pr-*` tokens only, no `font-size`, no colour values.

### 2.3 Record page

```tsx
<Page>
  <PageHeader title={fleet.name} subtitle={`${fleet.rfc} · ${fleet.city}`}
    actions={<><Button variant="secondary">Editar datos</Button>
               <Button variant="primary">Crear plan de pago</Button></>} />
  {held ? <Notice tone="warning" title="Pago de la semana 47 retenido"
    actions={<Button variant="secondary" size="sm">Ver pagos</Button>}>
    Falta la constancia de situación fiscal vigente.</Notice> : null}
  <Card>
    <SectionHeading title="Datos generales" />
    <DetailList columns={3}>
      <DetailItem label="RFC">{fleet.rfc}</DetailItem>
      <DetailItem label="Régimen fiscal">{fleet.regime}</DetailItem>
      <DetailItem label="Saldo a cargo" numeric>{formatMoney(fleet.balance)}</DetailItem>
    </DetailList>
  </Card>
  <Tabs defaultValue="routes">…</Tabs>   {/* related lists: each panel is a TableFrame */}
</Page>
```

A record shown as a card in a list of cards (a payment plan, a case) has this order inside one
`Card`: `SectionHeading` (title, one `Badge` for the state) → `DetailList` → a `Table bare` if
the record has lines → one row of actions at the bottom (one primary, the rest in a
`DropdownMenu`). A `Table bare` inside a `Card` is not a nested box.

### 2.4 Form

- Up to 6 fields and no navigation away: `Dialog` (`size="md"`), actions in `footer`.
- A record edited beside its list: a `Sheet` on the right (`SheetRoot`, `SheetContent`).
- More than 6 fields or several sections: a page with `Page width="narrow"`.

```tsx
<Dialog open={open} onClose={close} title="Nuevo plan de pago"
  description="Define cuánto y en cuántas semanas se cobra el saldo."
  footer={<><Button variant="secondary" onClick={close}>Cancelar</Button>
            <Button variant="primary" loading={saving} onClick={save}>Crear plan</Button></>}>
  <Stack>
    {failed ? <ValidationSummary errors={[
      { fieldId: 'plan-amount', label: 'Monto total', message: 'Escribe el monto total.' },
    ]} /> : null}
    <FormField label="Monto total" required error={errors.amount} controlId="plan-amount" fullWidth>
      <Input inputMode="decimal" value={amount} onChange={…} />
    </FormField>
    <FormField label="Primer cobro" hint="El cobro se hace cada semana." controlId="plan-start">
      <DatePicker … />
    </FormField>
  </Stack>
</Dialog>
```

A dialog has `size` (`sm` 380px, `md` 520px by default, `lg`, `xl`, `2xl`, `3xl`, `4xl`, `5xl` 1480px).
A dialog opened over another one is already stacked above it; `zIndex` is only a floor, for a page
with chrome above 100. Escape closes only the top dialog.

One column. Labels above the fields. `FormField` wraps exactly one control and gives it the id
and the ARIA attributes. Each `ValidationSummary` error names the `fieldId` of its control, so
its link moves the focus there. Show the summary only after a failed submit. The primary button
says the result ("Crear plan"), not "Aceptar". A destructive action uses `ConfirmDialog
destructive`.

### 2.5 Work queue

Use it for approvals and reviews. It is a list page where each row has its action.

```tsx
<Page>
  <PageHeader title="Saldos a cargo" subtitle="8 saldos por revisar · $121,450.00 en total"
    actions={<SegmentedControl aria-label="Vista" value={view} onChange={setView}
      options={[{ value: 'review', label: 'Por revisar' }, { value: 'plans', label: 'Planes' }]} />} />
  <TableFrame title="Por revisar" count={rows.length}>
    <Table<Balance> bare label="Saldos por revisar" rows={rows} getRowKey={(row) => row.id}
      columns={[
        { key: 'fleet', header: 'Flota' },
        { key: 'amount', header: 'Saldo a cargo', numeric: true, render: (row) => formatMoney(row.amount) },
        { key: 'status', header: 'Estado', hideOnMobile: true,
          render: (row) => <Badge tone={TONE[row.status]}>{LABEL[row.status]}</Badge> },
        { key: 'actions', header: 'Acciones', align: 'end', render: (row) => (
          <ToolbarGroup>
            <Button size="sm" variant="secondary" onClick={() => plan(row)}>Crear plan</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton size="sm" variant="ghost" label={`Más acciones para ${row.fleet}`}
                  icon={<MoreHorizontal size={16} aria-hidden />} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => open(row)}>Ver ficha de la flota</DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={() => waive(row)}>Condonar saldo</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </ToolbarGroup>
        ) },
      ]} />
  </TableFrame>
</Page>
```

A row shows at most one button. The other actions go in a `DropdownMenu` on an `IconButton`.
At most 7 columns; move the rest to the record page or a `Sheet`.

## 3. One job, one component

Do not choose between two components for one job. If a job is not in the table, see section 9.

| Job on the screen | Use | Not this |
|---|---|---|
| Page container: width and outer spacing | `Page` (the app shell already gives the `<main>`) | `max-w-*`, padding utilities, a second `<main>` |
| Page title block | `PageHeader` | a local header component, a hero card |
| Titled section inside a page | `SectionHeading` | `PageHeader` twice |
| Gap between your own blocks | `Stack` (`gap`: `xs` 4, `sm` 8, `md` 12, `lg` 16 or `xl` 24 px) | margin utilities, a flex `div` with a class |
| KPI figures in a row | `StatTile` in `StatTileGrid` (`trendValue`; `trendUnit=" pp"` for percentage points, default `%`; `tone` for the tinted wash; `variant="display"` for the large Bebas figure; `tone="inverse"` for the one ink tile with a yellow figure; `trendData` for a sparkline, `trendAsBackground` to put it behind the content) | `Card` with a big number |
| Move between **routes** | `NavigationTabs` (`currentPath`, `items`, the router's `LinkComponent`; item `matches` for extra route prefixes, `badgeTone="alert"` for a count to act on) | `Tabs`, buttons with `role="tab"` |
| **Parts of one record** or one section, each with its own content | `Tabs` | `SegmentedControl` |
| **Which list or view** the page shows (Todas / Mías, Por revisar / Planes, lista / tablero) | `SegmentedControl` (`size="compact"` in a dense desktop toolbar) | two `Button`s with `aria-pressed` |
| A **main view switch** with the brand look, where each view has its own panel (Flotas / Clientes / Unidades) | `Tabs` with `TabsList variant="brand"` (`size="compact"` in a toolbar) | a `SegmentedControl` with `brand` on every option, an app class on `TabsList` |
| Filter on one field, ≤ 7 values, with counts | `FilterChip` in `FilterChipRow` (`size="compact"` for a dense status row) | `Badge` as a button |
| Any other filter | `MultiSelect variant="filter"` | one select per filter |
| Date window of a list | `DateRangeFilter` | two date inputs |
| Date field in a form | `DatePicker` | `DateRangeFilter` |
| Row of controls above a list | `Toolbar` + `SearchField`, `ToolbarGroup`, `ToolbarSpacer` | a flex `div` |
| Table on a page | `TableFrame` around `Table` (+ `Pagination` in `footer`; column `sortable` with `sort` and `onSortChange`, the app sorts the rows; `headerTooltip`; `onRetry` on `error`; `TableSortHead` in a custom body) | `<table>` with class constants |
| List beside the open record (inbox, cases) | `SplitView` | a hand-made two-column grid |
| Rows of the list in a `SplitView` or a side panel | `ItemList` + `ItemRow` | `<button>` rows with local CSS |
| Facts of one record: label and value | `DetailList` + `DetailItem` | `<dl>`, a two-column `div` grid, a two-column table |
| Content that opens and closes | `Disclosure` | `<details>`, a button with `aria-expanded` |
| Message about the page or a section that stays until it is fixed (hold, warning) | `Notice tone` | a coloured `div`, red text, a toned `Card` |
| Result of an action the person just did (saved, sent, failed) | `toast.success` / `toast.error` (one `Toaster` per app) | `window.alert`, a modal, `sonner` imported by the app |
| Confirm a risky action | `ConfirmDialog`, or `useConfirm` in an event handler | `window.confirm`, a local modal, a local confirm hook |
| Form field with label, hint, error | `FormField` around one control | a `<label>` and a `<p>` |
| Short form or a decision | `Dialog` | a local `Modal` |
| Edit beside the page content | `Sheet` (`SheetRoot`, `SheetContent`) | a second page |
| Nothing to show | `EmptyState` | a `<p>` |
| Loading a table | `Table loading`, or `TableSkeleton` with the compound table | "Cargando…" text |
| Loading a page | `PageSkeleton variant` | a centred spinner |
| Status or category label | `Badge tone` | a span with colour classes |
| Tone dot beside text | `StatusDot` | `Badge dot` with no text |
| Person by initials | `Avatar` | an initials span |
| Internal comments on one record | `CommentThread` | a list of cards and a textarea |
| Link in a sentence or beside a title | `Button variant="link"` (`asChild` around the router link) | a bare `<a>` |
| Icon in a tinted chip | `IconTile` | a hand-tinted span |
| Stable colour for an entity | `toneFromString(seed)` | a hex value |

### Ordered tie-breaks

Run them top to bottom and stop at the first match.

1. Does the option change the URL path? → `NavigationTabs`.
2. Is it a part of one open record or one section (Conversación / Perfil)? → `Tabs`.
3. Does it change which list or which view of the data the page shows? → `SegmentedControl`.
   When each view is its own panel and the switch is the main control of the page, with the
   brand look → `Tabs` with `TabsList variant="brand"`. `brand` on a `SegmentedControl` option
   marks one special option; it is not a brand view switch.
4. Is it a filter? One field, ≤ 7 values, counts shown → `FilterChip`. A date window →
   `DateRangeFilter`. Anything else → `MultiSelect variant="filter"`.
5. Is it a table? Uniform records → `Table columns rows` with `loading` / `empty` / `error`.
   Custom rows → compound `Table`, `TableSkeleton`, `EmptyState`. Both go in `TableFrame`.

A page has at most two levels of navigation, and they never look the same. The first level is
`NavigationTabs`. The second level is a `SegmentedControl` or `FilterChip`s. `Tabs` belong to a
record, below its heading, or switch the main views of a page as `TabsList variant="brand"`.

Status-to-tone maps stay in the app as data (`{ pending: 'warning' }`) and feed `Badge tone`.
Do not store class names in a map.

### Props that surprise

- `Table` `stickyHeader` pins the header to the nearest scroll ancestor. It is on by default when
  `maxHeight` is set. Inside a scroll box you own, use `overflow={false}` with `stickyHeader`: with
  `overflow` on and no `maxHeight`, the wrapper clips vertically and sticky does nothing.
- An empty `Table` (with `columns` and `rows`) keeps its column headers and shows the empty state as a
  block after the table, at the visible width of the scroll box; `empty={null}` shows none. In a
  compound table, put `<TableEmpty colSpan={n} />` (default child: `EmptyState` «Sin datos») in the
  body. In a table wider than its scroll box, `TableEmpty` centers on the table width, not on the
  visible width.
- `FileDropzone` speaks Spanish by default and has a plural form with `multiple`; `browseLabel`
  overrides it. `onFilesRejected(files, source, rejections)` gives each rejected file a reason:
  `'type'` (does not match `accept`) or `'count'` (extra file while `multiple` is off).
- `FileDropzone size="compact"` is a 96px row (16px padding, 12px from 480px down): a 40px icon
  at the start, the browse text and the description beside it. Use it in a dialog or a form
  section. Hint, error, drag-over and the file rows work as in `md`. The default `md` stays tall
  and centred.
- `IconButton icon` is an element (`<MoreHorizontal size={16} aria-hidden />`). `EmptyState icon`
  is a component (`icon={Inbox}`). From `@partrunner-ai/ui/server`, `StatTile icon` and
  `EmptyState icon` are elements (`icon={<Inbox />}`): see section 10.
- The data-driven `Table` needs its row type: `<Table<Row> … getRowKey={(row) => row.id} />`.
  Its `label` names the table for a screen reader.
- `TableFrame count` shows a number; `countLabel={(count) => `${count} planes`}` changes its text.
- `SegmentedControl` is as wide as its options. Pass `fullWidth` only inside a narrow panel.
  `aria-describedby` (and `aria-labelledby`) go on the `radiogroup` element: do not wrap the control
  in a `div role="group"` for a hint or an error.
- `FilterChipRow invalid` draws an error ring (outline, no layout shift) in the `Input` error
  colour. The ring is as wide as the row and draws 5px outside the row box, so a parent that clips
  overflow must leave that room (a dialog or card with its normal padding does). A `group` does
  not support `aria-invalid`: link the error text with `aria-describedby`.
- `TableRow tone="subtle"` paints a totals row with the foreground at 5% over the surface (a little
  darker than body rows in light, lighter in dark; opaque, so it also fills a sticky first column).
  Clickable hover and selected rows win over it. `EmptyState titleAs="h2" | "h3" | "h4"` makes the title a real heading (default `p`).
  `StatTile truncateLabel` keeps the label on one line with an ellipsis and a `title` with the full
  text; the label does not set the tile's width, so use it in a `StatTileGrid` or a sized parent.
  `IconButton iconSize={n}` sets the icon size in px (default 18). A `TableFrame` with no title,
  description or actions has no empty band above the rows: it pulls its rows up by `--pr-card-pad`,
  so do not remove the card padding of that frame with a class or a style.
- The compact variants are for a dense desktop list (a status row above a table, a view switch in
  its toolbar). Their hit area stays 40px; only the visible part is smaller.
  - `FilterChip size="compact"` is a 28px pill with 11px text. When it is active, a chip with a
    non-neutral `tone` takes that tone's tint (the `Badge` colours). A `neutral` chip stays ink.
    The default `size="md"` chip is always ink when active.
  - `SegmentedControl size="compact"` has 32px options on a bordered 40px track, so it is as tall
    as the inputs in the same toolbar. The checked option is a black ink pill.
  - `StatTile variant="display"` sets the figure in Bebas Neue at 36px (40px from 640px up). A
    toned display tile takes the `Card tone gradient` wash. The display label stays on one line
    and ends in an ellipsis, so the figures of a row stay aligned; put the full text in `hint`
    when it must be read. Use one variant for all the tiles of one `StatTileGrid`.
- `StatTile onSelect` makes the tile a real `<button>` with `aria-pressed={active}`; `active` adds
  a 2px accent ring. Use it for a tile that picks the list or view under it, next to a
  `SegmentedControl` that sets the same state. It works with both variants and every tone. The
  `/server` entry has no `onSelect` or `active`. The `footer` must not hold interactive elements when `onSelect` is set.
- `SegmentedControl` options take `title` (a native tooltip) and `brand`. A checked `brand`
  option takes the accent gradient, ink text and accent shadow instead of the ink pill. Use it on
  one option, such as an AI-made view. It works in `md`, `lg` and `compact`.
- `ItemRow tone` marks urgency with an accent bar on the start edge; pair it with a `Badge`, so
  colour is never the only signal. `ItemRow footer` is the third line; it takes text and a
  `Badge` at the start, not buttons or links.
- `ItemRow unread` adds a hidden text, «No leído», before the title for a screen reader. Pass
  `unreadLabel` to change it.
- `DateRangeFilter` presets come from the app (`mexicoCityDaysAgo(7)`). The package owns no date
  logic.
- `Table density`: `default` for most tables; `compact` for a breakdown nested under a summary;
  `ledger` for a full-page operational table read row by row (36 px rows, stripes, accent bar on
  the selected row). Add `maxHeight` to pin the header of a long ledger.
- `DataTable` is an old alias of `Table`. It is not a second choice: use `Table`.
- Numbers: `numeric` on a table column, on `TableCell` / `TableHead`, and on `DetailItem`
  gives tabular figures. In a table the value is also end-aligned. On `DetailItem` it is
  end-aligned only in a `DetailList` with `layout="inline"`.
- `Button tone="danger" | "success"` colours an `outline` or `ghost` button (red or green text, and
  a matching border on `outline`). Other variants ignore it; a filled `variant="danger"` already
  carries the tone. The label says the action; colour is extra.
- `Button align="start"` puts the content at the start edge. Use it with `fullWidth` for a button
  that works as a list row.
- `Button icon={<Plus />}` (an element) is rendered as given inside a `display: contents` slot
  (`span.pr-btn__icon`). CSS sizes it to 16px (14px on `xs`) only when it is a bare 24x24 SVG with no
  size class. This also holds with `asChild` (`<Button asChild icon={<Plus />}>` gets the slot and the
  default). Only the `icon` prop gets this: SVG children are not touched, also inside `asChild`, and a
  Toast action keeps its own size. The rule has specificity (0,1,0): an app rule that sizes the icon
  wins when it has higher specificity, or equal specificity and loads after `ui.css`. Working ways to
  size it: the `size` prop, `size-*`, or `w-*` with `h-*`. A breakpoint-only class such as `md:size-5`
  turns the default off at every width. With Tailwind v4 (layered utilities), a layered utility that
  the class test does not match loses to the unlayered default. An explicit `size={24}` looks like the
  default: use `className="size-6"` for 24px. Because of the slot, a direct-child selector
  (`[&>svg]:…`, `.pr-btn > svg`, a test query `button > svg`) no longer matches an element icon: use
  a descendant selector (`[&_svg]`).
- `SegmentedControl onReselect` runs when the person clicks the checked option (or presses Enter or
  Space on it). Use it to clear a filter. `onChange` still fires only when the value changes.
- `SegmentedControl size="compact"` is the small size. Use it for a toolbar or a dense filter row.
  The checked option of `md` and `lg` has a 1px ring in the foreground colour at 55% (at least 3:1 against the track in light and dark).
- `TabsList variant="brand"` is the brand view switch: a bordered surface track; the active tab
  takes the accent gradient, `--pr-accent-ink` text and the accent shadow (text at least 4.5:1
  in light and dark). `size="compact"` (default `md`) gives 32px tabs on a 40px list, as tall as
  `SegmentedControl size="compact"`; the hit area stays 40px. It works with `default` and `brand`;
  `line` keeps its size. Put an icon as a child before the text (`<Truck aria-hidden />Flotas`):
  in a `brand` or `compact` list a bare 24x24 lucide icon is 16px (14px in `compact`), the same
  rule as `Button icon`; a `default` or `line` list keeps its icons as before.
- `Notice actions` sit on the first line of the text from 640px up: the action row is centred on
  the title (or on the only line), so a one-line notice is not taller than its text: md goes
  from 66 to 50px and sm from 58 to 46px. The block padding with actions is now 14px (md) and
  12px (sm), was 12 and 8: a multi-line notice with actions is 4px (md) or 8px (sm) taller. A
  48px action (`Button size="lg"`) grows the notice and keeps about 5px from the border in md and about 3px in sm. Do not add
  a negative margin class (`-my-1`) to the button. Under 640px the actions wrap under the text.
- `Avatar referrerPolicy="no-referrer"` goes to the photo request (Google profile photos need it); it
  is not set by default. `colorSeed` (an id, an email) picks the tint instead of `name`, so the
  colour survives a rename; `tone` still wins.
- `ProgressBar tone` (`danger`, `warning`, `success`) sets the fill colour and replaces the
  automatic green at 100%. `max` (default 100) sets the full value; `value` and the ARIA range
  follow it.
- `Disclosure headerAction` puts a button, checkbox or menu at the end of the header, next to the
  toggle (not inside it). Clicking it does not open or close the panel. Give it its own accessible name.

## 4. Hierarchy and density

A good screen shows what matters first and makes the rest quiet. Use these limits.

| Rule | Limit |
|---|---|
| Page chrome above the first row of content (header, tabs, filters) | at most 25 % of a 1440 × 900 window |
| `PageHeader` | `density="compact"` only for a workspace that must fit one screen (chat, planner); a title; a `subtitle` only for the record's key fact; no `eyebrow` that repeats the menu or the tabs; no explanation paragraph |
| `Button variant="primary"` | one in each view (a dialog is its own view) |
| Visible buttons in one row, card or toolbar | 2; the rest in a `DropdownMenu` |
| Text levels in one region | 3: title, body, meta |
| Tones other than neutral in one region | 2; a tone means a state, never decoration |
| Table columns | 7 |
| `StatTile`s | 4 |
| Nested bordered boxes (a card in a card) | 0; use `SectionHeading` and `Separator` inside one card |

- **Colour is a signal.** `danger` = blocked or lost money. `warning` = needs action soon.
  `success` = done. `info` = neutral news. If more than about 1 row in 5 has a tone, the rule that
  sets the tone is wrong.
- **Numbers** use tabular figures (`numeric`), end-aligned in a table, and use one format in the whole app, from the
  app's shared helper: money `$12,400.00` (`es-MX`, MXN), dates `24 nov 2026`, a time of the
  same year `24 nov, 13:20`, relative time only for the last 7 days (`hace 3 h`).
- **Text does not get cut inside a card.** One line of `ItemRow description` may truncate. A
  paragraph wraps. A long field goes to its own `DetailItem span="full"`.
- **Group, do not run on.** Three or more facts are a `DetailList`, not a sentence with labels
  ("Motivo… Responsable… Estatus…").
- **Spacing** comes from the components and from `Stack`. Layout-only utility classes of the
  app are allowed for what `Stack` cannot do: a grid of columns, `hidden` at a breakpoint,
  `sr-only`. Classes for colour, type, radius, shadow or an arbitrary value are not.

## 5. States

Each data region has four states. Write all four before you call the screen finished.

| State | Show | Never |
|---|---|---|
| Loading | `Table loading` / `TableSkeleton` / `PageSkeleton` / `Skeleton` in the shape of the content | a text line, a layout that jumps |
| Empty | `EmptyState` with a title that says why, and the action that fills it | an empty table with headers only |
| Error | `Notice tone="danger"` with what failed, and a "Reintentar" `Button` in `actions` | red text, a raw error code |
| No permission | `EmptyState` in place of the content: the title says who can use it ("Solo Finanzas puede ver esta sección"), the description says how to get access. Hide the tabs, filters and actions the person cannot use | an error style; controls that do nothing |

A saved change answers at once: the button shows `loading`, then the row changes, then a toast
says the result. A result that must stay on the screen (a hold, a partial import to fix) is a
`Notice` near the place of the action.

### Feedback: choose one channel

Each message has one channel. Choose it by what the message is about, not by how important it
feels.

| The message is about | Use | Example copy |
|---|---|---|
| One field that is wrong | `FormField error` | «Escribe un RFC de 12 o 13 caracteres.» |
| The state of a page or a section, which stays until somebody fixes it | `Notice` | «Pago de la semana 47 retenido. Falta la constancia fiscal.» |
| The result of an action the person just did | `toast` | «Plan de pago creado.» / «No se pudo enviar la factura.» + «Reintentar» |
| An action that cannot be undone or that deletes data, before it runs | `ConfirmDialog` / `useConfirm` | «¿Eliminar la ruta 1042? No se puede deshacer.» |

- Never `window.alert`, `window.confirm` or `window.prompt`. Never a modal pop-up only to give
  information.
- Mount `Toaster` once in the app root. Call `toast.success`, `toast.info`, `toast.warning`,
  `toast.error` or `toast.promise` from `@partrunner-ai/ui`. Do not import `sonner` in the app.
- Success and info close after 5 s, warning after 8 s. An error stays until the person closes it,
  because the person must read it. A toast with an action («Deshacer») also stays, so a person
  who uses the keyboard can reach the action.
- The title says what happened, in the past: «Ruta archivada». Give at most one action, with a
  verb: «Deshacer», «Reintentar». Do not put the whole error in the title; use `description`.
- In an event handler that used to call `window.confirm`, use `useConfirm`. It needs no
  provider: `const { confirm, dialog } = useConfirm();`, render `{dialog}` once in the same
  component, then `if (!(await confirm({ title: '¿Eliminar la ruta 1042?', confirmLabel:
  'Eliminar ruta', destructive: true }))) return;`. Cancel, Escape and unmount answer `false`.
- An action that can be undone does not need a `ConfirmDialog`: run it and give «Deshacer» in the
  toast.
- `Notice tone="danger"` is an `alert`. Inside a region that is already a live region, pass
  `role="none"` so the message is not announced twice.
- `Skeleton lines={3}` puts `className` on each bar. Put layout classes in `groupClassName`.
- A toast does not replace a state of the screen. When the list fails to load, the region shows
  the error `Notice`; a toast is not enough.

`recipes/feedback.md` shows the four channels on one screen.

### Field states: warning, read-only, affix, resize

- **Warning.** `warning="Ese folio se usó la semana pasada"` on `Input`, `Select` or `Textarea` shows an amber
  border and message. It does not block: no `role="alert"`, no `aria-invalid`. `error` wins when both are set.
- **Amounts.** `Input align="end"` right-aligns the text and sets tabular figures, in every size and affix. Use it for a money or quantity field in a table. The default is `'start'`.
- **Read-only.** Pass the native `readOnly` to `Input` or `Textarea`. The field gets a tinted background and keeps
  full-contrast text and focus. A `Select` has no read-only state: use `disabled` or show the value as text.
- **Affix.** `leading="$"` with `affix="box"` draws the unit in a box that touches the border. Name the unit in the
  label («Monto (MXN)»). The prop is not called `prefix`, which is a native attribute.
- **Resize.** `Textarea resize="none"` removes the drag handle. The default is `vertical`.
- **First focus in a `Dialog`.** The default target skips a field inside `.sr-only` or `.pr-visually-hidden`. Name the
  first field with `initialFocusRef` when the first focusable is not the first thing to fill.

## 6. Text on the screen

- Staff and fleet screens are in Spanish. Sentence case: "Crear plan", not "Crear Plan".
- A button is a verb plus the object: "Crear plan", "Reabrir semana". Not "Aceptar", "OK".
- A title is the name of the thing: "Saldos a cargo". Do not explain the screen under it.
- Help text is one line next to the field or the control it explains. No instruction paragraphs.
- An error says what happened and what to do: "No se guardó el plan. Revisa el monto e intenta
  de nuevo." Do not show codes, table names or stack text.
- One word for one thing in the whole app. Do not mix "flota", "transportista" and "proveedor".

## 7. Do not

Each of these is a defect. Search your diff for them before you finish.

- `<table>`, `<details>`, `<dialog>`, `<dl>`, `role="tablist"`, `role="tab"`, `aria-pressed`
  toggles and `aria-expanded` buttons written by hand.
- A `style={…}` prop, or a new CSS rule for the colour, type or spacing of a screen.
- Tailwind palette or arbitrary-value classes: `text-red-700`, `bg-amber-50`, `text-[13px]`.
- A hex or `rgb()` colour. A `font-size` in app CSS.
- `window.alert`, `window.confirm`, `window.prompt`, or `import … from 'sonner'` in an app.
- A local copy of a package component: `Modal`, `StatTile`, `PageHeader`, `Toolbar`, `StatusPill`,
  `Field`, `LoadingBlock`.
- Overrides of `.pr-*` classes or `--pr-*` variables.
- A local money or date format that differs from the app's shared helper.

## 8. Checklist — answer with the screenshot open

1. Can a new person say what the screen is for in 3 seconds?
2. Is the most important action the only primary button, and is it visible without scroll?
3. Does the content start in the top quarter of the window?
4. Does each tone mark something that needs attention, and only that?
5. Are there at most three text levels in each region, and no text cut by mistake?
6. Is every block a package component (no rule from section 7 broken)?
7. Do loading, empty, error and no-permission states exist and look right?
8. Does the screen work at 390 px wide (one column, no horizontal scroll except inside a table)?
9. Can you do the main job with the keyboard only, with a visible focus ring?
10. Is each label a real word the team uses, in sentence case?

To get the screenshots, render the screen in the app's browser tests with mocked data for each
state, at 1440 × 900 and 390 × 844. Never point a test at a backend that can write or send.
Open each image and look at it: alignment, even spacing, cut text, too many accents.

Put the two main screenshots in the pull request. A reviewer checks them against this list.

## 9. When a component is missing

First check the installed version: the component may exist in a newer release. Upgrade, then use
it.

If no release has it, do not build it in the app. Open an issue or a pull request in
`partrunner-platform` when the pattern is presentation only and at least two screens need it.
Until it is released, compose the nearest package components and mark the place with
`// TODO(ui): <component name>`.

## 10. Server Components

The main entry, `@partrunner-ai/ui`, is one `"use client"` bundle. In a Next Server Component
each of its parts is a Client Component, and its props must cross the boundary to the client.
Two things fail there:

- A function prop. `icon={Truck}` on `StatTile` or `EmptyState` is a component function, and
  React cannot send a function to the client. The page fails to render.
- `Card asChild` in a list. On the Flight path, Next can drop one of the cards. The HTML then
  has one card less than the data.

`@partrunner-ai/ui/server` has no `"use client"` directive. Its parts render on the server, so
nothing crosses the boundary. They give the same markup and the same classes as the main entry,
so the screen looks the same.

| Part | From `/server` |
|---|---|
| `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent` | the same components as the main entry, `asChild` included |
| `StatTile` | `icon` is an element: `icon={<Truck />}` |
| `StatTileGrid` | the same component as the main entry |
| `EmptyState` | `icon` is an element: `icon={<Inbox />}` |

Rules:

1. In a file without `"use client"` (a Server Component), import `Card`, `StatTile`,
   `StatTileGrid` and `EmptyState` from `@partrunner-ai/ui/server`.
2. In a file with `"use client"`, import everything from `@partrunner-ai/ui`. Do not mix the
   two entries in one client file.
3. Other parts of the main entry are allowed in a Server Component when every prop is plain data
   or an element: `Page`, `PageHeader`, `SectionHeading`, `Stack`, `Notice`, `Badge`,
   `Skeleton`, `Button asChild` around a link. A function prop (`onClick`, `onChange`,
   `render`, `columns` with `render`, `icon={Truck}`) needs a client file.
4. The icon element takes the same defaults as the component form (`strokeWidth` 2.25 in a
   `StatTile`, `size` 22 in an `EmptyState`). Props that you set on the element win.
5. No event handlers on a `/server` part. `StatTile` and `EmptyState` do not accept `on*`
   props. `Card` is the client component, so its type still accepts `onClick`, but a Server
   Component cannot pass it. For a clickable card, use `Card asChild` around a link.

```tsx
// app/(admin)/resumen/page.tsx: a Server Component
import { Truck } from 'lucide-react';
import { EmptyState, StatTile, StatTileGrid } from '@partrunner-ai/ui/server';

export default async function Resumen() {
  const stats = await getStats();
  if (stats == null) return <EmptyState icon={<Truck />} title="Sin colocadas este mes" />;
  return (
    <StatTileGrid columns={4}>
      <StatTile label="Colocadas del mes" value={stats.total} icon={<Truck />} />
    </StatTileGrid>
  );
}
```

The full example with all four states is `recipes/server-summary.md`.
