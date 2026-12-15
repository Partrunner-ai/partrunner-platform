export { AppLauncher, type AppLauncherProps } from './AppLauncher';
export {
  BELL_ARRIVAL_SOUND_IDS,
  BELL_RING_SOUND_IDS,
  DEFAULT_BELL_SOUND,
  isStaffBellSound,
  playBellSound,
  type BellArrivalSoundId,
  type BellRingSoundId,
  type StaffBellSound,
} from './bellSound';
export { BrandMark, type BrandMarkProps } from './BrandMark';
export { BrandWordmark, type BrandWordmarkProps } from './BrandWordmark';
export {
  AppShell,
  SidebarTrigger,
  isNavItemActive,
  useSidebar,
  type AppShellInitialState,
  type AppShellProps,
  type LinkComponent,
  type NavIcon,
  type NavItem,
  type NavSection,
} from './AppShell';
export { GlobalHeader, type GlobalHeaderProps } from './GlobalHeader';
export {
  useShellNavigation,
  type ShellNavigateEvent,
  type ShellNavigationMode,
  type ShellNavigationPage,
  type ShellNavigationValue,
} from './NavigationContext';
export { NAV_MEMORY_IGNORE, navMemoryCookieNames } from './navMemory';
export { LocaleToggle, type LocaleToggleProps } from './LocaleToggle';
export {
  NOTIFICATION_REFRESH_MS,
  NotificationCenter,
  type NotificationCenterLabels,
  type NotificationCenterProps,
} from './NotificationCenter';
export {
  PendientesTray,
  type PendientesTrayLabels,
  type PendientesTrayProps,
} from './PendientesTray';
export {
  PendienteAttachments,
  pendienteAttachmentIds,
  pendienteAttachmentsBusy,
  releasePendienteAttachments,
  type PendienteAttachment,
  type PendienteAttachmentsLabels,
  type PendienteAttachmentsProps,
} from './PendienteAttachments';
export {
  PendienteDetailPanel,
  type PendienteCloseAction,
  type PendienteDetailPanelProps,
} from './PendienteDetailPanel';
export {
  buildPendienteClosePayload,
  buildPendienteCreatePayload,
  createPendientesHttpClient,
  isPendienteClosed,
  normalizePendienteDetail,
  type PendientesHttpClient,
  type PendientesHttpClientOptions,
} from './pendienteApi';
export {
  PENDIENTE_CLOSE_FILES_MAX,
  PENDIENTE_CREATE_FILES_MAX,
  PENDIENTE_FILE_ACCEPT,
  PENDIENTE_FILE_MAX_BYTES,
  PENDIENTE_IMAGE_MAX_EDGE,
  PENDIENTE_TEXT_MAX,
  decodePendienteImage,
  pendienteCloseErrorMessage,
  pendienteFileKind,
  pendienteFileProblemMessage,
  pendienteUploadErrorMessage,
  preparePendienteFile,
  type DecodedPendienteImage,
  type PendienteFileKind,
  type PendienteFileProblem,
  type PendienteImageDecoder,
  type PreparePendienteFileOptions,
  type PreparePendienteFileResult,
  type PreparedPendienteFile,
} from './pendienteFiles';
export {
  isSafePendienteHref,
  normalizePendientes,
  type StaffPendientesSnapshot,
} from './pendientes';
export {
  StaffShellProvider,
  useStaffShell,
  type StaffLocale,
  type StaffNotification,
  type StaffNotificationsState,
  type StaffPendientesState,
  type StaffPendingAppCount,
  type StaffPendingBucket,
  type StaffPendienteDetail,
  type StaffPendienteBlock,
  type StaffPendienteLink,
  type StaffPendienteMessage,
  type StaffPendienteFile,
  type StaffPendingCloseInput,
  type StaffPendingCreateInput,
  type StaffPendingCreateResult,
  type StaffPendingFileKind,
  type StaffPendingFileUploadResult,
  type StaffPendingItem,
  type StaffPendingPerson,
  type StaffPendingUrgency,
  type StaffShellContextValue,
  type StaffShellMutation,
  type StaffShellPage,
  type StaffShellPreferences,
  type StaffShellProviderProps,
  type StaffShellUser,
  type StaffTheme,
} from './StaffShellContext';
export {
  STAFF_SHELL_SNAPSHOT_VERSION,
  isStaffShellSnapshot,
  parseStaffShellSnapshot,
  type StaffShellSnapshot,
  type StaffShellSnapshotNotification,
  type StaffShellSnapshotPreferences,
  type StaffShellSnapshotUser,
  type StaffShellSnapshotV1,
} from './StaffShellSnapshot';
export { ThemeToggle, type ThemeToggleProps } from './ThemeToggle';
export { UserMenu, type UserMenuItem, type UserMenuProps } from './UserMenu';

// Re-export the registry so consumers can import both from one place.
export {
  APPS,
  APP_NAV_APPS,
  appHref,
  buildAppUrl,
  configureAppRegistry,
  findApp,
  type AppLink,
  type AppTone,
} from '@partrunner-ai/app-registry';
