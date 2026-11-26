'use client';

import { useT } from 'next-i18next/client';

export default function Loading() {
  const { t } = useT('common');

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl items-center justify-center px-6">
      <div className="flex items-center gap-3 text-sm text-[#98a2b3]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#5865f2]" />
        <span>{t('states.loadingApp')}</span>
      </div>
    </main>
  );
}
