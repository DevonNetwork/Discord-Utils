import { z } from 'zod';

export const SUPPORTED_LANGUAGES = ['en', 'ar'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = 'en';

export const AppLanguageSchema = z.enum(SUPPORTED_LANGUAGES);

export type LanguageDirection = 'ltr' | 'rtl';

export const LANGUAGE_DIRECTIONS: Readonly<Record<AppLanguage, LanguageDirection>> = {
  en: 'ltr',
  ar: 'rtl',
};

export interface LanguageMetadata {
  code: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortLabel: string;
  dir: LanguageDirection;
  intlLocale: string;
}

export const LANGUAGE_METADATA: Readonly<Record<AppLanguage, LanguageMetadata>> = {
  en: {
    code: 'en',
    nativeLabel: 'English',
    englishLabel: 'English',
    shortLabel: 'EN',
    dir: 'ltr',
    intlLocale: 'en-US',
  },
  ar: {
    code: 'ar',
    nativeLabel: 'العربية',
    englishLabel: 'Arabic',
    shortLabel: 'AR',
    dir: 'rtl',
    intlLocale: 'ar-EG',
  },
};

export function isSupportedLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && AppLanguageSchema.safeParse(value).success;
}

export function parseAppLanguage(value: string | null | undefined): AppLanguage | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const exact = AppLanguageSchema.safeParse(normalized);
  if (exact.success) {
    return exact.data;
  }

  const base = normalized.split('-')[0];
  const baseMatch = AppLanguageSchema.safeParse(base);
  return baseMatch.success ? baseMatch.data : null;
}

export function getLanguageDirection(language: AppLanguage): LanguageDirection {
  return LANGUAGE_DIRECTIONS[language];
}

export const UpdateLanguagePreferenceRequestSchema = z.object({
  language: AppLanguageSchema,
});
export type UpdateLanguagePreferenceRequest = z.infer<typeof UpdateLanguagePreferenceRequestSchema>;

export const UpdateLanguagePreferenceResponseSchema = z.object({
  preferredLanguage: AppLanguageSchema,
});
export type UpdateLanguagePreferenceResponse = z.infer<
  typeof UpdateLanguagePreferenceResponseSchema
>;
