import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { buildLanguageAlternates } from '@/i18n/paths';
import { getT } from '@/i18n/server';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lng: string }>;
}): Promise<Metadata> {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getT('dashboard', { lng: language }),
    getT('common', { lng: language }),
  ]);

  return {
    title: {
      default: t('meta.dashboardTitle'),
      template: tCommon('meta.titleTemplate'),
    },
    description: t('meta.dashboardDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard'),
    },
  };
}

interface DashboardLayoutProps {
  children: ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return <DashboardShell>{children}</DashboardShell>;
}
