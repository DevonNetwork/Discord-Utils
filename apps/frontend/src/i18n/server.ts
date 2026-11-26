import { createServerI18next } from 'next-i18next/server';
import { i18nConfig } from './config';

const serverI18nConfig = {
  ...i18nConfig,
  resourceLoader: (language: string, namespace: string) =>
    import(`./locales/${language}/${namespace}.json`),
};

export const { getT, getResources, generateI18nStaticParams } =
  createServerI18next(serverI18nConfig);
