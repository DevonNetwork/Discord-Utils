import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY } from '@/i18n/constants';
import { readStoredLanguage, writeStoredLanguage } from '@/i18n/language-storage';

describe('language-storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null when window is unavailable', () => {
    expect(readStoredLanguage()).toBeNull();
  });

  it('reads and writes valid languages to localStorage and cookies', () => {
    const store = new Map<string, string>();
    const doc = { cookie: '' };

    vi.stubGlobal('window', {
      location: { protocol: 'http:' },
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    });
    vi.stubGlobal('document', doc);

    writeStoredLanguage('ar');
    expect(store.get(LANGUAGE_STORAGE_KEY)).toBe('ar');
    expect(readStoredLanguage()).toBe('ar');
    expect(doc.cookie).toContain('du_lang=ar');

    store.set(LANGUAGE_STORAGE_KEY, 'unsupported');
    expect(readStoredLanguage()).toBeNull();
  });
});
