import { parseAppLanguage, type AppLanguage } from '@discord-utils/shared';
import { LANGUAGE_COOKIE_NAME, LANGUAGE_STORAGE_KEY } from './constants';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export function readStoredLanguage(): AppLanguage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return parseAppLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function readCookieLanguage(): AppLanguage | null {
  if (typeof document === 'undefined') {
    return null;
  }

  try {
    const cookies = document.cookie.split(';');
    for (const part of cookies) {
      const [rawName, ...rest] = part.split('=');
      if (rawName?.trim() === LANGUAGE_COOKIE_NAME) {
        return parseAppLanguage(decodeURIComponent(rest.join('=').trim()));
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCookieLanguage(language: AppLanguage): void {
  if (typeof document === 'undefined') {
    return;
  }

  try {
    const secureFlag =
      typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${encodeURIComponent(language)}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secureFlag}`;
  } catch {
    // Cookie writes may fail in restricted browser contexts.
  }
}

export function writeStoredLanguage(language: AppLanguage): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
  }

  writeCookieLanguage(language);
}

export function getSavedBrowserLanguage(): AppLanguage | null {
  return readCookieLanguage() ?? readStoredLanguage();
}
