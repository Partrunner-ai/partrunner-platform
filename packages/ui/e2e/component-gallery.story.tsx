import { useState, type ReactNode } from 'react';
import {
  Bell,
  Boxes,
  Check,
  CircleDollarSign,
  LayoutDashboard,
  Mail,
  MapPinned,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import {
  AppShell,
  GlobalHeader,
  SidebarTrigger,
  StaffShellProvider,
  type NavSection,
  type StaffShellContextValue,
} from '@partrunner-ai/shell';
import {
  Avatar,
  Badge,
  Button,
  Calendar,
  DateRangeFilter,
  Disclosure,
  FilterChip,
  FilterChipRow,
  IconTile,
  Page,
  SearchField,
  SectionHeading,
  SegmentedControl,
  StatTileGrid,
  StatusDot,
  TableFrame,
  TableSkeleton,
  ToolbarGroup,
  ToolbarSpacer,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  CheckboxGroup,
  Combobox,
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DatePicker,
  EmptyState,
  FileDropzone,
  FormField,
  IconButton,
  Input,
  MultiSelect,
  NavigationTabs,
  PageHeader,
  Pagination,
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
  RadioGroup,
  RichSelect,
  RichSelectContent,
  RichSelectEmpty,
  RichSelectGroup,
  RichSelectItem,
  RichSelectLabel,
  RichSelectSearch,
  RichSelectSeparator,
  RichSelectTrigger,
  RichSelectValue,
  Select,
  Spinner,
  StatTile,
  Switch,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogRoot,
  AlertDialogTitle,
  AlertDialogTrigger,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetRoot,
  SheetTitle,
  SheetTrigger,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Toolbar,
  ValidationSummary,
  DetailItem,
  DetailList,
  ItemList,
  ItemRow,
  Notice,
  toneFromString,
  toast,
  SplitView,
  Stack,
  type BadgeTone,
  type ButtonVariant,
  type DateRange,
  type DateRangePreset,
  type ComboboxOption,
  type ChoiceOption,
  type MultiSelectOption,
  type NavigationTabsLinkProps,
  type RichSelectProps,
  CommentThread,
  mergeCommentMessages,
  type CommentMessage,
} from '@partrunner-ai/ui';
import './component-gallery.css';

const BUTTON_VARIANTS: ButtonVariant[] = [
  'primary',
  'secondary',
  'outline',
  'ghost',
  'danger',
  'success',
  'link',
];
const BADGE_TONES: BadgeTone[] = [
  'neutral',
  'yellow',
  'blue',
  'amber',
  'purple',
  'green',
  'rose',
  'danger',
  'success',
  'warning',
  'info',
];
const FLEETS: ComboboxOption[] = [
  { value: 'norte', label: 'Fletes del Norte' },
  { value: 'centro', label: 'Transportes Centro' },
  { value: 'bajio', label: 'Logística Bajío' },
];
const REGIONS: MultiSelectOption[] = [
  { value: 'cdmx', label: 'CDMX' },
  { value: 'gdl', label: 'Guadalajara' },
  { value: 'mty', label: 'Monterrey' },
  { value: 'qro', label: 'Querétaro' },
];

function CatalogNavigationLink({ href, children, ...props }: NavigationTabsLinkProps) {
  return (
    <a href={href} onClick={(event) => event.preventDefault()} {...props}>
      {children}
    </a>
  );
}
const REMOTE_DRIVERS: MultiSelectOption[] = [
  { value: '42', label: 'Ana Operadora', searchText: 'Ana Operadora 555 0101' },
  { value: '57', label: 'Carlos Ruta', searchText: 'Carlos Ruta 555 0120' },
  { value: '81', label: 'María Logística', searchText: 'María Logística 555 0199' },
];
const FILTER_STATUSES: MultiSelectOption[] = [
  {
    value: 'pending',
    label: 'Pendiente',
    leading: <span className="catalog__filter-dot catalog__filter-dot--warning" aria-hidden />,
  },
  {
    value: 'placed',
    label: 'Colocada',
    leading: <span className="catalog__filter-dot catalog__filter-dot--success" aria-hidden />,
  },
  {
    value: 'closed',
    label: 'Cerrada',
    leading: <span className="catalog__filter-dot catalog__filter-dot--muted" aria-hidden />,
  },
];
const COVERAGE_OPTIONS: ChoiceOption[] = [
  { value: 'norte', label: 'Norte', description: 'Monterrey y zona fronteriza.' },
  { value: 'bajio', label: 'Bajío' },
  { value: 'centro', label: 'Centro' },
];
const PRIORITY_OPTIONS: ChoiceOption[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'urgent', label: 'Urgente', description: 'Requiere seguimiento en vivo.' },
  { value: 'critical', label: 'Crítica', disabled: true },
];
type ListStatus = 'all' | 'pending' | 'placed' | 'closed';
type ListView = 'all' | 'mine';
type ListLayout = 'list' | 'board';

const LIST_PRESETS: DateRangePreset[] = [
  { id: '7d', label: 'Últimos 7 días', range: { from: '2026-08-26', to: '2026-09-02' } },
  { id: '30d', label: 'Últimos 30 días', range: { from: '2026-08-03', to: '2026-09-02' } },
  { id: '90d', label: 'Últimos 90 días', range: { from: '2026-06-04', to: '2026-09-02' } },
];
const LIST_DATE_LABELS = {
  allTime: 'Todo el tiempo',
  custom: 'Personalizado',
  from: 'Desde',
  to: 'Hasta',
  apply: 'Aplicar',
  clear: 'Limpiar',
  dialog: 'Filtrar por fechas',
};
const LIST_ROWS: Array<{
  id: number;
  driver: string;
  project: string;
  origin: string;
  originTone: BadgeTone;
  status: Exclude<ListStatus, 'all'>;
  statusLabel: string;
  statusTone: BadgeTone;
  mine: boolean;
}> = [
  { id: 4801, driver: 'Daniela Ramírez', project: 'Mercado Libre · Monterrey', origin: 'Respond', originTone: 'green', status: 'placed', statusLabel: 'Colocada', statusTone: 'success', mine: true },
  { id: 4802, driver: 'José Luis Garza', project: 'Coppel · Guadalajara', origin: 'Referido', originTone: 'blue', status: 'pending', statusLabel: 'Pendiente', statusTone: 'warning', mine: false },
  { id: 4803, driver: 'Ricardo Peña', project: 'Walmart · CDMX Sur', origin: 'Flotilla', originTone: 'purple', status: 'placed', statusLabel: 'Colocada', statusTone: 'success', mine: true },
  { id: 4804, driver: 'Mariana López', project: 'Home Depot · Mérida', origin: 'Interno', originTone: 'neutral', status: 'closed', statusLabel: 'Cerrada', statusTone: 'neutral', mine: false },
];
const LIST_PAGINATION_LABELS = {
  previous: 'Página anterior',
  next: 'Página siguiente',
  summary: ({ start, end, totalItems }: { start: number; end: number; totalItems: number }) =>
    `${start}–${end} de ${totalItems}`,
};
const LIST_STATUS_CHIPS: Array<{ value: ListStatus; label: string; tone: BadgeTone }> = [
  { value: 'all', label: 'Todos', tone: 'neutral' },
  { value: 'pending', label: 'Pendiente', tone: 'warning' },
  { value: 'placed', label: 'Colocada', tone: 'success' },
  { value: 'closed', label: 'Cerrada', tone: 'neutral' },
];

