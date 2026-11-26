import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { PLANNED_TOOL_MAP } from '@/components/dashboard/navigation';
import { PlannedToolView } from '@/components/dashboard/planned-tool-view';
import { getT } from '@/i18n/server';

interface PlannedToolPageProps {
  params: Promise<{ lng: string; tool: string }>;
}

export async function generateMetadata({ params }: PlannedToolPageProps): Promise<Metadata> {
  const { lng, tool } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const item = PLANNED_TOOL_MAP[tool];
  if (!item) {
    const { t } = await getT('common', { lng: language });
    return { title: t('states.notFoundTitle') };
  }
  const { t } = await getT('dashboard', { lng: language });
  return {
    title: t(`navItems.${item.id}.label`, { defaultValue: item.label }),
    description: t(`navItems.${item.id}.summary`, { defaultValue: item.summary }),
  };
}

export default async function PlannedToolPage({ params }: PlannedToolPageProps) {
  const { lng, tool } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const item = PLANNED_TOOL_MAP[tool];
  if (!item) {
    notFound();
  }

  return <PlannedToolView tool={item} language={language} />;
}
