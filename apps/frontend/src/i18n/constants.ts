export const LANGUAGE_COOKIE_NAME = 'du_lang';
export const LANGUAGE_STORAGE_KEY = 'discord-utils.language.v1';

export const I18N_NAMESPACES = [
  'common',
  'landing',
  'login',
  'dashboard',
  'quests',
  'builders',
  'commands',
  'lookup',
  'rpc',
] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];