function WorkspaceRichSelect({
  defaultValue = 'supply',
  searchable = true,
  ...props
}: {
  defaultValue?: string;
  searchable?: boolean;
} & Omit<RichSelectProps, 'children' | 'defaultValue'>) {
  return (
    <RichSelect {...props} defaultValue={defaultValue}>
      <RichSelectTrigger fullWidth>
        <RichSelectValue placeholder="Choose a workspace" />
      </RichSelectTrigger>
      <RichSelectContent>
        {searchable ? <RichSelectSearch placeholder="Search workspaces" /> : null}
        <RichSelectGroup>
          <RichSelectLabel>Operations apps</RichSelectLabel>
          <RichSelectItem value="supply" textValue="Supply operations">
            <span>Supply</span><Badge tone="blue">Operations</Badge>
          </RichSelectItem>
          <RichSelectItem value="liveops" textValue="LiveOps monitoring">
            <span>LiveOps</span><Badge tone="amber">Live</Badge>
          </RichSelectItem>
          <RichSelectItem value="requests" textValue="Solicitudes intake">
            <span>Solicitudes</span><Badge tone="purple">Intake</Badge>
          </RichSelectItem>
        </RichSelectGroup>
        <RichSelectSeparator />
        <RichSelectItem value="legacy" disabled>Legacy workspace</RichSelectItem>
        <RichSelectEmpty>No matching workspace</RichSelectEmpty>
      </RichSelectContent>
    </RichSelect>
  );
}

function ControlledWorkspaceRichSelect() {
  const [open, setOpen] = useState(false);
  return (
    <WorkspaceRichSelect
      open={open}
      onOpenChange={setOpen}
      aria-label="On-demand client"
    />
  );
}

function ControlledRemoteMultiSelect() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const normalizedQuery = query.trim().toLowerCase();
  const options = REMOTE_DRIVERS.filter(
    (option) =>
      selected.includes(option.value) ||
      (normalizedQuery.length >= 3 &&
        (option.searchText ?? option.label).toLowerCase().includes(normalizedQuery)),
  );

  return (
    <MultiSelect
      options={options}
      value={selected}
      onChange={setSelected}
      open={open}
      onOpenChange={setOpen}
      onQueryChange={setQuery}
      placeholder="Select drivers"
      searchLabel="Search drivers"
      emptyLabel={
        normalizedQuery.length < 3 ? 'Type at least 3 characters' : 'No matching drivers'
      }
      aria-label="On-demand drivers"
    />
  );
}

type CatalogMode = 'light' | 'dark';

function CatalogSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="catalog__section">
      <div className="catalog__section-header">
        <h2 className="catalog__section-title">{title}</h2>
        <p className="catalog__section-description">{description}</p>
      </div>
      <div className="catalog__surface">{children}</div>
    </section>
  );
}

const COMMENT_ANA = '7d1e4c88-2a9f-4b30-8e6c-51f0a7d2c934';
const COMMENT_VIEWER = '11111111-1111-4111-8111-111111111111';

const COMMENT_SAMPLE: CommentMessage[] = [
  {
    id: 'c1',
    author: { kind: 'user', userId: COMMENT_ANA, name: 'Ana Ruiz' },
    body: `<@u:${COMMENT_VIEWER}> su licencia vence el 12 de noviembre; ¿le pedimos la renovación antes de asignarlo a Amazon?`,
    status: 'sent',
    createdAt: '2026-10-28T16:10:00.000Z',
    editedAt: null,
    deleted: false,
    replyTo: null,
    mentions: [{ kind: 'user', id: COMMENT_VIEWER, name: 'Sebastián Téllez' }],
    attachments: [{ id: 'f1', fileName: 'licencia-frente.pdf', mimeType: 'application/pdf', sizeBytes: 812000 }],
    reactions: [{ emoji: '👀', count: 1, mine: false, names: ['Beto Lara'] }],
  },
  {
    id: 'c2',
    author: { kind: 'user', userId: COMMENT_VIEWER, name: 'Sebastián Téllez' },
    body: 'Sí, y que suba también la constancia fiscal.',
    status: 'sent',
    createdAt: '2026-10-29T15:02:00.000Z',
    editedAt: '2026-10-29T15:03:00.000Z',
    deleted: false,
    replyTo: { id: 'c1', authorName: 'Ana Ruiz', excerpt: '@Sebastián Téllez su licencia vence el 12 de noviembre…', hasAttachments: true, deleted: false },
    mentions: [],
    attachments: [],
    reactions: [{ emoji: '👍', count: 2, mine: true, names: ['Ana Ruiz', 'Sebastián Téllez'] }],
  },
  {
    id: 'c3',
    author: { kind: 'agent', userId: null, agentId: 'a1', handle: 'runnito', name: 'Runnito' },
    body: 'Resumen: licencia por vencer (12-nov) y falta la constancia fiscal. Bloquea la asignación a Amazon.',
    status: 'streaming',
    createdAt: '2026-10-29T15:04:00.000Z',
    editedAt: null,
    deleted: false,
    replyTo: null,
    mentions: [],
    attachments: [],
    reactions: [],
  },
];

function CommentThreadDemo() {
  const [messages, setMessages] = useState<CommentMessage[]>(COMMENT_SAMPLE);
  const [follow, setFollow] = useState<'none' | 'following' | 'muted'>('following');
  return (
    <div style={{ height: 520 }} data-testid="catalog-comment-thread">
      <CommentThread
        messages={messages}
        viewerId={COMMENT_VIEWER}
        canWrite
        lastReadAt="2026-10-29T15:00:00.000Z"
        follow={follow}
        onFollowChange={setFollow}
        attachmentHref={(id) => `#archivo-${id}`}
        onSend={async (draft) => {
          setMessages((prev) =>
            mergeCommentMessages(prev, [
              {
                id: `local-${prev.length + 1}`,
                author: { kind: 'user', userId: COMMENT_VIEWER, name: 'Sebastián Téllez' },
                body: draft.body,
                status: 'sent',
                createdAt: new Date().toISOString(),
                editedAt: null,
                deleted: false,
                replyTo: null,
                mentions: [{ kind: 'user', id: COMMENT_ANA, name: 'Ana Ruiz' }],
                attachments: [],
                reactions: [],
              },
            ]),
          );
        }}
        onReact={(id, emoji, on) =>
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== id) return m;
              const existing = m.reactions.find((r) => r.emoji === emoji);
              const reactions = existing
                ? m.reactions
                    .map((r) => (r.emoji === emoji ? { ...r, mine: on, count: r.count + (on ? 1 : -1) } : r))
                    .filter((r) => r.count > 0)
                : [...m.reactions, { emoji, count: 1, mine: true, names: ['Sebastián Téllez'] }];
              return { ...m, reactions };
            }),
          )
        }
        onEdit={async () => {}}
        onDelete={async (id) => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, deleted: true, body: '' } : m)))}
        onSearchMentions={async (q) =>
          [{ kind: 'user' as const, id: COMMENT_ANA, name: 'Ana Ruiz', email: 'a.ruiz@partrunner.com' },
           { kind: 'agent' as const, id: 'runnito', name: 'Runnito', description: 'Agente IA' }].filter((c) =>
            c.name.toLowerCase().includes(q.toLowerCase()),
          )
        }
        onUpload={async (file) => ({ id: `up-${file.name}`, fileName: file.name, mimeType: file.type, sizeBytes: file.size })}
      />
    </div>
  );
}

