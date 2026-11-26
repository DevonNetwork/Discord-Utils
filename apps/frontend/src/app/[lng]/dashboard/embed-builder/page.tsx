import type { Metadata } from 'next';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { EmbedBuilderDemo } from '@/components/landing/builders/embed-builder-demo';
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
    title: t('meta.embedBuilderTitle'),
    description: t('meta.embedBuilderDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard/embed-builder'),
    },
  };
}

export default async function EmbedBuilderPage({ params }: { params: Promise<{ lng: string }> }) {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const { t } = await getT('dashboard', { lng: language });

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {t('toolPages.embedBuilderHeading')}
        </h1>
        <p className="text-sm text-[#867e8e]">{t('toolPages.embedBuilderSubtitle')}</p>
      </header>
      <EmbedBuilderDemo />
    </div>
  );
}
