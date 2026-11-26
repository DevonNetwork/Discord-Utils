import type { Metadata } from 'next';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { SnowflakeWorkspace } from '@/components/dashboard/snowflake-workspace';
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
    title: t('meta.snowflakeTitle'),
    description: t('meta.snowflakeDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard/snowflake'),
    },
  };
}

export default function SnowflakePage() {
  return <SnowflakeWorkspace />;
}
