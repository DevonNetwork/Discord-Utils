import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import {
  QUEST_REWARD_FILTER_OPTIONS,
  QUEST_SORT_OPTIONS,
  QUEST_TASK_FILTER_OPTIONS,
  STATIC_NORMALIZED_QUESTS,
} from '@/components/dashboard/quests/static-quests';
import arQuests from '@/i18n/locales/ar/quests.json';
import enQuests from '@/i18n/locales/en/quests.json';
import {
  formatLocalizedQuestDuration,
  getLocalizedQuestDescription,
  getLocalizedQuestEyebrow,
  getLocalizedQuestPrimaryCta,
  getLocalizedQuestRewardHeading,
  getLocalizedQuestSecondaryCta,
  type QuestTranslateFn,
} from '@/lib/quest-i18n';

async function createTranslator(language: 'en' | 'ar'): Promise<QuestTranslateFn> {
  const instance = i18next.createInstance();
  await instance.init({
    lng: language,
    fallbackLng: 'en',
    ns: ['quests'],
    defaultNS: 'quests',
    resources: {
      en: { quests: enQuests },
      ar: { quests: arQuests },
    },
    interpolation: { escapeValue: false },
  });
  return (key, options) => instance.t(key, options);
}

describe('quest-i18n', () => {
  it('localizes primary CTAs for video, play, and activity quests in Arabic and English', async () => {
    const tEn = await createTranslator('en');
    const tAr = await createTranslator('ar');

    const playQuest = STATIC_NORMALIZED_QUESTS[0]!;
    const video30Quest = STATIC_NORMALIZED_QUESTS[2]!;
    const videoLongQuest = STATIC_NORMALIZED_QUESTS[3]!;
    const activityQuest = STATIC_NORMALIZED_QUESTS[4]!;
    const shortVideoQuest = { ...video30Quest, taskTargetSeconds: 15 };

    expect(getLocalizedQuestPrimaryCta(playQuest, tEn)).toBe('Complete Quest');
    expect(getLocalizedQuestPrimaryCta(playQuest, tAr)).toBe('إكمال المهمة');

    expect(getLocalizedQuestPrimaryCta(video30Quest, tEn)).toBe('Watch 30s+');
    expect(getLocalizedQuestPrimaryCta(video30Quest, tAr)).toBe('مشاهدة 30 ثانية');
    expect(getLocalizedQuestPrimaryCta(videoLongQuest, tAr)).toBe('مشاهدة 30 ثانية');

    expect(getLocalizedQuestPrimaryCta(shortVideoQuest, tEn)).toBe('Watch 15s');
    expect(getLocalizedQuestPrimaryCta(shortVideoQuest, tAr)).toBe('مشاهدة 15 ثانية');

    expect(getLocalizedQuestPrimaryCta(activityQuest, tEn)).toBe('Launch Quest');
    expect(getLocalizedQuestPrimaryCta(activityQuest, tAr)).toBe('تشغيل المهمة');
  });

  it('localizes secondary CTA labels and preserves unknown custom labels', async () => {
    const tAr = await createTranslator('ar');

    const playNowQuest = STATIC_NORMALIZED_QUESTS[0]!;
    const learnMoreQuest = STATIC_NORMALIZED_QUESTS[2]!;
    const downloadQuest = STATIC_NORMALIZED_QUESTS[3]!;
    const watchMoreQuest = STATIC_NORMALIZED_QUESTS[4]!;
    const customQuest = { ...playNowQuest, secondaryCtaLabel: 'Join Event' };

    expect(getLocalizedQuestSecondaryCta(playNowQuest, tAr)).toBe('العب الآن');
    expect(getLocalizedQuestSecondaryCta(learnMoreQuest, tAr)).toBe('معرفة المزيد');
    expect(getLocalizedQuestSecondaryCta(downloadQuest, tAr)).toBe('تنزيل');
    expect(getLocalizedQuestSecondaryCta(watchMoreQuest, tAr)).toBe('شاهد المزيد');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'Get Tickets' }, tAr),
    ).toBe('احجز التذاكر');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'Get Offer' }, tAr),
    ).toBe('احصل على العرض');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'get the offer' }, tAr),
    ).toBe('احصل على العرض');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'Wishlist Now' }, tAr),
    ).toBe('أضف لقائمة الأمنيات');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'Join Server' }, tAr),
    ).toBe('انضم إلى السيرفر');
    expect(
      getLocalizedQuestSecondaryCta({ ...playNowQuest, secondaryCtaLabel: 'Purchase Now' }, tAr),
    ).toBe('اشترِ الآن');
    expect(getLocalizedQuestSecondaryCta(customQuest, tAr)).toBe('Join Event');
  });

  it('localizes quest descriptions, eyebrows, reward headings, and compact durations', async () => {
    const tEn = await createTranslator('en');
    const tAr = await createTranslator('ar');

    const playQuest = STATIC_NORMALIZED_QUESTS[0]!;
    const decorationVideoQuest = STATIC_NORMALIZED_QUESTS[2]!;
    const mobileVideoQuest = STATIC_NORMALIZED_QUESTS[5]!;
    const activityQuest = STATIC_NORMALIZED_QUESTS[4]!;

    expect(getLocalizedQuestEyebrow(playQuest, tEn)).toBe('New Operator: Argent Flow QUEST');
    expect(getLocalizedQuestEyebrow(playQuest, tAr)).toBe('مهمة New Operator: Argent Flow');

    expect(getLocalizedQuestDescription(playQuest, 'en', tEn)).toEqual({
      before: 'Play ',
      highlight: 'Arknights: Endfield',
      after: ' for 15 minutes and win 700 Orbs.',
    });
    expect(getLocalizedQuestDescription(playQuest, 'ar', tAr)).toEqual({
      before: 'العب ',
      highlight: 'Arknights: Endfield',
      after: ' لمدة 15 دقيقة واربح 700 Orbs.',
    });

    expect(getLocalizedQuestRewardHeading(decorationVideoQuest, 'en', tEn)).toBe(
      'Claim a NBA 2K27 Expert Player Medal',
    );
    expect(getLocalizedQuestRewardHeading(decorationVideoQuest, 'ar', tAr)).toBe(
      'احصل على NBA 2K27 Expert Player Medal',
    );
    expect(getLocalizedQuestDescription(decorationVideoQuest, 'ar', tAr).before).toBe(
      'شاهد الفيديو لفتح NBA 2K27 Expert Player Medal لمدة شهرين. احتفظ بها مع Nitro!',
    );

    expect(getLocalizedQuestDescription(mobileVideoQuest, 'ar', tAr).before).toBe(
      'شاهد الفيديو على الهاتف للفوز بـ 200 Orbs!',
    );
    expect(getLocalizedQuestDescription(activityQuest, 'ar', tAr).before).toBe(
      'أكمل نشاط index test واربح 700 Orbs!',
    );

    expect(formatLocalizedQuestDuration(45, tEn)).toBe('45s');
    expect(formatLocalizedQuestDuration(45, tAr)).toBe('45 ث');
    expect(formatLocalizedQuestDuration(900, tEn)).toBe('15m');
    expect(formatLocalizedQuestDuration(900, tAr)).toBe('15 د');
    expect(formatLocalizedQuestDuration(142, tAr)).toBe('2 د 22 ث');
  });

  it('has Arabic translations for every quest toolbar sort, reward, and task filter option', async () => {
    const tAr = await createTranslator('ar');

    for (const option of QUEST_SORT_OPTIONS) {
      const translated = tAr(`toolbar.sortOptions.${option.value}`, {});
      expect(translated).not.toBe(`toolbar.sortOptions.${option.value}`);
      expect(translated).not.toBe(option.label);
    }

    for (const option of QUEST_REWARD_FILTER_OPTIONS) {
      const translated = tAr(`toolbar.rewardOptions.${option.value}`, {});
      expect(translated).not.toBe(`toolbar.rewardOptions.${option.value}`);
    }

    for (const option of QUEST_TASK_FILTER_OPTIONS) {
      const translated = tAr(`toolbar.taskOptions.${option.value}`, {});
      expect(translated).not.toBe(`toolbar.taskOptions.${option.value}`);
      expect(translated).not.toBe(option.label);
    }
  });
});