function UiCatalog({ mode }: { mode: CatalogMode }) {
  const [fleet, setFleet] = useState<ComboboxOption | null>(FLEETS[0]!);
  const [regions, setRegions] = useState(['cdmx', 'gdl']);
  const [statuses, setStatuses] = useState(['pending', 'placed']);
  const [evidenceConfirmed, setEvidenceConfirmed] = useState(true);
  const [autoAssign, setAutoAssign] = useState(false);
  const [coverage, setCoverage] = useState<readonly string[]>(['norte']);
  const [priority, setPriority] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paginationPage, setPaginationPage] = useState(2);
  const [listView, setListView] = useState<ListView>('all');
  const [listStatus, setListStatus] = useState<ListStatus>('all');
  const [listLayout, setListLayout] = useState<ListLayout>('list');
  const [listRange, setListRange] = useState<DateRange>(LIST_PRESETS[1]!.range);
  const [listOrigins, setListOrigins] = useState<string[]>([]);
  const [listPage, setListPage] = useState(1);
  const listRows = LIST_ROWS.filter(
    (row) => (listView === 'all' || row.mine) && (listStatus === 'all' || row.status === listStatus),
  );
  const [catalogCsvFiles] = useState(() => [
    new File(['route_id,driver_id\n'.padEnd(18_432, '\n')], 'rutas-validado.csv', {
      type: 'text/csv',
    }),
  ]);

  const validationErrors = [
    ...(termsAccepted
      ? []
      : [{ fieldId: 'catalog-terms', label: 'Política operativa', message: 'Confirma la política.' }]),
    ...(priority
      ? []
      : [{ fieldId: 'catalog-priority', label: 'Prioridad', message: 'Selecciona una prioridad.' }]),
  ];

  return (
    <main className="catalog" data-testid={`ui-${mode}-catalog`}>
      <header className="catalog__hero">
        <div>
          <p className="catalog__eyebrow">PartRunner Platform · visual contract</p>
          <h1 className="catalog__title">
            {mode === 'light' ? 'Light' : 'Dark'} mode component catalog
          </h1>
          <p className="catalog__lede">
            Every public visual primitive on the canonical yellow, semantic surfaces, Barlow,
            and Bebas Neue foundation. Consumer CSS is not used to repair any component below.
          </p>
        </div>
        <span className="catalog__mode">
          <span aria-hidden>{mode === 'light' ? '☀' : '☾'}</span>{' '}
          {mode === 'light' ? 'Light' : 'Dark'} mode
        </span>
      </header>

      <CatalogSection
        title="Buttons"
        description="All actions share one geometry, focus contract, loading state, and tactile press response."
      >
        <div className="catalog__row">
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} icon={variant === 'primary' ? Plus : undefined}>
              {variant}
            </Button>
          ))}
        </div>
        <div className="catalog__row">
          <Button size="xs">Extra small</Button>
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" icon={Search} aria-label="Buscar" />
          <Button loading>Guardando</Button>
          <Button disabled>Deshabilitado</Button>
        </div>
        <div className="catalog__row" data-testid="button-tones">
          <Button variant="outline" tone="danger">Rechazar</Button>
          <Button variant="outline" tone="success">Reactivar</Button>
          <Button variant="ghost" tone="danger">Desactivar</Button>
          <Button variant="ghost" tone="success">Aprobar</Button>
          <Button variant="outline" tone="danger" disabled>Rechazar</Button>
          <Button variant="outline" icon={<Plus />}>Icono como elemento</Button>
          <Button variant="outline" fullWidth align="start" icon={Search}>
            Fila alineada al inicio
          </Button>
        </div>
        <div className="catalog__row">
          <Button data-testid="direct-outline-sm" variant="outline" size="sm">
            Direct action
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button data-testid="menu-outline-sm" variant="outline" size="sm">
                Menu action
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Open details</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span
            data-testid="raw-menu-context"
            style={{ fontFamily: 'Georgia', fontSize: 18, fontWeight: 700, lineHeight: '27px' }}
          >
            <DropdownMenu>
              <DropdownMenuTrigger data-testid="raw-menu-trigger">
                Raw menu trigger
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>Raw action</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </div>
        {/* The popover trigger, in the same three arrangements as the menu trigger
            above: a plain Button to compare against, a Button slotted in with
            `asChild`, and a raw trigger inside a hostile type context. It is its own
            row because it was its own rule with an identical body, and only the menu
            one was corrected — so the gallery now carries both. */}
        <div className="catalog__row">
          <Button data-testid="direct-popover-peer" variant="outline" size="sm">
            Direct action
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button data-testid="popover-outline-sm" variant="outline" size="sm">
                Popover action
              </Button>
            </PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Detalle</PopoverTitle>
            </PopoverContent>
          </Popover>
          <span
            data-testid="raw-popover-context"
            style={{ fontFamily: 'Georgia', fontSize: 18, fontWeight: 700, lineHeight: '27px' }}
          >
            <Popover>
              <PopoverTrigger data-testid="raw-popover-trigger">
                Raw popover trigger
              </PopoverTrigger>
              <PopoverContent>
                <PopoverTitle>Detalle</PopoverTitle>
              </PopoverContent>
            </Popover>
          </span>
        </div>
        {/* Layer order is a separate axis from specificity. Package CSS is unlayered,
            so even `:where()` beats a consumer rule in `@layer utilities`. These plain
            controls prove composed children receive no package typography at all. */}
        <div className="catalog__row">
          <button
            type="button"
            className="catalog__layered-trigger"
            data-testid="direct-layered-trigger"
          >
            Direct layered action
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="catalog__layered-trigger"
                data-testid="menu-layered-trigger"
              >
                Menu layered action
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Layered menu action</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="catalog__layered-trigger"
                data-testid="popover-layered-trigger"
              >
                Popover layered action
              </button>
            </PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Layered popover action</PopoverTitle>
            </PopoverContent>
          </Popover>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Badges"
        description="Operational tones remain semantic; the brand tone uses the exact approved yellow."
      >
        <div className="catalog__row">
          {BADGE_TONES.map((tone) => (
            <Badge key={tone} tone={tone} dot={tone === 'success'}>
              {tone}
            </Badge>
          ))}
        </div>
        <div className="catalog__row">
          <Badge tone="yellow" solid>Acción</Badge>
          <Badge tone="blue" outline>En revisión</Badge>
          <Badge tone="success" icon={Check}>Completo</Badge>
          <Badge tone="neutral" size="xs">XS</Badge>
          <Badge tone="neutral" size="sm">SM</Badge>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Form controls"
        description="Labels, hints, errors, disabled states, and accessible descriptions are owned by the primitive."
      >
        <div className="catalog__grid">
          <Input
            aria-label="Entrada compacta"
            placeholder="Entrada compacta sin envoltura"
            inputSize="sm"
          />
          <Input label="Ruta" placeholder="ROUTE-001" hint="Identificador operativo" fullWidth />
          <Input
            label="Correo"
            defaultValue="operations@example.com"
            leading={<Mail size={16} aria-hidden />}
            fullWidth
          />
          <Input label="Placa" defaultValue="ABC-123" error="La placa ya está asignada" fullWidth />
          <Input label="Folio" defaultValue="F-0042" warning="Ese folio se usó la semana pasada" fullWidth />
          <Input label="Cliente" defaultValue="Coppel" readOnly fullWidth />
          <Input label="Monto (MXN)" defaultValue="1,250.00" leading="$" affix="box" fullWidth />
          <Input label="Monto pronosticado (MXN)" defaultValue="1,250.00" leading="$" affix="box" align="end" fullWidth />
          <Select
            label="Tipo de unidad"
            placeholder="Selecciona una opción"
            options={[
              { value: 'van', label: 'Small Van' },
              { value: 'car', label: 'Car' },
              { value: 'truck', label: '3.5 toneladas' },
            ]}
            selectSize="sm"
            fullWidth
          />
          <FormField
            label="Workspace"
            hint="Rich options, groups, and search stay package-owned."
            fullWidth
          >
            <WorkspaceRichSelect />
          </FormField>
          <FormField
            label="On-demand client"
            hint="Controlled open state activates remote data only while the menu is visible."
            fullWidth
          >
            <ControlledWorkspaceRichSelect />
          </FormField>
          <Textarea
            label="Observaciones"
            placeholder="Contexto útil para la operación"
            hint="Evita datos personales o sensibles."
            fullWidth
          />
          <Textarea
            label="Notas fijas"
            defaultValue="Esta nota no se puede cambiar de tamaño."
            resize="none"
            warning="Revisa el texto antes de enviar."
            fullWidth
          />
          <Textarea label="Comentario del sistema" defaultValue="Solo lectura" readOnly fullWidth />
          <Textarea
            label="Motivo de rechazo"
            defaultValue=""
            error="Explica por qué la solicitud no puede continuar."
            fullWidth
          />
          <FormField label="Flotilla" hint="Busca por razón social." required fullWidth>
            <Combobox
              value={fleet}
              onChange={setFleet}
              onSearch={async () => FLEETS}
              debounceMs={0}
            />
          </FormField>
          <FormField
            label="Regiones operativas"
            hint="Selecciona todas las regiones con cobertura."
            required
            fullWidth
          >
            <MultiSelect options={REGIONS} value={regions} onChange={setRegions} />
          </FormField>
          <FormField
            label="On-demand drivers"
            hint="Controlled visibility and query events activate remote multi-select options only while needed."
            fullWidth
          >
            <ControlledRemoteMultiSelect />
          </FormField>
          <FormField
            label="Filtro de estado"
            hint="Una selección múltiple compacta conserva el contexto del toolbar."
            fullWidth
          >
            <MultiSelect
              variant="filter"
              options={FILTER_STATUSES}
              value={statuses}
              onChange={setStatuses}
              placeholder="Estado"
              clearLabel="Todos — Estado"
              aria-label="Filtrar por estado"
            />
          </FormField>
          <Input label="Control deshabilitado" defaultValue="No editable" disabled fullWidth />
        </div>
      </CatalogSection>

      <CatalogSection
        title="File upload"
        description="Picker, drag, validation, and selected-file presentation share one native-input contract."
      >
        <div className="catalog__grid">
          <FileDropzone
            label="Plantilla de rutas"
            browseLabel="Elige un CSV o arrástralo aquí"
            description="Validaremos el archivo antes de enviar cambios."
            hint="CSV de hasta 10 MB."
            accept=".csv,text/csv"
            onFilesSelected={() => undefined}
            fullWidth
          />
          <FileDropzone
            label="Archivos de soporte (texto por defecto)"
            multiple
            onFilesSelected={() => undefined}
            fullWidth
          />
          <FileDropzone
            label="Archivo con observaciones"
            browseLabel="Cambia el archivo o arrastra otro"
            description="Revisa la estructura antes de continuar."
            error="Falta la columna route_id."
            selectedFiles={catalogCsvFiles}
            onFilesSelected={() => undefined}
            fullWidth
          />
          <div data-testid="gallery-file-dropzone-compact">
            <FileDropzone
              size="compact"
              label="Constancia fiscal (compact)"
              description="PDF o imagen, hasta 10 MB."
              accept=".pdf,image/*"
              onFilesSelected={() => undefined}
              fullWidth
            />
          </div>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Calendar and date selection"
        description="Date-only values, ranges, navigation, form serialization, and popup layering are one package contract."
      >
        <div className="catalog__calendar-grid">
          <Calendar
            mode="range"
            defaultValue={{ start: '2026-07-08', end: '2026-07-12' }}
            defaultMonth="2026-07-01"
            locale="es-MX"
            showActions
            aria-label="Operating calendar"
          />
          <div className="catalog__selection-stack">
            <FormField
              label="Delivery date"
              hint="Submits a stable YYYY-MM-DD value."
              fullWidth
            >
              <DatePicker
                name="catalog-delivery-date"
                defaultValue="2026-07-15"
                fullWidth
              />
            </FormField>
            <FormField
              label="Operating range"
              hint="Start and end serialize into separate form fields."
              fullWidth
            >
              <DatePicker
                mode="range"
                startName="catalog-range-start"
                endName="catalog-range-end"
                defaultValue={{ start: '2026-07-08', end: '2026-07-12' }}
                fullWidth
              />
            </FormField>
            <FormField label="Bounded schedule" hint="Unavailable dates stay disabled." fullWidth>
              <DatePicker
                defaultMonth="2026-07-01"
                min="2026-07-06"
                max="2026-07-24"
                disabledDates={['2026-07-13', '2026-07-14']}
                fullWidth
              />
            </FormField>
          </div>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Selection and validation"
        description="Native checkboxes, switches, grouped choices, and error navigation share one package-owned form contract."
      >
        <div className="catalog__selection-grid">
          <div className="catalog__selection-stack">
            <Checkbox
              label="Confirmar evidencia"
              description="La fotografía debe mostrar la entrega completa."
              checked={evidenceConfirmed}
              onChange={(event) => setEvidenceConfirmed(event.currentTarget.checked)}
            />
            <Checkbox label="Selección parcial" indeterminate />
            <Checkbox label="Opción no disponible" disabled />
            <Switch
              label="Asignación automática"
              description="Usa disponibilidad y cobertura en tiempo real."
              checked={autoAssign}
              onChange={(event) => setAutoAssign(event.currentTarget.checked)}
            />
            <Checkbox
              id="catalog-terms"
              label="Confirmo la política operativa"
              checked={termsAccepted}
              onChange={(event) => setTermsAccepted(event.currentTarget.checked)}
              error={termsAccepted ? undefined : 'Debes confirmar antes de continuar.'}
              required
            />
          </div>
          <div className="catalog__selection-stack">
            <CheckboxGroup
              name="catalog-coverage"
              label="Cobertura operativa"
              hint="Selecciona todas las zonas que puede atender la flotilla."
              options={COVERAGE_OPTIONS}
              value={coverage}
              onValueChange={setCoverage}
              required
            />
            <RadioGroup
              id="catalog-priority"
              name="catalog-priority"
              label="Prioridad de atención"
              options={PRIORITY_OPTIONS}
              value={priority}
              onValueChange={setPriority}
              error={priority ? undefined : 'Selecciona una prioridad.'}
              orientation="horizontal"
              required
            />
          </div>
        </div>
        <div className="catalog__validation">
          <ValidationSummary errors={validationErrors} />
        </div>
      </CatalogSection>

      <CatalogSection
        title="Cards"
        description="Default, glass, bordered-tone, raised, and interactive surfaces without app-owned repair classes."
      >
        <div className="catalog__cards">
          <Card shadow>
            <CardHeader title="Entregas de hoy" description="Ejecución de última milla" />
            <CardContent>
              <p className="catalog__sample-copy">148 rutas activas con 96.4% de cumplimiento.</p>
            </CardContent>
          </Card>
          <Card glass>
            <CardHeader title="Seguimiento en contexto" description="Superficie translúcida adaptativa" />
            <CardContent>
              <p className="catalog__sample-copy">El desenfoque y la transparencia rotan con el tema.</p>
            </CardContent>
          </Card>
          <Card tone="rose" toneBorder>
            <CardHeader title="Atención operativa" description="Tres rutas necesitan revisión" />
            <CardContent>
              <Badge tone="rose">3 pendientes</Badge>
            </CardContent>
          </Card>
          <Card interactive raised tabIndex={0}>
            <CardHeader title="Capacidad disponible" description="Red nacional de flotillas" />
            <CardContent>
              <p className="catalog__sample-copy">Consulta cobertura y unidades listas para asignación.</p>
            </CardContent>
          </Card>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Feedback"
        description="Loading, empty, and recovery states remain readable without page-specific layout assumptions."
      >
        <div className="catalog__grid">
          <Card>
            <EmptyState
              icon={PackageCheck}
              titleAs="h3"
              title="No hay pendientes"
              description="Todas las rutas de este periodo tienen evidencia completa."
              action={<Button size="sm" variant="secondary">Actualizar</Button>}
            />
          </Card>
          <Card>
            <div className="catalog__row">
              <Spinner label="Cargando rutas" />
              <Spinner size="sm" label="Cargando" />
              <Spinner size="lg" label="Sincronizando" />
            </div>
          </Card>
          <Card>
            <SectionHeading
              title="Toast"
              description="The result of an action the person just did. The app mounts one Toaster."
            />
            <div className="catalog__row">
              <Button size="sm" variant="secondary" onClick={() => toast.success('Pago enviado')}>
                Éxito
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  toast.error('No se pudo guardar', {
                    description: 'Revisa tu conexión e intenta de nuevo.',
                    action: { label: 'Reintentar', onClick: () => toast.success('Guardado') },
                  })
                }
              >
                Error
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => toast.success('Ruta archivada', { action: { label: 'Deshacer', onClick: () => undefined } })}
              >
                Con «Deshacer»
              </Button>
              <Button size="sm" variant="secondary" onClick={() => toast.warning('Se importaron 18 de 20 filas')}>
                Aviso
              </Button>
            </div>
          </Card>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Tabs"
        description="Automatic and manual activation, orientation, roving focus, and panel relationships are package-owned."
      >
        <div className="catalog__grid">
          <Tabs defaultValue="summary">
            <TabsList aria-label="Route record">
              <TabsTrigger value="summary">Summary</TabsTrigger>
              <TabsTrigger value="evidence">Evidence</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>
            <TabsContent value="summary">
              <Card padding="sm">Live route status and assignment summary.</Card>
            </TabsContent>
            <TabsContent value="evidence">
              <Card padding="sm">Delivery photos and recipient evidence.</Card>
            </TabsContent>
            <TabsContent value="history">
              <Card padding="sm">Chronological route activity.</Card>
            </TabsContent>
          </Tabs>

          <Tabs defaultValue="daily" orientation="vertical" activationMode="manual">
            <TabsList variant="line" aria-label="Report period">
              <TabsTrigger value="daily">Daily</TabsTrigger>
              <TabsTrigger value="weekly">Weekly</TabsTrigger>
              <TabsTrigger value="monthly" disabled>Monthly</TabsTrigger>
            </TabsList>
            <TabsContent value="daily">
              <Card padding="sm">Daily operational performance.</Card>
            </TabsContent>
            <TabsContent value="weekly">
              <Card padding="sm">Weekly operational performance.</Card>
            </TabsContent>
            <TabsContent value="monthly">
              <Card padding="sm">Monthly operational performance.</Card>
            </TabsContent>
          </Tabs>

          <Tabs defaultValue="fleets" data-testid="gallery-tabs-brand">
            <TabsList variant="brand" aria-label="Demand view">
              <TabsTrigger value="fleets"><Truck aria-hidden />Fleets</TabsTrigger>
              <TabsTrigger value="clients"><Users aria-hidden />Clients</TabsTrigger>
              <TabsTrigger value="units"><Boxes aria-hidden />Units</TabsTrigger>
            </TabsList>
            <TabsContent value="fleets">
              <Card padding="sm">Brand view switch, md.</Card>
            </TabsContent>
            <TabsContent value="clients">
              <Card padding="sm">Demand by client.</Card>
            </TabsContent>
            <TabsContent value="units">
              <Card padding="sm">Demand by unit type.</Card>
            </TabsContent>
          </Tabs>

          <Tabs defaultValue="week" data-testid="gallery-tabs-brand-compact">
            <TabsList variant="brand" size="compact" aria-label="Projection range">
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
            </TabsList>
            <TabsContent value="week">
              <Card padding="sm">Brand view switch, compact, in a toolbar.</Card>
            </TabsContent>
            <TabsContent value="month">
              <Card padding="sm">Monthly projection.</Card>
            </TabsContent>
          </Tabs>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Route navigation"
        description="Real links keep current-page state, counts, and narrow-screen overflow separate from in-panel tabs."
      >
        <NavigationTabs
          aria-label="Case workflow"
          currentPath="/workflow/send"
          LinkComponent={CatalogNavigationLink}
          items={[
            { href: '/workflow', label: 'Cases', exact: true, badge: 18 },
            { href: '/workflow/confirm', label: 'To confirm', badge: 7 },
            { href: '/workflow/send', label: 'To send', badge: 4 },
            { href: '/workflow/evidence', label: 'Evidence to approve', badge: 2 },
            { href: '/workflow/upload', label: 'To upload', badgeLoading: true },
            { href: '/workflow/penalties', label: 'Penalties' },
          ]}
        />
      </CatalogSection>

      <CatalogSection
        title="Dialogs and sheets"
        description="Centered workflows, destructive confirmations, and edge panels share one focus, layering, and responsive surface contract."
      >
        <div className="catalog__row">
          <DialogRoot>
            <DialogTrigger asChild>
              <Button variant="secondary">Open dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Assign fleet</DialogTitle>
                <DialogDescription>
                  Confirm the unit and operating coverage before continuing.
                </DialogDescription>
              </DialogHeader>
              <Input label="Route" defaultValue="ROUTE-001" fullWidth />
              <FormField label="Operating team" fullWidth>
                <WorkspaceRichSelect defaultValue="liveops" />
              </FormField>
              <FormField label="Assignment date" fullWidth>
                <DatePicker defaultValue="2026-07-15" fullWidth />
              </FormField>
              <DialogFooter>
                <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
                <DialogClose asChild><Button>Assign route</Button></DialogClose>
              </DialogFooter>
            </DialogContent>
          </DialogRoot>

          <AlertDialogRoot>
            <AlertDialogTrigger asChild>
              <Button variant="danger">Open confirmation</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete route?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone and removes its assignment history.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep route</AlertDialogCancel>
                <AlertDialogAction variant="danger">Delete route</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialogRoot>

          <SheetRoot>
            <SheetTrigger asChild>
              <Button variant="outline">Open sheet</Button>
            </SheetTrigger>
            <SheetContent side="right" width="md">
              <SheetHeader>
                <SheetTitle>Route filters</SheetTitle>
                <SheetDescription>Limit the routes visible in this workspace.</SheetDescription>
              </SheetHeader>
              <Input label="Client" placeholder="Search by client" fullWidth />
              <SheetFooter>
                <SheetClose asChild><Button>Apply filters</Button></SheetClose>
              </SheetFooter>
            </SheetContent>
          </SheetRoot>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Pagination"
        description="Controlled result navigation owns range math, valid bounds, responsive labels, and accessible announcements."
      >
        <div className="catalog__pagination-stack">
          <Pagination
            page={paginationPage}
            pageSize={20}
            totalItems={94}
            onPageChange={setPaginationPage}
            aria-label="Route results pages"
          />
          <Pagination
            page={1}
            pageSize={20}
            totalItems={0}
            onPageChange={() => {}}
            disabled
            aria-label="Empty results pages"
          />
        </div>
      </CatalogSection>

      <CatalogSection
        title="Table"
        description="Data-driven and compound semantic tables share responsive overflow, density, row interaction, and theme behavior."
      >
        <div className="catalog__grid">
          <Table
            label="Rutas de ejemplo"
            stickyFirstColumn
            rows={[
              { id: 'ROUTE-001', client: 'Example Co.', status: 'En ruta', amount: 18450 },
              { id: 'ROUTE-002', client: 'Northwind', status: 'Entregada', amount: 22390 },
              { id: 'ROUTE-003', client: 'Contoso', status: 'Por asignar', amount: 12800 },
            ]}
            getRowKey={(row) => row.id}
            columns={[
              { key: 'id', header: 'Ruta' },
              { key: 'client', header: 'Cliente' },
              { key: 'status', header: 'Estado' },
              {
                key: 'amount',
                header: 'Importe',
                align: 'end',
                render: (row) => `$${row.amount.toLocaleString('es-MX')}`,
              },
            ]}
          />

          <Table
            label="Sin rutas (conserva los encabezados)"
            rows={[]}
            empty="Sin rutas para este filtro"
            columns={[
              { key: 'id', header: 'Ruta' },
              { key: 'client', header: 'Cliente' },
              { key: 'status', header: 'Estado' },
            ]}
          />

          <div style={{ maxHeight: 120, overflow: 'auto' }} data-testid="catalog-sticky-box">
            <Table aria-label="Encabezado fijo en un contenedor propio" overflow={false} stickyHeader>
              <TableHeader>
                <TableRow>
                  <TableHead>Ruta</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {['001', '002', '003', '004', '005', '006'].map((id) => (
                  <TableRow key={id}>
                    <TableCell>ROUTE-{id}</TableCell>
                    <TableCell>En ruta</TableCell>
                  </TableRow>
                ))}
                <TableEmpty colSpan={2}>Fin de la lista</TableEmpty>
              </TableBody>
            </Table>
          </div>

          <Table
            aria-label="Workspace access"
            scrollLabel="Workspace access table"
            density="compact"
          >
            <TableCaption>Access by operating team</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Team</TableHead>
                <TableHead>Access</TableHead>
                <TableHead numeric>Users</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                aria-label="Open Dispatcher permissions"
                data-state={selectedRole === 'dispatcher' ? 'selected' : undefined}
                onClick={() => setSelectedRole('dispatcher')}
              >
                <TableCell>Dispatcher</TableCell>
                <TableCell><Badge tone="green">Editor</Badge></TableCell>
                <TableCell numeric>1,240</TableCell>
                <TableCell><Button size="xs" variant="ghost">Review</Button></TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Operations</TableCell>
                <TableCell><Badge tone="neutral">Read only</Badge></TableCell>
                <TableCell numeric>86</TableCell>
                <TableCell>Managed centrally</TableCell>
              </TableRow>
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4}>2 team profiles</TableCell>
              </TableRow>
            </TableFooter>
          </Table>

          <div data-testid="gallery-table-subtle-row" style={{ minWidth: 0 }}>
            <Table aria-label="Rutas con fila de totales">
              <TableHeader>
                <TableRow>
                  <TableHead>Ruta</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead numeric>Importe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>ROUTE-001</TableCell>
                  <TableCell>Example Co.</TableCell>
                  <TableCell numeric>$18,450</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>ROUTE-002</TableCell>
                  <TableCell>Northwind</TableCell>
                  <TableCell numeric>$22,390</TableCell>
                </TableRow>
                <TableRow tone="subtle">
                  <TableCell>Total</TableCell>
                  <TableCell>2 rutas</TableCell>
                  <TableCell numeric>$40,840</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div data-testid="gallery-table-subtle-sticky" style={{ minWidth: 0 }}>
            <Table aria-label="Rutas con fila de totales y primera columna fija" stickyFirstColumn>
              <TableHeader>
                <TableRow>
                  <TableHead>Ruta</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead numeric>Importe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>ROUTE-001</TableCell>
                  <TableCell>Example Co.</TableCell>
                  <TableCell numeric>$18,450</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>ROUTE-002</TableCell>
                  <TableCell>Northwind</TableCell>
                  <TableCell numeric>$22,390</TableCell>
                </TableRow>
                <TableRow tone="subtle">
                  <TableCell>Total</TableCell>
                  <TableCell>2 rutas</TableCell>
                  <TableCell numeric>$40,840</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div style={{ display: 'grid', gap: 16, minWidth: 0 }} data-testid="gallery-table-frames">
            <div data-testid="gallery-table-frame-bare">
              <TableFrame>
                <Table aria-label="Marco sin encabezado" bare>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ruta</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell>ROUTE-001</TableCell>
                      <TableCell>En ruta</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableFrame>
            </div>
            <div data-testid="gallery-table-frame-titled">
              <TableFrame title="Rutas del día" description="Marco con encabezado propio.">
                <Table aria-label="Marco con título" bare>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ruta</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell>ROUTE-001</TableCell>
                      <TableCell>En ruta</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableFrame>
            </div>
          </div>

          <div data-testid="gallery-segmented-described" style={{ minWidth: 0 }}>
            <SegmentedControl<'day' | 'week'>
              aria-label="Periodo del reporte"
              aria-describedby="gallery-segmented-help"
              value="week"
              onChange={() => {}}
              options={[
                { value: 'day', label: 'Día' },
                { value: 'week', label: 'Semana' },
              ]}
            />
            <p id="gallery-segmented-help" style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--pr-fg-muted)' }}>
              La semana empieza el lunes.
            </p>
          </div>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Page chrome"
        description="The standard page header, KPI tile, toolbar surface, icon-only button, and confirm dialog the staff apps share."
      >
        <div className="catalog__grid">
          <div style={{ display: 'grid', gap: '16px' }}>
            <PageHeader
              eyebrow="Finanzas"
              title="Cobranza"
              subtitle="Resumen de cobranza de la semana en curso."
              actions={
                <>
                  <Button size="sm" variant="secondary">Exportar</Button>
                  <Button size="sm" variant="primary">Nueva nota</Button>
                </>
              }
            />
            <Toolbar>
              <Input aria-label="Buscar" placeholder="Buscar cliente" />
              <Button size="sm" variant="ghost">Filtros</Button>
              <IconButton label="Actualizar" icon={<Search />} size="sm" />
            </Toolbar>
          </div>
          <div className="catalog__row">
            <StatTile
              label="Flotillas activas"
              value={42}
              hint="últimos 30 días"
              icon={Truck}
              tone="blue"
              trendValue={12}
            />
            <StatTile
              label="Cobranza vencida"
              value="$18,450"
              icon={CircleDollarSign}
              tone="rose"
              trendValue={-3}
              footer="vs. semana pasada"
            />
            <StatTile label="Rutas del día" value={128} icon={MapPinned} />
            <StatTile label="Flotillas con documentos vencidos esta semana" value={7} truncateLabel />
          </div>
          <div className="catalog__row">
            <IconButton label="Editar" icon={<Search />} size="sm" variant="default" />
            <IconButton label="Primario" icon={<Plus />} variant="primary" />
            <IconButton label="Peligro" icon={<Trash2 />} variant="danger" />
            <IconButton label="Compacto" icon={<Boxes />} compact />
            <IconButton label="Icono grande" icon={<Search />} iconSize={24} />
            <FilterChipRow aria-label="Estado con error" aria-describedby="gallery-chip-error" invalid>
              <FilterChip>Pendiente</FilterChip>
              <FilterChip>Listo</FilterChip>
            </FilterChipRow>
            <span id="gallery-chip-error">Elige un estado.</span>
            <Button size="sm" variant="secondary" onClick={() => setConfirmOpen(true)}>
              Abrir confirmación
            </Button>
            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Eliminar registro"
              description="Esta acción no se puede deshacer."
              confirmLabel="Eliminar"
              destructive
              icon={Trash2}
              onConfirm={() => setConfirmOpen(false)}
            />
          </div>
        </div>
      </CatalogSection>

      <CatalogSection
        title="Lists"
        description="One job, one component: the page, its header and KPIs, the filters that narrow a list, and the framed table with its pager. See docs/crystal-guide.md § 5b."
      >
        <Page width="full" className="catalog__list-page" data-testid="catalog-list-page">
          <PageHeader
            eyebrow="Supply"
            title="Colocadas"
            subtitle="Unidades colocadas en proyectos activos."
            actions={
              <SegmentedControl<ListView>
                aria-label="Vista"
                value={listView}
                onChange={setListView}
                options={[
                  { value: 'all', label: 'Todas', count: LIST_ROWS.length },
                  { value: 'mine', label: 'Mis', count: LIST_ROWS.filter((row) => row.mine).length },
                ]}
              />
            }
          />
          <StatTileGrid columns={3}>
            <StatTile label="Colocadas" value={128} icon={Truck} tone="blue" trendValue={8} />
            <StatTile label="Pendientes" value={12} icon={Boxes} tone="amber" hint="revisión Liveops" />
            <StatTile label="Nuevas esta semana" value={9} icon={Users} tone="green" trendValue={4} />
          </StatTileGrid>
          <FilterChipRow aria-label="Estado de la colocación">
            {LIST_STATUS_CHIPS.map((chip) => (
              <FilterChip
                key={chip.value}
                active={listStatus === chip.value}
                dot={chip.value !== 'all'}
                tone={chip.tone}
                count={
                  chip.value === 'all'
                    ? LIST_ROWS.length
                    : LIST_ROWS.filter((row) => row.status === chip.value).length
                }
                onClick={() => setListStatus(chip.value)}
              >
                {chip.label}
              </FilterChip>
            ))}
          </FilterChipRow>
          <Toolbar>
            <SearchField aria-label="Buscar colocadas" placeholder="Buscar conductor o placa" />
            <ToolbarGroup>
              <DateRangeFilter
                aria-label="Fechas"
                value={listRange}
                onChange={setListRange}
                presets={LIST_PRESETS}
                labels={LIST_DATE_LABELS}
                locale="es-MX"
              />
              <MultiSelect
                variant="filter"
                options={FILTER_STATUSES}
                value={listOrigins}
                onChange={setListOrigins}
                placeholder="Origen"
                clearLabel="Todos — Origen"
                aria-label="Filtrar por origen"
              />
            </ToolbarGroup>
            <ToolbarSpacer />
            <SegmentedControl<ListLayout>
              aria-label="Presentación"
              value={listLayout}
              onChange={setListLayout}
              options={[
                { value: 'list', label: 'Lista' },
                { value: 'board', label: 'Tablero', icon: LayoutDashboard },
              ]}
            />
          </Toolbar>
          <TableFrame
            title={listView === 'mine' ? 'Mis colocadas' : 'Todas las colocadas'}
            count={listRows.length}
            countLabel={(count) => `${count} filas`}
            actions={
              <Button size="sm" variant="secondary">
                Exportar CSV
              </Button>
            }
            footer={
              <Pagination
                page={listPage}
                pageSize={20}
                totalItems={128}
                onPageChange={setListPage}
                labels={LIST_PAGINATION_LABELS}
                aria-label="Páginas de colocadas"
              />
            }
          >
            <Table aria-label="Colocadas" scrollLabel="Colocadas table" bare>
              <TableHeader>
                <TableRow>
                  <TableHead>Conductor</TableHead>
                  <TableHead>Proyecto</TableHead>
                  <TableHead>Origen</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {listRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <span className="catalog__cell-lead">
                        <Avatar name={row.driver} size="sm" decorative />
                        {row.driver}
                      </span>
                    </TableCell>
                    <TableCell>{row.project}</TableCell>
                    <TableCell>
                      <span className="catalog__cell-lead">
                        <StatusDot tone={row.originTone} />
                        {row.origin}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge tone={row.statusTone} dot>
                        {row.statusLabel}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
          <SectionHeading
            eyebrow="Detalle"
            title="Piezas sueltas"
            description="Avatar, IconTile y StatusDot resuelven su color en CSS desde los mismos tonos que Badge."
            actions={
              <Button size="sm" variant="ghost">
                Ver guía
              </Button>
            }
          />
          <div className="catalog__row">
            <Avatar name="Ana Operadora" size="xs" />
            <Avatar name="Carlos Ruta" size="sm" />
            <Avatar name="María Logística" size="md" />
            <Avatar name="Luis Afiliación" size="lg" tone="green" />
            <IconTile icon={Truck} tone="blue" size="sm" />
            <IconTile icon={Boxes} />
            <IconTile icon={Users} tone="green" size="lg" />
            <IconTile icon={Trash2} tone="danger" />
            <StatusDot tone="success" size="md" label="Activo" />
            <StatusDot tone="warning" size="md" label="Pendiente" />
            <StatusDot tone="rose" size="md" label="Rechazado" />
            <SegmentedControl<'day' | 'week'>
              aria-label="Granularidad"
              size="lg"
              value="week"
              onChange={() => {}}
              options={[
                { value: 'day', label: 'Día' },
                { value: 'week', label: 'Semana' },
              ]}
            />
          </div>
          <TableFrame title="Cargando" description="La tabla compuesta mientras carga.">
            <TableSkeleton rows={3} columns={4} label="Cargando tabla" />
          </TableFrame>
        </Page>
      </CatalogSection>

      <CatalogSection
        title="Patterns"
        description="Notice, DetailList, ItemList, SplitView, Stack and Disclosure: the inbox, record panel, banner, spacing and collapsible patterns apps used to build with local CSS."
      >
        <PatternsDemo />
      </CatalogSection>

      <CatalogSection
        title="Comments"
        description="CommentThread: internal comments about one record — mentions with suggestions, quoted replies, reactions, files and an AI agent writing. Controlled; the app owns fetching."
      >
        <CommentThreadDemo />
      </CatalogSection>
    </main>
  );
}

