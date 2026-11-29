import { describe, expect, it } from 'vitest';
import {
  isNavItemActive,
  PLANNED_TOOL_MAP,
  resolveDashboardBreadcrumb,
} from '@/components/dashboard/navigation';

describe('dashboard navigation helpers', () => {
  it('matches exact overview path without matching subroutes', () => {
    expect(isNavItemActive('/dashboard', '/dashboard')).toBe(true);
    expect(isNavItemActive('/dashboard', '/dashboard/')).toBe(true);
    expect(isNavItemActive('/dashboard', '/dashboard/snowflake')).toBe(false);
  });

  it('matches nested utility paths accurately', () => {
    expect(isNavItemActive('/dashboard/snowflake', '/dashboard/snowflake')).toBe(true);
    expect(isNavItemActive('/dashboard/snowflake', '/dashboard/snowflake/details')).toBe(true);
    expect(isNavItemActive('/dashboard/timestamps', '/dashboard/snowflake')).toBe(false);
    expect(isNavItemActive('/dashboard', '/ar/dashboard')).toBe(true);
    expect(isNavItemActive('/dashboard/settings', '/ar/dashboard/settings')).toBe(true);
    expect(isNavItemActive('/dashboard', '/ar/dashboard/settings')).toBe(false);
  });

  it('resolves section and page breadcrumbs for every route', () => {
    expect(resolveDashboardBreadcrumb('/dashboard')).toEqual({
      section: 'Workspace',
      page: 'Overview',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/quests')).toEqual({
      section: 'Workspace',
      page: 'Quests',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/snowflake')).toEqual({
      section: 'Utilities',
      page: 'Snowflake ID',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/settings')).toEqual({
      section: 'Account',
      page: 'Settings',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/permissions')).toEqual({
      section: 'Utilities',
      page: 'Permissions',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/badge')).toEqual({
      section: 'Utilities',
      page: 'Badges',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/webhooks')).toEqual({
      section: 'Developer',
      page: 'Webhooks',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/markdown')).toEqual({
      section: 'Developer',
      page: 'Markdown',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/commands')).toEqual({
      section: 'Developer',
      page: 'Slash Commands',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/lookup')).toEqual({
      section: 'Utilities',
      page: 'User Lookup',
    });
    expect(resolveDashboardBreadcrumb('/dashboard/unknown')).toEqual({
      section: 'Workspace',
      page: 'Overview',
    });
  });

  it('indexes planned tools by slug for dynamic route lookup', () => {
    expect(Object.keys(PLANNED_TOOL_MAP)).toEqual([]);
  });
});
