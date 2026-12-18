import { describe, expect, it } from 'vitest';
import enCommon from '@/i18n/locales/en/common.json';
import arCommon from '@/i18n/locales/ar/common.json';
import enLanding from '@/i18n/locales/en/landing.json';
import arLanding from '@/i18n/locales/ar/landing.json';
import enLogin from '@/i18n/locales/en/login.json';
import arLogin from '@/i18n/locales/ar/login.json';
import enDashboard from '@/i18n/locales/en/dashboard.json';
import arDashboard from '@/i18n/locales/ar/dashboard.json';
import enQuests from '@/i18n/locales/en/quests.json';
import arQuests from '@/i18n/locales/ar/quests.json';
import enBuilders from '@/i18n/locales/en/builders.json';
import arBuilders from '@/i18n/locales/ar/builders.json';
import enCommands from '@/i18n/locales/en/commands.json';
import arCommands from '@/i18n/locales/ar/commands.json';
import enLookup from '@/i18n/locales/en/lookup.json';
import arLookup from '@/i18n/locales/ar/lookup.json';
import enRpc from '@/i18n/locales/en/rpc.json';
import arRpc from '@/i18n/locales/ar/rpc.json';

function collectLeafKeys(obj: unknown, prefix = ''): string[] {
  if (Array.isArray(obj)) {
    return obj.flatMap((item, index) => collectLeafKeys(item, `${prefix}[${index}]`));
  }
  if (obj !== null && typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>).flatMap(([key, value]) => {
      const next = prefix ? `${prefix}.${key}` : key;
      return collectLeafKeys(value, next);
    });
  }
  return [prefix];
}

function normalizePluralBase(key: string): string {
  return key.replace(/_(zero|one|two|few|many|other)$/, '');
}

const NAMESPACE_PAIRS = [
  ['common', enCommon, arCommon],
  ['landing', enLanding, arLanding],
  ['login', enLogin, arLogin],
  ['dashboard', enDashboard, arDashboard],
  ['quests', enQuests, arQuests],
  ['builders', enBuilders, arBuilders],
  ['commands', enCommands, arCommands],
  ['lookup', enLookup, arLookup],
  ['rpc', enRpc, arRpc],
] as const;

describe('i18n translation bundles', () => {
  for (const [namespace, enBundle, arBundle] of NAMESPACE_PAIRS) {
    it(`has matching key coverage between English and Arabic for ${namespace}`, () => {
      const enKeys = new Set(collectLeafKeys(enBundle).map(normalizePluralBase));
      const arKeys = new Set(collectLeafKeys(arBundle).map(normalizePluralBase));

      const missingInArabic = [...enKeys].filter((key) => !arKeys.has(key));
      const extraInArabic = [...arKeys].filter((key) => !enKeys.has(key));

      expect(missingInArabic).toEqual([]);
      expect(extraInArabic).toEqual([]);
    });
  }
});