function PatternsDemo() {
  const [openId, setOpenId] = useState<string | null>('ruiz');
  const rows = [
    { id: 'ruiz', title: 'Transportes Ruiz', description: '¿Cuándo pagan la semana 46? Necesito la fecha exacta para mis conductores.', meta: 'hace 3 h', unread: true, count: '2' },
    { id: 'lopez', title: 'Fletes López y Asociados con un nombre muy largo que no cabe', description: 'Gracias, ya recibí el pago.', meta: 'ayer', unread: false, count: null },
    { id: 'norte', title: 'Logística del Norte', description: 'Adjunto la factura corregida.', meta: 'lun', unread: false, count: null },
  ];
  const current = rows.find((row) => row.id === openId) ?? null;
  return (
    <Stack data-testid="patterns-demo">
      <Notice tone="warning" title="Semana cerrada" actions={<Button size="sm" variant="secondary">Reabrir</Button>} onDismiss={() => {}}>
        Los cambios se aplican en la próxima semana.
      </Notice>
      <Notice tone="info">Los datos se actualizan cada hora.</Notice>
      <Notice data-testid="gallery-notice-one-line-action" tone="danger" size="sm" actions={<Button size="sm" variant="ghost">Reintentar</Button>}>
        No pudimos cargar la cobertura de cierre.
      </Notice>
      <Notice tone="success" title="Pago enviado" size="sm">La flota recibirá el depósito mañana.</Notice>
      <Notice tone="danger" title="No se pudo guardar">Revisa la conexión e inténtalo de nuevo.</Notice>
      <Notice tone="neutral" icon={false}>Sin cambios desde la última revisión.</Notice>
      <DetailList columns={3}>
        <DetailItem label="RFC">ABC010203XY1</DetailItem>
        <DetailItem label="Saldo" numeric>$12,400.00</DetailItem>
        <DetailItem label="Correo" />
        <DetailItem label="Notas" span="full">Prefiere recibir el estado de cuenta por correo los lunes antes de las diez de la mañana.</DetailItem>
      </DetailList>
      <div style={{ maxWidth: 320 }}>
        <DetailList layout="inline" density="compact">
          <DetailItem label="RFC">ABC010203XY1</DetailItem>
          <DetailItem label="Saldo" numeric>$12,400.00</DetailItem>
          <DetailItem label="Correo" />
        </DetailList>
      </div>
      <Stack direction="row" gap="sm" align="center" wrap data-testid="stack-row-demo">
        <Badge tone="green">Activa</Badge>
        <Badge tone="neutral">Sin incidencias</Badge>
        <Button size="sm" variant="secondary">Acción</Button>
      </Stack>
      <div data-testid="disclosure-demo">
        <Disclosure title="Historial de pagos" description="Últimas cuatro semanas" trailing={<Badge tone="neutral" size="sm">4</Badge>} defaultOpen>
          <Stack gap="sm">
            <span>Semana 46: $12,400.00</span>
            <span>Semana 45: $9,870.00</span>
          </Stack>
        </Disclosure>
        <Disclosure title="Notas internas">Sin notas.</Disclosure>
        <Disclosure variant="card" title="Datos fiscales" trailing={<Badge tone="warning" size="sm">Pendiente</Badge>}>
          Falta la constancia de situación fiscal.
        </Disclosure>
      </div>
      <div data-testid="ticket-desk-demo" style={{ maxWidth: 420, border: '1px solid var(--pr-border)' }}>
        <ItemList aria-label="Ejemplo de bandeja de tickets">
          <ItemRow
            tone="danger"
            unread
            leading={<Avatar name="Transportes Ruiz" tone={toneFromString('ruiz')} decorative />}
            title="Transportes Ruiz"
            description={<><strong>Flota:</strong> ¿Cuándo pagan la semana 46?</>}
            meta="hace 3 h"
            footer={<><Badge tone="danger" size="sm">Antigüedad &gt;24 h</Badge>2 aclaraciones · 1 chat · Sin asignar</>}
            onClick={() => {}}
          />
          <ItemRow
            tone="warning"
            unread
            selected
            leading={<Avatar name="Logística del Norte" tone={toneFromString('norte')} decorative />}
            title="Logística del Norte"
            description={<><strong>Flota:</strong> Adjunto la factura corregida.</>}
            meta="hace 20 min"
            footer={<><Badge tone="warning" size="sm">Responder en 12 min</Badge>1 aclaración · Atiende Ana Ruiz</>}
            onClick={() => {}}
          />
          <ItemRow
            leading={<Avatar name="Fletes López" tone={toneFromString('lopez')} decorative />}
            title="Fletes López"
            description={<><strong>Soporte:</strong> Ya revisamos el cargo.</>}
            meta="ayer"
            footer="En proceso · 1 aclaración · Atiende Ana Ruiz"
            onClick={() => {}}
          />
          <ItemRow
            leading={<Avatar name="Ruta Dorada" tone={toneFromString('dorada')} decorative />}
            title="Ruta Dorada"
            description={<><strong>Asistente:</strong> Te avisamos cuando Finanzas responda.</>}
            meta="lun"
            footer="Espera a la flota · 1 chat · Sin asignar"
            onClick={() => {}}
          />
        </ItemList>
      </div>
      <SplitView
        style={{ height: 320 }}
        listLabel="Conversaciones"
        detailLabel="Detalle"
        detailOpen={current != null}
        onBack={() => setOpenId(null)}
        listHeader={<SearchField fullWidth aria-label="Buscar conversación" placeholder="Buscar" />}
        list={
          <ItemList aria-label="Flotas">
            {rows.map((row) => (
              <ItemRow
                key={row.id}
                selected={row.id === openId}
                unread={row.unread}
                title={row.title}
                description={row.description}
                meta={row.meta}
                leading={<Avatar name={row.title} size="sm" decorative />}
                trailing={row.count ? <Badge tone="warning" size="sm">{row.count}</Badge> : undefined}
                onClick={() => setOpenId(row.id)}
              />
            ))}
          </ItemList>
        }
        detail={
          current ? (
            <Stack>
              <SectionHeading title={current.title} />
              <DetailList>
                <DetailItem label="Última actividad">{current.meta}</DetailItem>
                <DetailItem label="Mensaje" span="full">{current.description}</DetailItem>
              </DetailList>
            </Stack>
          ) : (
            <EmptyState icon={Mail} title="Elige una conversación" description="El detalle aparece aquí." />
          )
        }
      />
    </Stack>
  );
}

