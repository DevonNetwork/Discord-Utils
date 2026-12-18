import type { ComponentType } from 'react';
import {
  BadgeGlyph,
  EmbedCardGlyph,
  MarkdownGlyph,
  OverviewGlyph,
  PermissionsGlyph,
  QuestsGlyph,
  RichPresenceGlyph,
  SettingsGlyph,
  SlashCommandGlyph,
  UserLookupGlyph,
  SnowflakeGlyph,
  TimestampGlyph,
  WebhookGlyph,
  type NavIconProps,
} from '@/components/icons/nav-icons';
import { stripLocaleFromPath } from '@/i18n/paths';

export type NavItemStatus = 'live' | 'planned';

export interface DashboardNavItem {
  id: string;
  label: string;
  href: string;
  section: string;
  summary: string;
  status: NavItemStatus;
  isNew?: boolean;
  icon: ComponentType<NavIconProps>;
}

export interface DashboardNavGroup {
  id: string;
  label: string;
  items: readonly DashboardNavItem[];
}

export const DASHBOARD_NAV_GROUPS: readonly DashboardNavGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        href: '/dashboard',
        section: 'Workspace',
        summary: 'Account identity, active session health, and quick access to Discord utilities.',
        status: 'live',
        icon: OverviewGlyph,
      },
      {
        id: 'quests',
        label: 'Quests',
        href: '/dashboard/quests',
        section: 'Workspace',
        summary: 'Browse available Discord quests, preview rewards, and track progress.',
        status: 'live',
        icon: QuestsGlyph,
      },
      {
        id: 'rpc',
        label: 'Custom RPC',
        href: '/dashboard/rpc',
        section: 'Workspace',
        summary:
          'Design a custom Rich Presence activity and broadcast it live to your Discord profile.',
        status: 'live',
        isNew: true,
        icon: RichPresenceGlyph,
      },
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    items: [
      {
        id: 'snowflake',
        label: 'Snowflake ID',
        href: '/dashboard/snowflake',
        section: 'Utilities',
        summary:
          'Decode any 64-bit Discord ID into its exact creation time, worker, process, and bitfields.',
        status: 'live',
        icon: SnowflakeGlyph,
      },
      {
        id: 'timestamps',
        label: 'Timestamps',
        href: '/dashboard/timestamps',
        section: 'Utilities',
        summary:
          'Generate dynamic Discord timestamp tags that automatically adapt to every member timezone.',
        status: 'live',
        icon: TimestampGlyph,
      },
      {
        id: 'lookup',
        label: 'User Lookup',
        href: '/dashboard/lookup',
        section: 'Utilities',
        summary: 'Look up any Discord user by ID and see their profile, badges and account age.',
        status: 'live',
        isNew: true,
        icon: UserLookupGlyph,
      },
      {
        id: 'embed-builder',
        label: 'Embed Builder',
        href: '/dashboard/embed-builder',
        section: 'Utilities',
        summary:
          'Compose rich Discord embeds visually and export clean, schema-validated JSON payloads.',
        status: 'live',
        isNew: true,
        icon: EmbedCardGlyph,
      },
      {
        id: 'permissions',
        label: 'Permissions',
        href: '/dashboard/permissions',
        section: 'Utilities',
        summary:
          'Calculate and inspect Discord role and bot permission bitfields with clear flag explanations.',
        status: 'live',
        isNew: true,
        icon: PermissionsGlyph,
      },
      {
        id: 'badge',
        label: 'Badges',
        href: '/dashboard/badge',
        section: 'Utilities',
        summary:
          'Track quest-level badge unlocks stored in MongoDB, plus Nitro and Boost reference sets.',
        status: 'live',
        isNew: true,
        icon: BadgeGlyph,
      },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    items: [
      {
        id: 'webhooks',
        label: 'Webhooks',
        href: '/dashboard/webhooks',
        section: 'Developer',
        summary:
          'Build, inspect, and test official Discord webhook payloads with structured validation.',
        status: 'live',
        isNew: true,
        icon: WebhookGlyph,
      },
      {
        id: 'markdown',
        label: 'Markdown',
        href: '/dashboard/markdown',
        section: 'Developer',
        summary:
          'Preview Discord formatting syntax, code blocks, spoilers, and headings before posting.',
        status: 'live',
        isNew: true,
        icon: MarkdownGlyph,
      },
      {
        id: 'commands',
        label: 'Slash Commands',
        href: '/dashboard/commands',
        section: 'Developer',
        summary:
          'Design slash and context menu commands, preview them, and export registration-ready JSON.',
        status: 'live',
        isNew: true,
        icon: SlashCommandGlyph,
      },
    ],
  },
] as const;

export const SETTINGS_NAV_ITEM: DashboardNavItem = {
  id: 'settings',
  label: 'Settings',
  href: '/dashboard/settings',
  section: 'Account',
  summary: 'Your profile, language, Local Mode, and signed-in devices.',
  status: 'live',
  icon: SettingsGlyph,
};

export const ALL_DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = [
  ...DASHBOARD_NAV_GROUPS.flatMap((group) => group.items),
  SETTINGS_NAV_ITEM,
];

export const PLANNED_TOOL_MAP: Readonly<Record<string, DashboardNavItem>> = Object.fromEntries(
  ALL_DASHBOARD_NAV_ITEMS.filter((item) => item.status === 'planned').map((item) => [
    item.id,
    item,
  ]),
);

export function isNavItemActive(itemHref: string, pathname: string): boolean {
  const normalizedPath = stripLocaleFromPath(pathname).replace(/\/+$/, '') || '/';
  if (itemHref === '/dashboard') {
    return normalizedPath === '/dashboard';
  }
  return normalizedPath === itemHref || normalizedPath.startsWith(`${itemHref}/`);
}

export function resolveDashboardBreadcrumb(pathname: string): {
  section: string;
  page: string;
} {
  const matched = ALL_DASHBOARD_NAV_ITEMS.find((item) => isNavItemActive(item.href, pathname));
  if (!matched) {
    return { section: 'Workspace', page: 'Overview' };
  }
  return { section: matched.section, page: matched.label };
}
