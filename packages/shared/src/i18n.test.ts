import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  getLanguageDirection,
  isSupportedLanguage,
  parseAppLanguage,
  SUPPORTED_LANGUAGES,
  UpdateLanguagePreferenceRequestSchema,
  UpdateLanguagePreferenceResponseSchema,
} from './i18n';

describe('shared i18n helpers', () => {
  it('defaults to English and exposes supported languages', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(SUPPORTED_LANGUAGES).toEqual(['en', 'ar']);
  });

  it('maps English to LTR and Arabic to RTL', () => {
    expect(getLanguageDirection('en')).toBe('ltr');
    expect(getLanguageDirection('ar')).toBe('rtl');
  });

  it('parses exact and regional language codes safely', () => {
    expect(parseAppLanguage('en')).toBe('en');
    expect(parseAppLanguage('ar')).toBe('ar');
    expect(parseAppLanguage('AR-SA')).toBe('ar');
    expect(parseAppLanguage('en-US')).toBe('en');
    expect(parseAppLanguage('fr')).toBeNull();
    expect(parseAppLanguage('')).toBeNull();
    expect(parseAppLanguage(null)).toBeNull();
    expect(parseAppLanguage(undefined)).toBeNull();
  });

  it('guards supported languages and validates preference schemas', () => {
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('ar')).toBe(true);
    expect(isSupportedLanguage('de')).toBe(false);
    expect(isSupportedLanguage(42)).toBe(false);

    expect(UpdateLanguagePreferenceRequestSchema.parse({ language: 'ar' })).toEqual({
      language: 'ar',
    });
    expect(UpdateLanguagePreferenceResponseSchema.parse({ preferredLanguage: 'en' })).toEqual({
      preferredLanguage: 'en',
    });
    expect(UpdateLanguagePreferenceRequestSchema.safeParse({ language: 'es' }).success).toBe(false);
  });
});