export function UiLightCatalog() {
  return <UiCatalog mode="light" />;
}

export function UiDarkCatalog() {
  return <UiCatalog mode="dark" />;
}

export function PaginationDemo({
  initialPage = 2,
  totalItems = 94,
}: {
  initialPage?: number;
  totalItems?: number;
}) {
  const [page, setPage] = useState(initialPage);
  return (
    <div style={{ boxSizing: 'border-box', width: '100%', padding: 24 }}>
      <Pagination
        page={page}
        pageSize={20}
        totalItems={totalItems}
        onPageChange={setPage}
        aria-label="Route results pages"
      />
    </div>
  );
}

export function InvalidPaginationDemo() {
  return (
    <Pagination
      page={0}
      pageSize={20}
      totalItems={94}
      onPageChange={() => {}}
      aria-label="Invalid route results pages"
    />
  );
}

function DialogCatalog({ mode }: { mode: CatalogMode }) {
  return (
    <div data-testid={`dialog-${mode}-catalog`}>
      <Dialog
        open
        onClose={() => {}}
        title="Asignar flotilla"
        description="Confirma la unidad y la cobertura antes de continuar."
        footer={
          <>
            <Button variant="ghost">Cancelar</Button>
            <Button>Asignar ruta</Button>
          </>
        }
      >
        <div className="catalog__grid">
          <Input label="Ruta" defaultValue="ROUTE-001" fullWidth />
          <Select
            label="Unidad"
            defaultValue="van"
            options={[{ value: 'van', label: 'Small Van' }]}
            fullWidth
          />
        </div>
      </Dialog>
    </div>
  );
}

