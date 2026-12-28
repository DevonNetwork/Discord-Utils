'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { getLanguageDirection } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { LocalizedLink, useAppLanguage } from '@/components/i18n/localized-link';
import {
  ChevronRightGlyph,
  CloseCrossGlyph,
  SidebarPanelGlyph,
} from '@/components/icons/nav-icons';
import {
  DASHBOARD_NAV_GROUPS,
  isNavItemActive,
  SETTINGS_NAV_ITEM,
  type DashboardNavItem,
} from './navigation';
import { useUnseenQuestCount } from '@/lib/unseen-quests-store';
import { ProfileMenu } from './profile-menu';
import {
  clampSidebarWidth,
  getClientCollapsedSidebarGroupsSnapshot,
  getServerCollapsedSidebarGroupsSnapshot,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_RESIZE_STEP,
  SIDEBAR_RESIZE_STEP_LARGE,
  subscribeCollapsedSidebarGroups,
  toggleCollapsedSidebarGroup,
  writeStoredCollapsedSidebarGroups,
} from './sidebar-layout';

interface SidebarNavProps {
  collapsed: boolean;
  width: number;
  onResize: (nextWidth: number) => void;
  onResizeEnd: (finalWidth: number) => void;
  onResetWidth: () => void;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarNav({
  collapsed,
  width,
  onResize,
  onResizeEnd,
  onResetWidth,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const { t } = useT(['dashboard', 'common']);
  const language = useAppLanguage();
  const isRtl = getLanguageDirection(language) === 'rtl';
  const pathname = usePathname();
  const [isResizing, setIsResizing] = useState(false);
  const collapsedGroups = useSyncExternalStore(
    subscribeCollapsedSidebarGroups,
    getClientCollapsedSidebarGroupsSnapshot,
    getServerCollapsedSidebarGroupsSnapshot,
  );
  const collapsedGroupSet = useMemo(() => new Set(collapsedGroups), [collapsedGroups]);

  const handleToggleGroup = useCallback(
    (groupId: string) => {
      writeStoredCollapsedSidebarGroups(toggleCollapsedSidebarGroup(collapsedGroups, groupId));
    },
    [collapsedGroups],
  );

  const dragStateRef = useRef<{
    startX: number;
    startWidth: number;
    latestWidth: number;
  } | null>(null);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    if (!isResizing) {
      return;
    }

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) {
        return;
      }
      const delta = isRtl ? drag.startX - event.clientX : event.clientX - drag.startX;
      const nextWidth = clampSidebarWidth(drag.startWidth + delta);
      drag.latestWidth = nextWidth;
      onResize(nextWidth);
    };

