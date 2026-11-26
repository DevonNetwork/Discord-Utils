'use client';

import { useT } from 'next-i18next/client';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorPageProps) {
  const { t } = useT('common');

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-rose-400">
        {t('states.runtimeError')}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-white">
        {t('states.somethingWentWrong')}
      </h1>
      <p className="text-sm text-[#98a2b3]">{error.message || t('states.unexpectedError')}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-2 rounded-lg bg-[#5865f2] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4752c4]"
      >
        {t('actions.tryAgain')}
      </button>
    </main>
  );
}