export function DialogLightCatalog() {
  return <DialogCatalog mode="light" />;
}

export function DialogDarkCatalog() {
  return <DialogCatalog mode="dark" />;
}

const SHELL_SECTIONS: NavSection[] = [
  {
    id: 'main',
    items: [{ href: '/inicio', label: 'Inicio', icon: LayoutDashboard }],
  },
  {
    id: 'operacion',
    label: 'Operación',
    items: [
      { href: '/rutas', label: 'Rutas', icon: MapPinned, badge: 4 },
      {
        id: 'red',
        label: 'Red de transporte',
        icon: Truck,
        children: [
          { href: '/flotillas', label: 'Flotillas', icon: Users },
          { href: '/unidades', label: 'Unidades', icon: Boxes },
        ],
      },
      { href: '/finanzas', label: 'Finanzas', icon: CircleDollarSign },
    ],
  },
];

const STAFF_SHELL: StaffShellContextValue = {
  user: { id: 'catalog-user', name: 'Mariana Example', email: 'mariana@example.com' },
  profileHref: '#perfil',
  preferences: { theme: 'light', locale: 'es' },
  notifications: {
    unreadCount: 1,
    href: '#notificaciones',
    items: [
      {
        id: 'catalog-notification',
        title: 'Ruta lista para revisión',
        body: 'ROUTE-001 recibió evidencia nueva.',
        createdAt: '2026-07-28T18:00:00.000Z',
        timeLabel: 'Hace 8 min',
      },
    ],
  },
  setTheme: () => {},
  setLocale: () => {},
  markNotificationRead: () => {},
  signOut: () => {},
};

