import type { ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import type { AppLink } from '@partrunner-ai/app-registry';
import { AppLauncher } from './AppLauncher';
import { SidebarTrigger } from './AppShell';
import { GoToPalette } from './GoToPalette';
import { appNavApps } from './navShared';
import { WayBackSection } from './WayBackChip';
import {
  HeaderOwnsSidebarTriggerContext,
  useShellNavigation,
} from './NavigationContext';
import {
  NotificationCenter,
  type NotificationCenterLabels,
} from './NotificationCenter';
import {
  type StaffLocale,
  type StaffTheme,
  useStaffShell,
} from './StaffShellContext';
import { PendientesTray } from './PendientesTray';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu, type UserMenuItem } from './UserMenu';

interface GlobalHeaderMessages {
  landmark: string;
  launcher: string;
  apps: string;
  profile: string;
  signOut: string;
  userMenu: string;
  theme: (current: StaffTheme, next: StaffTheme) => string;
  notifications: NotificationCenterLabels;
}

const THEME_NAMES: Record<StaffLocale, Record<StaffTheme, string>> = {
  es: { light: 'claro', dark: 'oscuro', system: 'automático' },
  en: { light: 'light', dark: 'dark', system: 'system' },
};

const THEME_CYCLE: StaffTheme[] = ['light', 'dark', 'system'];

function nextTheme(theme: StaffTheme): StaffTheme {
  return THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length]!;
}

const MESSAGES: Record<StaffLocale, GlobalHeaderMessages> = {
  es: {
    landmark: 'Barra global',
    launcher: 'Aplicaciones',
    apps: 'Aplicaciones',
    profile: 'Perfil y preferencias',
    signOut: 'Cerrar sesión',
    userMenu: 'Menú de usuario',
    theme: (current, next) =>
      `Tema ${THEME_NAMES.es[current]}. Cambiar a ${THEME_NAMES.es[next]}`,
    notifications: {
      trigger: 'Notificaciones',
      title: 'Notificaciones',
      markAllRead: 'Marcar todas como leídas',
      empty: 'No tienes notificaciones nuevas.',
      loading: 'Cargando notificaciones…',
      viewAll: 'Ver todas en Nexus',
    },
  },
  en: {
    landmark: 'Global bar',
    launcher: 'Applications',
    apps: 'Applications',
    profile: 'Profile and preferences',
    signOut: 'Sign out',
    userMenu: 'User menu',
    theme: (current, next) =>
      `Theme: ${THEME_NAMES.en[current]}. Switch to ${THEME_NAMES.en[next]}`,
    notifications: {
      trigger: 'Notifications',
      title: 'Notifications',
      markAllRead: 'Mark all as read',
      empty: 'You have no new notifications.',
      loading: 'Loading notifications…',
      viewAll: 'View all in Nexus',
    },
  },
};

export interface GlobalHeaderProps {
  /** Breadcrumbs, page title, search, and other host-owned page context. */
  start?: ReactNode;
  /** Subdomain of the current app, highlighted in the launcher. */
  currentSub?: string;
  /** Optional registry override for staged or audience-filtered launchers. */
  apps?: AppLink[];
  /** Host-specific user actions, rendered after the canonical profile link. */
  userMenuItems?: UserMenuItem[];
  /**
   * Show the theme button. Default `true`. Set `false` for an app that has one
   * theme (the fleet portal is light only): the button is then not rendered.
   */
  showThemeToggle?: boolean;
  className?: string;
}

/**
 * Fixed staff control order:
 * page context → pendientes (only with `pendientes`) → notifications → launcher → avatar.
 *
 * Durable theme and locale preferences belong on the canonical profile page.
 */
