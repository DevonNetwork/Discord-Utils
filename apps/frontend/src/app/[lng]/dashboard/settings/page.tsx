import type { Metadata } from 'next';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { SettingsWorkspace } from '@/components/dashboard/settings-workspace';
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
    title: t('meta.settingsTitle'),
    description: t('meta.settingsDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard/settings'),
    },
  };
}

export default function SettingsPage() {
  return <SettingsWorkspace />;
}
