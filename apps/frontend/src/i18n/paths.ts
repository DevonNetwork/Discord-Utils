import {
  DEFAULT_LANGUAGE,
  parseAppLanguage,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
} from '@discord-utils/shared';

const EXTERNAL_PROTOCOL_RE = /^(?:[a-z][a-z\d+\-.]*:|\/\/)/i;

/**
 * Extracts a supported locale prefix from a URL pathname if present.
 */
export function extractLocaleFromPath(pathname: string): AppLanguage | null {
  const match = pathname.match(/^\/([^/?#]+)(?:\/|$|\?|#)/);
  if (!match?.[1]) {
    return null;
  }
  const candidate = match[1].toLowerCase();
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(candidate)
    ? parseAppLanguage(candidate)
    : null;
}

/**
 * Strips any leading supported locale prefix (`/en` or `/ar`) from a pathname,
 * returning an internal clean route starting with `/`.
 */
export function stripLocaleFromPath(pathname: string): string {
  if (!pathname) {
    return '/';
  }

  const locale = extractLocaleFromPath(pathname);
  if (!locale) {
    return pathname.startsWith('/') ? pathname : `/${pathname}`;
  }

  const withoutPrefix = pathname.slice(locale.length + 1);
  if (!withoutPrefix || withoutPrefix.startsWith('?') || withoutPrefix.startsWith('#')) {
    return `/${withoutPrefix}`;
  }

  return withoutPrefix.startsWith('/') ? withoutPrefix : `/${withoutPrefix}`;
}

/**
 * Builds the public URL for an internal route in the requested language.
 * English stays clean without a prefix (`/dashboard`), while additional languages
 * get an indexable prefix (`/ar/dashboard`).
 */
export function localizePath(href: string, language: AppLanguage): string {
  if (!href || href.startsWith('#') || EXTERNAL_PROTOCOL_RE.test(href)) {
    return href;
  }

  const hashIndex = href.indexOf('#');
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;

  const queryIndex = withoutHash.indexOf('?');
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : '';
  const rawPathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;

  const internalPathname = stripLocaleFromPath(rawPathname || '/');

  if (language === DEFAULT_LANGUAGE) {
    return `${internalPathname}${query}${hash}`;
  }

  const prefixed = internalPathname === '/' ? `/${language}` : `/${language}${internalPathname}`;
  return `${prefixed}${query}${hash}`;
}

/**
 * Builds hreflang alternate paths for Next.js Metadata API.
 */
export function buildLanguageAlternates(internalPath: string): Record<string, string> {
  const cleanPath = stripLocaleFromPath(internalPath);
  return {
    en: localizePath(cleanPath, 'en'),
    ar: localizePath(cleanPath, 'ar'),
    'x-default': localizePath(cleanPath, DEFAULT_LANGUAGE),
  };
}
