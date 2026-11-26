import type { AppLanguage, NormalizedQuest } from '@discord-utils/shared';

export type QuestTranslateFn = (key: string, options: Record<string, unknown>) => string;

const SECONDARY_CTA_KEY_MAP: Readonly<Record<string, string>> = {
  'learn more': 'learnMore',
  'read more': 'readMore',
  'see more': 'viewMore',
  'view more': 'viewMore',
  'play now': 'playNow',
  'play free': 'playFree',
  'play for free': 'playFree',
  'play demo': 'playDemo',
  'try demo': 'playDemo',
  download: 'download',
  'download now': 'download',
  'download free': 'download',
  'watch more': 'watchMore',
  'watch now': 'watchNow',
  'watch trailer': 'watchTrailer',
  'stream now': 'streamNow',
  'visit site': 'visitSite',
  'visit website': 'visitSite',
  'visit store': 'shopNow',
  'get started': 'getStarted',
  'start now': 'getStarted',
  'get tickets': 'getTickets',
  'buy tickets': 'getTickets',
  'get offer': 'getOffer',
  'get the offer': 'getOffer',
  'get the app': 'getApp',
  'get app': 'getApp',
  'get game': 'getNow',
  'get the game': 'getNow',
  'get now': 'getNow',
  'shop now': 'shopNow',
  'sign up': 'signUp',
  'pre-order': 'preOrder',
  'pre-order now': 'preOrder',
  preorder: 'preOrder',
  'preorder now': 'preOrder',
  'pre-register': 'preRegister',
  'pre-register now': 'preRegister',
  preregister: 'preRegister',
  'buy now': 'buyNow',
  'purchase now': 'purchaseNow',
  purchase: 'purchaseNow',
  wishlist: 'wishlistNow',
  'wishlist now': 'wishlistNow',
  'add to wishlist': 'wishlistNow',
  'join server': 'joinServer',
  'join the server': 'joinServer',
  'join discord': 'joinServer',
  'join now': 'joinNow',
  join: 'joinNow',
  explore: 'explore',
  'explore now': 'explore',
  'check it out': 'checkItOut',
  'check out': 'checkItOut',
  'try now': 'tryNow',
  'try free': 'tryNow',
  subscribe: 'subscribeNow',
  'subscribe now': 'subscribeNow',
  follow: 'followNow',
  'follow now': 'followNow',
  redeem: 'redeemNow',
  'redeem now': 'redeemNow',
  install: 'install',
  open: 'open',
  claim: 'claim',
  details: 'details',
  'quest details': 'details',
};

const DURATION_PATTERN = /^(\d+)\s+(day|days|week|weeks|month|months|year|years)$/i;

export interface LocalizedQuestDescription {
  before: string;
  highlight: string | null;
  after: string;
}

export function getLocalizedQuestPrimaryCta(quest: NormalizedQuest, t: QuestTranslateFn): string {
  if (quest.taskCategory === 'launch_activity') {
    return t('card.primaryCta.launchActivity', {});
  }
  if (quest.taskCategory === 'watch_video') {
    if (quest.taskTargetSeconds >= 30) {
      return t('card.primaryCta.watchVideo30Plus', {});
    }
    return t('card.primaryCta.watchVideoShort', { seconds: quest.taskTargetSeconds });
  }
  return t('card.primaryCta.completeQuest', {});
}

export function getLocalizedQuestSecondaryCta(quest: NormalizedQuest, t: QuestTranslateFn): string {
  const normalized = quest.secondaryCtaLabel.trim().toLowerCase();
  const mappedKey = SECONDARY_CTA_KEY_MAP[normalized];
  if (!mappedKey) {
    return quest.secondaryCtaLabel;
  }
  return t(`card.secondaryCta.${mappedKey}`, { defaultValue: quest.secondaryCtaLabel });
}

export function getLocalizedQuestEyebrow(quest: NormalizedQuest, t: QuestTranslateFn): string {
  const baseName = quest.questName.replace(/\s+quest$/i, '').trim() || quest.questName;
  return t('card.eyebrow', { name: baseName });
}

export function getLocalizedQuestRewardHeading(
  quest: NormalizedQuest,
  language: AppLanguage,
  t: QuestTranslateFn,
): string {
  const reward = language === 'ar' ? quest.rewardName : quest.rewardNameWithArticle;
  return t('card.claimReward', { reward });
}

export function getLocalizedRewardDuration(
  rawDuration: string | null | undefined,
  t: QuestTranslateFn,
): string {
  const trimmed = rawDuration?.trim() || '2 months';
  const match = DURATION_PATTERN.exec(trimmed);
  if (!match) {
    return trimmed;
  }

  const count = Number.parseInt(match[1] ?? '', 10);
  const rawUnit = (match[2] ?? '').toLowerCase();
  if (!Number.isFinite(count) || count <= 0) {
    return trimmed;
  }

  if (rawUnit.startsWith('day')) {
    return t('card.rewardDurations.days', { count, defaultValue: trimmed });
  }
  if (rawUnit.startsWith('week')) {
    return t('card.rewardDurations.weeks', { count, defaultValue: trimmed });
  }
  if (rawUnit.startsWith('month')) {
    return t('card.rewardDurations.months', { count, defaultValue: trimmed });
  }
  if (rawUnit.startsWith('year')) {
    return t('card.rewardDurations.years', { count, defaultValue: trimmed });
  }

  return trimmed;
}

export function getLocalizedQuestDescription(
  quest: NormalizedQuest,
  language: AppLanguage,
  t: QuestTranslateFn,
): LocalizedQuestDescription {
  if (quest.taskCategory === 'watch_video') {
    if (quest.rewardCategory === 'decoration') {
      const duration = getLocalizedRewardDuration(quest.rewardDurationLabel, t);
      const reward = language === 'ar' ? quest.rewardName : quest.rewardNameWithArticle;
      return {
        before: t('card.descriptions.watchVideoDecoration', { reward, duration }),
        highlight: null,
        after: '',
      };
    }

    return {
      before: quest.mobileOnlyVideo
        ? t('card.descriptions.watchVideoMobile', { reward: quest.rewardName })
        : t('card.descriptions.watchVideo', { reward: quest.rewardName }),
      highlight: null,
      after: '',
    };
  }

  if (quest.taskCategory === 'launch_activity') {
    return {
      before: t('card.descriptions.launchActivity', {
        game: quest.gameTitle,
        reward: quest.rewardName,
      }),
      highlight: null,
      after: '',
    };
  }

  const minutes = Math.max(1, Math.round(quest.taskTargetSeconds / 60));
  return {
    before: t('card.descriptions.playBefore', {}),
    highlight: quest.gameTitle,
    after: t('card.descriptions.playAfter', {
      count: minutes,
      reward: quest.rewardName,
    }),
  };
}

export function formatLocalizedQuestDuration(seconds: number, t: QuestTranslateFn): string {
  const whole = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (whole < 60) {
    return t('card.durationCompact.seconds', { seconds: whole });
  }

  const minutes = Math.floor(whole / 60);
  const remainder = whole % 60;
  if (remainder === 0) {
    return t('card.durationCompact.minutes', { minutes });
  }
  return t('card.durationCompact.minutesSeconds', { minutes, seconds: remainder });
}