    const finishResize = () => {
      const drag = dragStateRef.current;
      dragStateRef.current = null;
      setIsResizing(false);
      if (drag) {
        onResizeEnd(drag.latestWidth);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };
  }, [isResizing, isRtl, onResize, onResizeEnd]);

  const handleResizePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (collapsed || event.button !== 0) {
      return;
    }
    event.preventDefault();
    dragStateRef.current = {
      startX: event.clientX,
      startWidth: width,
      latestWidth: width,
    };
    setIsResizing(true);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (collapsed) {
      return;
    }

    const step = event.shiftKey ? SIDEBAR_RESIZE_STEP_LARGE : SIDEBAR_RESIZE_STEP;
    const growDelta = isRtl ? -step : step;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        onResizeEnd(clampSidebarWidth(width + growDelta));
        break;
      case 'ArrowLeft':
        event.preventDefault();
        onResizeEnd(clampSidebarWidth(width - growDelta));
        break;
      case 'ArrowUp':
        event.preventDefault();
        onResizeEnd(clampSidebarWidth(width + step));
        break;
      case 'ArrowDown':
        event.preventDefault();
        onResizeEnd(clampSidebarWidth(width - step));
        break;
      case 'Home':
        event.preventDefault();
        onResizeEnd(SIDEBAR_MIN_WIDTH);
        break;
      case 'End':
        event.preventDefault();
        onResizeEnd(SIDEBAR_MAX_WIDTH);
        break;
      case 'Enter':
      case '0':
        event.preventDefault();
        onResetWidth();
        break;
      default:
        break;
    }
  };

  const unseenQuestCount = useUnseenQuestCount();

  const settingsActive = isNavItemActive(SETTINGS_NAV_ITEM.href, pathname);

  const renderSidebarBody = (isCollapsed: boolean, isMobileDrawer: boolean) => {
    const firstExpandedGroupIndex = DASHBOARD_NAV_GROUPS.findIndex(
      (candidate) => !collapsedGroupSet.has(candidate.id),
    );

    return (
      <div className="flex h-full flex-col bg-[#121318] text-white">
        <div className="flex h-[68px] shrink-0 items-center px-3">
          <div className="flex min-w-0 flex-1 items-center ps-[6px]">
            <LocalizedLink
              href="/dashboard"
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              title={isCollapsed ? t('brand.name', { ns: 'common' }) : undefined}
              className="flex min-w-0 flex-1 items-center rounded-lg transition-opacity hover:opacity-90"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center">
                <Image
                  src="/discord-utils-icon.png"
                  alt=""
                  width={36}
                  height={36}
                  priority
                  className="h-9 w-9 object-contain"
                />
              </span>

              <span
                className={`grid min-w-0 flex-1 transition-[grid-template-columns,opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isCollapsed
                    ? 'pointer-events-none -translate-x-1.5 grid-cols-[0fr] opacity-0 rtl:translate-x-1.5'
                    : 'translate-x-0 grid-cols-[1fr] opacity-100 delay-[35ms]'
                }`}
              >
                <span className="block min-w-0 overflow-hidden whitespace-nowrap ps-3">
                  <span className="block truncate text-[15px] font-semibold leading-tight tracking-[-0.025em] text-white">
                    {t('brand.slug', { ns: 'common' })}
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] leading-tight text-[#787384]">
                    {t('brand.personalWorkspace', { ns: 'common' })}
                  </span>
                </span>
              </span>
            </LocalizedLink>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label={t('shell.closeNav')}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#867e8e] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.96]"
              >
                <CloseCrossGlyph className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                tabIndex={isCollapsed ? -1 : 0}
                aria-hidden={isCollapsed}
                aria-label={t('shell.collapseSidebar')}
                title={t('shell.collapseSidebar')}
                className={`flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg text-[#7d7889] transition-[width,opacity,transform,color,background-color] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white/[0.06] hover:text-white active:scale-[0.96] motion-reduce:transition-none ${
                  isCollapsed
                    ? 'pointer-events-none w-0 scale-90 opacity-0'
                    : 'w-8 scale-100 opacity-100'
                }`}
              >
                <SidebarPanelGlyph className="h-[18px] w-[18px] shrink-0 rtl:scale-x-[-1]" />
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label={t('shell.workspaceNavigation')}
          className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-4"
        >
          <div>
            {DASHBOARD_NAV_GROUPS.map((group, groupIndex) => {
              const isGroupCollapsed = collapsedGroupSet.has(group.id);
              const isLastGroup = groupIndex === DASHBOARD_NAV_GROUPS.length - 1;
              const hasActiveItem = group.items.some((item) =>
                isNavItemActive(item.href, pathname),
              );
              const panelId = `sidebar-group-${isMobileDrawer ? 'mobile' : 'desktop'}-${group.id}`;
              const showRailDivider =
                !isGroupCollapsed &&
                firstExpandedGroupIndex !== -1 &&
                groupIndex > firstExpandedGroupIndex;
              const hideInCollapsedRail = isCollapsed && isGroupCollapsed;
              const groupLabel = t(`groups.${group.id}`, { defaultValue: group.label });

              return (
                <section key={group.id} aria-label={groupLabel}>
                  <div
                    className={`-mx-1 grid transition-[grid-template-rows,opacity] duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      hideInCollapsedRail
                        ? 'pointer-events-none my-0 grid-rows-[0fr] opacity-0'
                        : '-my-1 grid-rows-[1fr] opacity-100'
                    }`}
                  >
                    <div className="overflow-hidden px-1 py-1">
                      <div
                        className={`relative flex h-7 items-center ${
                          isGroupCollapsed && !isLastGroup ? 'mb-1' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleGroup(group.id)}
                          aria-expanded={!isGroupCollapsed}
                          aria-controls={panelId}
                          aria-hidden={isCollapsed}
                          tabIndex={isCollapsed ? -1 : 0}
                          title={
                            isGroupCollapsed
                              ? t('shell.expandGroup', { label: groupLabel })
                              : t('shell.collapseGroup', { label: groupLabel })
                          }
                          className={`group/section flex h-7 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-start transition-[opacity,transform,background-color,color] duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white/[0.04] active:scale-[0.985] motion-reduce:transition-none ${
                            isCollapsed
                              ? 'pointer-events-none -translate-x-1.5 opacity-0 rtl:translate-x-1.5'
                              : 'translate-x-0 opacity-100 delay-[40ms]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`truncate text-[11px] font-medium uppercase tracking-[0.09em] transition-colors duration-150 ${
                                isGroupCollapsed && hasActiveItem
                                  ? 'text-[#cbc6d8] group-hover/section:text-white'
                                  : 'text-[#666272] group-hover/section:text-[#b4aec2]'
                              }`}
                            >
                              {groupLabel}
                            </span>

                            {isGroupCollapsed && hasActiveItem ? (
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#b39aff]"
                              />
                            ) : null}
                          </span>

                          <ChevronRightGlyph
                            className={`h-3.5 w-3.5 shrink-0 text-[#5b5768] transition-[transform,color] duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/section:text-[#b4aec2] motion-reduce:transition-none ${
                              isGroupCollapsed ? 'rotate-0 rtl:rotate-180' : 'rotate-90'
                            }`}
                          />
                        </button>

                        {showRailDivider ? (
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute left-1/2 top-1/2 h-px w-5 -translate-x-1/2 -translate-y-1/2 bg-white/[0.08] transition-opacity duration-[200ms] motion-reduce:transition-none ${
                              isCollapsed ? 'opacity-100 delay-[60ms]' : 'opacity-0'
                            }`}
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div
                    id={panelId}
                    aria-hidden={isGroupCollapsed}
                    inert={isGroupCollapsed || undefined}
                    className={`-mx-1 grid transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      isGroupCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                    }`}
                  >
                    <div className="overflow-hidden px-1">
                      <ul className={`space-y-0.5 pt-1 ${isLastGroup ? 'pb-1' : 'pb-4'}`}>
                        {group.items.map((item) => (
                          <li key={item.id}>
                            <SidebarLink
                              item={item}
                              active={isNavItemActive(item.href, pathname)}
                              collapsed={isCollapsed}
                              unseenCount={item.id === 'quests' ? unseenQuestCount : 0}
                              onSelect={isMobileDrawer ? onCloseMobile : undefined}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </nav>

        <div className="shrink-0 space-y-2.5 px-3 py-3">
          <SidebarLink
            item={SETTINGS_NAV_ITEM}
            active={settingsActive}
            collapsed={isCollapsed}
            onSelect={isMobileDrawer ? onCloseMobile : undefined}
          />

          <ProfileMenu collapsed={isCollapsed} />
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        aria-label={t('shell.primarySidebar')}
        style={{ width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : width }}
        className={`sticky top-0 z-30 hidden h-dvh shrink-0 lg:block ${
          isResizing
            ? ''
            : 'transition-[width] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
        }`}
      >
        {renderSidebarBody(collapsed, false)}

        {!collapsed ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('shell.resizeSidebar')}
            aria-valuemin={SIDEBAR_MIN_WIDTH}
            aria-valuemax={SIDEBAR_MAX_WIDTH}
            aria-valuenow={width}
            tabIndex={0}
            title={t('shell.resizeSidebarHint')}
            onPointerDown={handleResizePointerDown}
            onDoubleClick={onResetWidth}
            onKeyDown={handleResizeKeyDown}
            className="group/resize absolute inset-y-0 -end-[5px] z-40 flex w-[10px] cursor-col-resize touch-none items-center justify-center focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              className={`h-full transition-colors duration-150 ${
                isResizing
                  ? 'w-[2px] bg-[#b39aff]'
                  : 'w-[1px] bg-transparent group-hover/resize:w-[2px] group-hover/resize:bg-[#b39aff]/65 group-focus-visible/resize:w-[2px] group-focus-visible/resize:bg-[#b39aff]'
              }`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1/2 left-1/2 h-9 w-[4px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-150 ${
                isResizing
                  ? 'bg-[#b39aff] opacity-100'
                  : 'bg-[#b39aff]/80 opacity-0 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100'
              }`}
            />
          </div>
        ) : null}
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('shell.navMenu')}
        >
          <button
            type="button"
            aria-label={t('shell.dismissNav')}
            onClick={onCloseMobile}
            className="du-backdrop-in fixed inset-0 bg-black/65 backdrop-blur-[2px]"
          />
          <aside className="du-drawer-in relative z-10 h-dvh w-[328px] max-w-[88vw] shadow-[16px_0_48px_rgba(0,0,0,0.6)]">
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}

interface SidebarLinkProps {
  item: DashboardNavItem;
  active: boolean;
  collapsed: boolean;
  unseenCount?: number;
  onSelect?: () => void;
}

function SidebarLink({ item, active, collapsed, unseenCount = 0, onSelect }: SidebarLinkProps) {
  const { t } = useT(['dashboard', 'common']);
  const Icon = item.icon;
  const label = t(`navItems.${item.id}.label`, { defaultValue: item.label });

  return (
    <LocalizedLink
      href={item.href}
      onClick={onSelect}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={`group flex h-10 items-center rounded-[10px] ps-[14.5px] pe-2.5 text-[13.5px] font-medium transition-colors duration-150 active:scale-[0.985] ${
        active
          ? 'bg-[#24252e] text-white'
          : 'text-[#aba6b8] hover:bg-white/[0.045] hover:text-[#f0eef6]'
      }`}
    >
      <Icon
        className={`h-[18px] w-[18px] shrink-0 transition-colors duration-150 ${
          active ? 'text-white' : 'text-[#757082] group-hover:text-[#cbc6d8]'
        }`}
      />

      <span
        className={`grid min-w-0 flex-1 items-center transition-[grid-template-columns,opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          collapsed
            ? 'pointer-events-none -translate-x-1.5 grid-cols-[0fr] opacity-0 rtl:translate-x-1.5'
            : 'translate-x-0 grid-cols-[1fr] opacity-100 delay-[35ms]'
        }`}
      >
        <span className="flex min-w-0 items-center justify-between gap-2 overflow-hidden whitespace-nowrap ps-3">
          <span className="truncate">{label}</span>

          {unseenCount > 0 ? (
            <span
              aria-label={t('navItems.quests.unseenCount', {
                count: unseenCount,
                defaultValue: '{{count}} new',
              })}
              className="shrink-0 rounded-full bg-[#5865f2] px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white"
            >
              {unseenCount > 99 ? '99+' : unseenCount}
            </span>
          ) : item.isNew ? (
            <span className="shrink-0 rounded-full bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] leading-none text-white">
              {t('actions.new', { ns: 'common' })}
            </span>
          ) : item.status === 'planned' ? (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] leading-none ${
                active ? 'bg-white/[0.1] text-[#d9d5e6]' : 'bg-white/[0.05] text-[#7c7788]'
              }`}
            >
              {t('actions.soon', { ns: 'common' })}
            </span>
          ) : null}
        </span>
      </span>
    </LocalizedLink>
  );
}
