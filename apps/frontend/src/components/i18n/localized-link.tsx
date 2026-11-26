'use client';

import { useCallback, useState, type ComponentProps } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { DEFAULT_LANGUAGE, parseAppLanguage, type AppLanguage } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { writeStoredLanguage } from '@/i18n/language-storage';
import { localizePath } from '@/i18n/paths';
import { updateUserLanguagePreference } from '@/lib/api-client';

export function useAppLanguage(): AppLanguage {
  const { i18n } = useT('common');
  return parseAppLanguage(i18n.resolvedLanguage ?? i18n.language) ?? DEFAULT_LANGUAGE;
}

export function useSwitchLanguage() {
  const router = useRouter();
  const pathname = usePathname();
  const currentLanguage = useAppLanguage();
  const [isSwitching, setIsSwitching] = useState(false);

  const switchLanguage = useCallback(
    async (
      nextLanguage: AppLanguage,
      options?: { syncDatabase?: boolean; onDatabaseSynced?: (language: AppLanguage) => void },
    ): Promise<void> => {
      writeStoredLanguage(nextLanguage);

      if (options?.syncDatabase !== false) {
        try {
          const updated = await updateUserLanguagePreference(nextLanguage);
          if (updated) {
            options?.onDatabaseSynced?.(updated.preferredLanguage);
          }
        } catch {
          // Local storage and cookie still preserve the selected language if backend is offline.
        }
      }

      if (nextLanguage === currentLanguage) {
        return;
      }

      setIsSwitching(true);
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const hash = typeof window !== 'undefined' ? window.location.hash : '';
      const targetUrl = localizePath(`${pathname || '/'}${search}${hash}`, nextLanguage);
      router.push(targetUrl);
    },
    [currentLanguage, pathname, router],
  );

  return { currentLanguage, isSwitching, switchLanguage };
}

type LocalizedLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: string;
};

export function LocalizedLink({ href, ...props }: LocalizedLinkProps) {
  const language = useAppLanguage();
  return <Link href={localizePath(href, language)} {...props} />;
}
