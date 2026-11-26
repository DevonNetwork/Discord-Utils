import type { Metadata } from 'next';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { BadgeWorkspace } from '@/components/dashboard/badge-workspace';
import { buildLanguageAlternates } from '@/i18n/paths';
import { getT } from '@/i18n/server';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lng: string }>;
}): Promise<Metadata> {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const { t } = await getT('dashboard', { lng: language });

  return {
    title: t('meta.badgesTitle'),
    description: t('meta.badgesDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard/badge'),
    },
  };
}

export default function BadgePage() {
  return <BadgeWorkspace />;
}