export function GlobalHeader({
  start,
  currentSub,
  apps,
  userMenuItems = [],
  showThemeToggle = true,
  className,
}: GlobalHeaderProps) {
  const shell = useStaffShell();
  const { locale } = shell.preferences;
  const messages = MESSAGES[locale];
  const nav = useShellNavigation();
  const unified = nav?.mode === 'unified' ? nav : null;
  const navSub = unified ? (unified.appSub ?? currentSub) : currentSub;
  const navApps = unified ? appNavApps(apps) : [];
  const profileItem: UserMenuItem = {
    label: messages.profile,
    href: shell.profileHref,
    icon: <UserRound size={16} aria-hidden />,
  };

  return (
    <header
      className={`pr-global-header${className ? ` ${className}` : ''}`}
      data-navigation={unified ? unified.mode : undefined}
      aria-label={messages.landmark}
    >
      {unified ? <SidebarTrigger /> : null}
      {unified ? (
        <WayBackSection
          nav={unified}
          currentSub={navSub}
          headerSub={currentSub}
          locale={locale}
        />
      ) : null}
      {unified ? (
        <HeaderOwnsSidebarTriggerContext.Provider value>
          <div className="pr-global-header__start">{start}</div>
        </HeaderOwnsSidebarTriggerContext.Provider>
      ) : (
        <div className="pr-global-header__start">{start}</div>
      )}
      <div className="pr-global-header__spacer" />
      <div className="pr-global-header__controls">
        {unified ? (
          <GoToPalette
            nav={unified}
            apps={navApps}
            currentSub={navSub}
            locale={locale}
            extraPages={shell.pages}
          />
        ) : null}
        {/* De vuelta a pedido de Sebastián (2026-10-29): sin él el tema sólo
            se cambiaba desde el perfil de Nexus, y Nexus lo tenía en su header
            propio mientras el resto de las apps no. */}
        {showThemeToggle ? (
          <ThemeToggle
            theme={shell.preferences.theme}
            onThemeChange={shell.setTheme}
            applyToDocument={false}
            allowSystem
            label={messages.theme(
              shell.preferences.theme,
              nextTheme(shell.preferences.theme),
            )}
          />
        ) : null}
        {shell.pendientes ? (
          <PendientesTray
            pendientes={shell.pendientes}
            locale={locale}
            onOpen={shell.refreshPendientes ?? shell.refreshNotifications}
            onClaim={shell.claimPendiente}
            onClaimed={shell.refreshPendientes ?? shell.refreshNotifications}
            onLoadPeople={shell.loadPendingPeople}
            onCreate={shell.createPendiente}
            onCreated={shell.refreshPendientes ?? shell.refreshNotifications}
            onUploadFile={shell.uploadPendienteFile}
            onLoadPendiente={shell.loadPendiente}
            onClosePendiente={shell.closePendiente}
            onPendienteClosed={shell.refreshPendientes ?? shell.refreshNotifications}
            fileHref={shell.pendienteFileHref}
          />
        ) : null}
        <NotificationCenter
          items={shell.notifications.items}
          unreadCount={shell.notifications.unreadCount}
          unseenCount={shell.notifications.unseenCount}
          sound={shell.notifications.sound}
          href={shell.notifications.href}
          locale={locale}
          loading={shell.notifications.loading}
          onNotificationRead={shell.markNotificationRead}
          onMarkAllRead={shell.markAllNotificationsRead}
          onOpen={shell.markNotificationsSeen}
          onRefresh={shell.refreshNotifications}
          labels={messages.notifications}
        />
        <AppLauncher
          apps={apps}
          currentSub={currentSub}
          label={messages.launcher}
          triggerLabel={messages.launcher}
        />
        <span className="pr-global-header__divider" aria-hidden />
        <UserMenu
          name={shell.user.name}
          email={shell.user.email}
          avatarUrl={shell.user.avatarUrl}
          compact
          triggerLabel={messages.userMenu}
          items={[profileItem, ...userMenuItems]}
          onSignOut={shell.signOut}
          signOutLabel={messages.signOut}
        />
      </div>
    </header>
  );
}
