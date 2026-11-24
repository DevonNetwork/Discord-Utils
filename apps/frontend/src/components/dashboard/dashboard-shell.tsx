'use client';

import { useCallback, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MenuLinesGlyph, SidebarPanelGlyph } from '@/components/icons/nav-icons';
import { AddAccountModal } from './add-account-modal';
import { DashboardAuthProvider, useDashboardSessionLoader } from './dashboard-auth-context';
import { resolveDashboardBreadcrumb } from './navigation';
import {
  clampSidebarWidth,
  getClientSidebarWidthSnapshot,
  getServerSidebarWidthSnapshot,
  SIDEBAR_DEFAULT_WIDTH,
  subscribeSidebarWidth,
  writeStoredSidebarWidth,
} from './sidebar-layout';
import { SidebarNav } from './sidebar-nav';

interface DashboardShellProps {
  children: ReactNode;
}

export function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dragSidebarWidth, setDragSidebarWidth] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const storedSidebarWidth = useSyncExternalStore(
    subscribeSidebarWidth,
    getClientSidebarWidthSnapshot,
    getServerSidebarWidthSnapshot,
  );
  const sidebarWidth = dragSidebarWidth ?? storedSidebarWidth;

  const handleSidebarResize = useCallback((nextWidth: number) => {
    setDragSidebarWidth(clampSidebarWidth(nextWidth));
  }, []);

  const handleSidebarResizeEnd = useCallback((finalWidth: number) => {
    writeStoredSidebarWidth(finalWidth);
    setDragSidebarWidth(null);
  }, []);

  const handleResetSidebarWidth = useCallback(() => {
    writeStoredSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
    setDragSidebarWidth(null);
  }, []);

  const { state, retry, logout, isLoggingOut, logoutError, clearLogoutError } =
    useDashboardSessionLoader();

  if (state.status === 'loading') {
    return <DashboardLoadingSkeleton />;
  }

  if (state.status === 'error') {
    return <DashboardSessionError message={state.message} onRetry={retry} />;
  }

  const breadcrumb = resolveDashboardBreadcrumb(pathname);

  return (
    <DashboardAuthProvider
      data={state.data}
      isLoggingOut={isLoggingOut}
      logoutError={logoutError}
      logout={logout}
      clearLogoutError={clearLogoutError}
    >
      <div className="flex min-h-dvh bg-[#16171d] text-white">
        <SidebarNav
          collapsed={sidebarCollapsed}
          width={sidebarWidth}
          onResize={handleSidebarResize}
          onResizeEnd={handleSidebarResizeEnd}
          onResetWidth={handleResetSidebarWidth}
          onToggleCollapse={() => setSidebarCollapsed((current) => !current)}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center border-b border-white/[0.06] bg-[#16171d]/90 px-4 backdrop-blur-md sm:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.08] bg-[#1c1d25] text-[#c5c0d2] transition-colors hover:border-white/[0.16] hover:text-white active:scale-[0.97] lg:hidden"
              >
                <MenuLinesGlyph className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                tabIndex={sidebarCollapsed ? 0 : -1}
                aria-hidden={!sidebarCollapsed}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className={`hidden h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-[#1c1d25] text-[#a59fb2] transition-[width,opacity,transform,margin,border-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/[0.18] hover:text-white active:scale-[0.97] motion-reduce:transition-none lg:flex ${
                  sidebarCollapsed
                    ? 'mr-0.5 w-8 scale-100 opacity-100'
                    : 'pointer-events-none -mr-2.5 w-0 scale-90 border-transparent opacity-0'
                }`}
              >
                <SidebarPanelGlyph className="h-[17px] w-[17px] shrink-0" />
              </button>

              <nav aria-label="Breadcrumb" className="min-w-0">
                <ol className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1c1d25] px-3 py-1 text-xs">
                  <li className="truncate text-[#867e8e]">{breadcrumb.section}</li>
                  <li aria-hidden="true" className="text-[#565261]">
                    /
                  </li>
                  <li aria-current="page" className="truncate font-medium text-white">
                    {breadcrumb.page}
                  </li>
                </ol>
              </nav>
            </div>
          </header>

          <main className="flex-1 px-5 py-7 sm:px-8 sm:py-8 lg:px-10">
            <div className="w-full">{children}</div>
          </main>
        </div>
      </div>
      <AddAccountModal />
    </DashboardAuthProvider>
  );
}

function DashboardLoadingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="flex min-h-dvh bg-[#16171d] text-white"
    >
      <div className="hidden h-dvh w-[304px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#121318] p-4 lg:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-3 pb-2">
            <div className="h-9 w-9 rounded-full bg-white/[0.08]" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-24 rounded bg-white/[0.08]" />
              <div className="h-2.5 w-20 rounded bg-white/[0.05]" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-9 w-full rounded-[10px] bg-white/[0.06]" />
            <div className="h-9 w-full rounded-[10px] bg-white/[0.04]" />
            <div className="h-9 w-full rounded-[10px] bg-white/[0.04]" />
          </div>
        </div>
        <div className="h-14 w-full rounded-xl bg-white/[0.06]" />
      </div>

      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center border-b border-white/[0.06] px-6 sm:px-8">
          <div className="h-6 w-36 rounded-full bg-white/[0.06]" />
        </div>
        <div className="w-full space-y-6 px-5 py-8 sm:px-8 lg:px-10">
          <div className="h-8 w-36 rounded-lg bg-white/[0.08]" />
          <div className="w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#121318]">
            <div className="h-52 w-full bg-white/[0.05] sm:h-60 lg:h-64" />
            <div className="flex flex-wrap items-end gap-6 px-6 pb-8 sm:px-8 lg:px-10">
              <div className="-mt-16 h-32 w-32 rounded-full bg-white/[0.08] ring-[8px] ring-[#121318]" />
              <div className="space-y-2 pb-2">
                <div className="h-7 w-52 rounded bg-white/[0.07]" />
                <div className="h-4 w-32 rounded bg-white/[0.05]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface DashboardSessionErrorProps {
  message: string;
  onRetry: () => void;
}

function DashboardSessionError({ message, onRetry }: DashboardSessionErrorProps) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#16171d] px-6 py-16 text-white">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-[#3b3440] bg-[#121318] p-6">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-[#867e8e]">
            SESSION CHECK
          </p>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-white">
            Unable to load your dashboard
          </h1>
          <p className="text-sm leading-relaxed text-[#867e8e]">{message}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onRetry} className="du-outline-button text-sm">
            Try again
          </button>
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm text-[#867e8e] transition-colors hover:text-white"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
