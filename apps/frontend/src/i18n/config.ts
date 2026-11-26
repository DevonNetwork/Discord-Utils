import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@discord-utils/shared';
import { defineConfig } from 'next-i18next/proxy';
import { I18N_NAMESPACES, LANGUAGE_COOKIE_NAME } from './constants';

export { I18N_NAMESPACES, LANGUAGE_COOKIE_NAME, LANGUAGE_STORAGE_KEY } from './constants';
export type { I18nNamespace } from './constants';

export const i18nConfig = defineConfig({
  supportedLngs: [...SUPPORTED_LANGUAGES],
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  ns: [...I18N_NAMESPACES],
  localeInPath: true,
  hideDefaultLocale: true,
  cookieName: LANGUAGE_COOKIE_NAME,
  persistCookie: false,
  ignoredPaths: ['/api', '/_next', '/static', '/avatars', '/badges', '/fonts'],
});
