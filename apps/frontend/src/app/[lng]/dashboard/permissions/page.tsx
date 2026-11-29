import type { Metadata } from 'next';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '@discord-utils/shared';
import { PermissionsWorkspace } from '@/components/dashboard/permissions/permissions-workspace';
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
    title: t('meta.permissionsTitle'),
    description: t('meta.permissionsDescription'),
    alternates: {
      languages: buildLanguageAlternates('/dashboard/permissions'),
    },
  };
}

export default async function PermissionsPage({ params }: { params: Promise<{ lng: string }> }) {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getT('dashboard', { lng: language }),
    getT('common', { lng: language }),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            {t('toolPages.permissionsHeading')}
          </h1>
          <span className="rounded-full bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
            {tCommon('actions.new')}
          </span>
        </div>
        <p className="text-sm text-[#867e8e]">{t('toolPages.permissionsSubtitle')}</p>
      </header>
      <PermissionsWorkspace />
    </div>
  );
}
