import { describe, expect, it } from 'vitest';
import {
  buildLanguageAlternates,
  extractLocaleFromPath,
  localizePath,
  stripLocaleFromPath,
} from '@/i18n/paths';

describe('i18n path helpers', () => {
  it('extracts supported locales from URL paths', () => {
    expect(extractLocaleFromPath('/')).toBeNull();
    expect(extractLocaleFromPath('/dashboard')).toBeNull();
    expect(extractLocaleFromPath('/ar')).toBe('ar');
    expect(extractLocaleFromPath('/ar/dashboard/settings')).toBe('ar');
    expect(extractLocaleFromPath('/en/login')).toBe('en');
    expect(extractLocaleFromPath('/arcade')).toBeNull();
  });

  it('strips locale prefixes back to clean internal routes', () => {
    expect(stripLocaleFromPath('/')).toBe('/');
    expect(stripLocaleFromPath('/ar')).toBe('/');
    expect(stripLocaleFromPath('/ar/dashboard')).toBe('/dashboard');
    expect(stripLocaleFromPath('/en/dashboard/quests')).toBe('/dashboard/quests');
    expect(stripLocaleFromPath('/dashboard/settings')).toBe('/dashboard/settings');
  });

  it('keeps English URLs clean and prefixes Arabic URLs', () => {
    expect(localizePath('/', 'en')).toBe('/');
    expect(localizePath('/dashboard/settings', 'en')).toBe('/dashboard/settings');
    expect(localizePath('/ar/dashboard/settings?tab=1#top', 'en')).toBe(
      '/dashboard/settings?tab=1#top',
    );
    expect(localizePath('/', 'ar')).toBe('/ar');
    expect(localizePath('/dashboard/settings', 'ar')).toBe('/ar/dashboard/settings');
    expect(localizePath('/dashboard/settings?tab=1#top', 'ar')).toBe(
      '/ar/dashboard/settings?tab=1#top',
    );
    expect(localizePath('#quests', 'ar')).toBe('#quests');
    expect(localizePath('https://discord.gg/devon', 'ar')).toBe('https://discord.gg/devon');
  });

  it('builds hreflang alternates for English, Arabic, and x-default', () => {
    expect(buildLanguageAlternates('/')).toEqual({
      en: '/',
      ar: '/ar',
      'x-default': '/',
    });
    expect(buildLanguageAlternates('/dashboard/quests')).toEqual({
      en: '/dashboard/quests',
      ar: '/ar/dashboard/quests',
      'x-default': '/dashboard/quests',
    });
  });
});