function ShellCatalog({ mode }: { mode: CatalogMode }) {
  const shellContext: StaffShellContextValue = {
    ...STAFF_SHELL,
    preferences: { ...STAFF_SHELL.preferences, theme: mode },
  };

  return (
    <StaffShellProvider value={shellContext}>
      <AppShell
        sections={SHELL_SECTIONS}
        currentPath="/rutas"
        subtitle="Operations"
        primaryAction={<Button icon={Plus} fullWidth>Nueva ruta</Button>}
        globalHeader={
          <GlobalHeader
            currentSub="liveops"
            start={<SidebarTrigger />}
          />
        }
      >
        <main className="catalog__shell-content" data-testid={`shell-${mode}-catalog`}>
          <Card shadow>
            <CardHeader title="Rutas activas" />
            <CardContent><strong>148</strong></CardContent>
          </Card>
          <Card shadow>
            <CardHeader title="Cumplimiento" />
            <CardContent><strong>96.4%</strong></CardContent>
          </Card>
          <Card shadow>
            <CardHeader title="Alertas" />
            <CardContent><Badge tone="warning" icon={Bell}>4 abiertas</Badge></CardContent>
          </Card>
        </main>
      </AppShell>
    </StaffShellProvider>
  );
}

export function ShellLightCatalog() {
  return <ShellCatalog mode="light" />;
}

export function ShellDarkCatalog() {
  return <ShellCatalog mode="dark" />;
}
