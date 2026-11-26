'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  DEFAULT_LANGUAGE,
  getLanguageDirection,
  parseAppLanguage,
  type AppLanguage,
} from '@discord-utils/shared';
import { LANGUAGE_STORAGE_KEY } from '@/i18n/constants';
import {
  readCookieLanguage,
  readStoredLanguage,
  writeCookieLanguage,
  writeStoredLanguage,
} from '@/i18n/language-storage';
import { extractLocaleFromPath, localizePath } from '@/i18n/paths';

interface LanguageSyncProps {
  currentLanguage: AppLanguage;
}

export function LanguageSync({ currentLanguage }: LanguageSyncProps) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const dir = getLanguageDirection(currentLanguage);
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = dir;
  }, [currentLanguage]);

  useEffect(() => {
    const localeInPath = extractLocaleFromPath(pathname || '/');
    const cookieLang = readCookieLanguage();
    const storedLang = readStoredLanguage();

    if (localeInPath && localeInPath !== DEFAULT_LANGUAGE) {
      if (cookieLang !== localeInPath || storedLang !== localeInPath) {
        writeStoredLanguage(localeInPath);
      }
      return;
    }

    // Unprefixed English route: if cookies were cleared but localStorage remembers Arabic,
    // restore the cookie and navigate to the saved language.
    if (!cookieLang && storedLang && storedLang !== currentLanguage) {
      writeCookieLanguage(storedLang);
      const search = window.location.search;
      const hash = window.location.hash;
      router.replace(localizePath(`${pathname || '/'}${search}${hash}`, storedLang));
    }
  }, [currentLanguage, pathname, router]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LANGUAGE_STORAGE_KEY) {
        return;
      }
      const nextLang = parseAppLanguage(event.newValue);
      if (!nextLang || nextLang === currentLanguage) {
        return;
      }
      writeCookieLanguage(nextLang);
      const search = window.location.search;
      const hash = window.location.hash;
      router.replace(localizePath(`${pathname || '/'}${search}${hash}`, nextLang));
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [currentLanguage, pathname, router]);

  return null;
}
