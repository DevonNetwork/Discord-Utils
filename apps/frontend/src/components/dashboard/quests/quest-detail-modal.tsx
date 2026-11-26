'use client';

import { useEffect, useState } from 'react';
import type { NormalizedQuest, QuestExecutionMode } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { CheckGlyph, CloseCrossGlyph, CopyGlyph } from '@/components/icons/nav-icons';
import {
  formatLocalizedQuestDuration,
  getLocalizedQuestDescription,
  getLocalizedQuestEyebrow,
  getLocalizedQuestPrimaryCta,
  getLocalizedQuestRewardHeading,
  getLocalizedQuestSecondaryCta,
} from '@/lib/quest-i18n';
import type { SimulatedQuestProgressEntry } from '@/lib/quest-simulated-progress';
import { QuestBannerMedia, QuestLogotype, QuestRewardArtwork } from './quest-artwork';
import type { QuestProgressState } from './quest-card';
import {
  DiscordOrbInlineGlyph,
  GamepadLaunchGlyph,
  PlayTriangleGlyph,
  VerifiedPartnerBadge,
} from './quest-glyphs';

interface QuestDetailModalProps {
  quest: NormalizedQuest | null;
  progressState: QuestProgressState;
  isCompleting?: boolean;
  simulatedProgress?: SimulatedQuestProgressEntry | null;
  queuePosition?: number | null;
  isBatchActive?: boolean;
  liveAccountUsername: string | null;
  executionMode: QuestExecutionMode;
  onClose: () => void;
  onCompleteQuest: (quest: NormalizedQuest) => void;
  onConnectAccount: () => void;
  onCopyQuestId: (quest: NormalizedQuest) => void;
}

export function QuestDetailModal({ quest, ...rest }: QuestDetailModalProps) {
  if (!quest) {
    return null;
  }

  return <QuestDetailModalDialog key={quest.id} quest={quest} {...rest} />;
}

interface QuestDetailModalDialogProps extends Omit<QuestDetailModalProps, 'quest'> {
  quest: NormalizedQuest;
}

function QuestDetailModalDialog({
  quest,
  progressState,
  isCompleting = false,
  simulatedProgress = null,
  queuePosition = null,
  isBatchActive = false,
  liveAccountUsername,
  executionMode,
  onClose,
  onCompleteQuest,
  onConnectAccount,
  onCopyQuestId,
}: QuestDetailModalDialogProps) {
  const { t } = useT(['quests', 'common']);
  const language = useAppLanguage();
  const translateQuest = (key: string, options: Record<string, unknown>) => t(key, options);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const isClaimed = progressState === 'claimed';
  const isCompleted = progressState === 'completed';
  const isDone = isClaimed || isCompleted;
  const isInProgress = progressState === 'in_progress';
  const isQueued = queuePosition !== null && queuePosition !== undefined;
  const isActionDisabled = isCompleting || isQueued || isBatchActive;
  const hasSimulatedProgress = !isDone && isCompleting && simulatedProgress !== null;
  const displayedPercent = isDone
    ? 100
    : hasSimulatedProgress
      ? simulatedProgress.displayedPercent
      : quest.progressPercent;
  const displayedProgressSeconds = isDone
    ? quest.taskTargetSeconds
    : hasSimulatedProgress
      ? simulatedProgress.displayedSeconds
      : quest.progressSeconds;
  const displayedProgressRatio = isDone
    ? 1
    : quest.taskTargetSeconds > 0
      ? Math.min(
          displayedPercent >= 100 ? 1 : 0.99,
          Math.max(0, displayedProgressSeconds / quest.taskTargetSeconds),
        )
      : displayedPercent / 100;

  const progressHeading = isClaimed
    ? t('card.rewardClaimed')
    : isCompleted
      ? t('modal.questCompleted')
      : isCompleting
        ? t('modal.completingQuest')
        : isQueued
          ? t('card.queued', { position: queuePosition })
          : isInProgress
            ? quest.progressSeconds > 0
              ? t('card.inProgress')
              : t('card.enrolled')
            : t('card.notStarted');

  const localizedEyebrow = getLocalizedQuestEyebrow(quest, translateQuest);
  const localizedRewardHeading = getLocalizedQuestRewardHeading(quest, language, translateQuest);
  const localizedDescription = getLocalizedQuestDescription(quest, language, translateQuest);
  const localizedPrimaryCta = getLocalizedQuestPrimaryCta(quest, translateQuest);
  const localizedSecondaryCta = getLocalizedQuestSecondaryCta(quest, translateQuest);

  const primaryButtonLabel = isCompleting
    ? t('card.completing')
    : isQueued
      ? t('card.queued', { position: queuePosition })
      : isInProgress
        ? t('card.continueQuest')
        : localizedPrimaryCta;

  const formattedDuration = formatLocalizedQuestDuration(quest.taskTargetSeconds, translateQuest);
  const taskSummary =
    quest.taskCategory === 'watch_video'
      ? quest.mobileOnlyVideo
        ? t('modal.watchVideoMobileSummary', { duration: formattedDuration })
        : t('modal.watchVideoSummary', { duration: formattedDuration })
      : quest.taskCategory === 'launch_activity'
        ? t('modal.launchActivitySummary', { duration: formattedDuration })
        : t('modal.playGameSummary', { game: quest.gameTitle, duration: formattedDuration });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label={t('modal.closeDialog')}
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[3px]"
      />

      <div className="du-popover-in relative z-10 w-full max-w-[520px] overflow-hidden rounded-[14px] bg-[#111216] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="relative h-44 overflow-hidden bg-[#181920]">
          <QuestBannerMedia quest={quest} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-[#111216]/35 to-[#111216]"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label={t('actions.closeModal', { ns: 'common' })}
            className="absolute top-3 end-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/85 active:scale-95"
          >
            <CloseCrossGlyph className="h-4 w-4" />
          </button>

          <div className="absolute inset-x-5 bottom-0 z-10 flex flex-col gap-1.5 pb-1">
            <QuestLogotype quest={quest} />
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-[#949ba4]">{t('card.promotedBy')}</span>
                <VerifiedPartnerBadge className="h-[14px] w-[14px] shrink-0" />
                <span className="truncate font-medium text-[#f2f3f5]">{quest.sponsor}</span>
              </div>
              <span className="shrink-0 text-[#949ba4] tabular-nums">
                {t('card.ends', { date: quest.endsLabel })}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-5 pt-4 pb-5">
          <div className="flex items-start gap-4">
            <QuestRewardArtwork quest={quest} size="modal" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.03em] text-[#949cf7]">
                {localizedEyebrow}
              </p>
              <h2
                id="quest-detail-title"
                className="mt-1 flex items-center gap-1.5 text-[17px] font-semibold text-[#f2f3f5]"
              >
                {quest.rewardCategory === 'orbs' ? (
                  <>
                    <span>{t('card.claim')}</span>
                    <DiscordOrbInlineGlyph className="h-4 w-4 shrink-0 text-[#f2f3f5]" />
                    <span dir="ltr">{quest.rewardName}</span>
                  </>
                ) : (
                  <span>{localizedRewardHeading}</span>
                )}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[#b5bac1]">
                {localizedDescription.before}
                {localizedDescription.highlight ? (
                  <span className="font-medium text-[#00a8fc]">
                    {localizedDescription.highlight}
                  </span>
                ) : null}
                {localizedDescription.after}
              </p>
            </div>
          </div>

          <div className="rounded-[10px] bg-[#181920] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  isDone ? 'text-[#46d984]' : 'text-[#dbdee1]'
                }`}
              >
                {isCompleting && !isDone ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#5865f2] motion-reduce:animate-none"
                  />
                ) : null}
                <span>{progressHeading}</span>
              </span>
              <span
                dir={language === 'ar' ? 'rtl' : 'ltr'}
                className="font-mono text-[#949ba4] tabular-nums"
              >
                {formatLocalizedQuestDuration(displayedProgressSeconds, translateQuest)} /{' '}
                {formattedDuration} ({displayedPercent}%)
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={t('card.progressAria', { name: quest.questName })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={displayedPercent}
              className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/[0.08]"
            >
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:origin-right ${
                  isDone ? 'bg-[#23a55a]' : 'bg-[#5865f2]'
                }`}
                style={{ transform: `scaleX(${displayedProgressRatio})` }}
              />
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-[10px] bg-[#181920] p-3.5 text-xs">
            <div>
              <dt className="text-[#7c808b]">{t('modal.requirement')}</dt>
              <dd className="mt-0.5 font-medium text-[#e3e5e8]">{taskSummary}</dd>
            </div>
            <div>
              <dt className="text-[#7c808b]">{t('modal.questId')}</dt>
              <dd className="mt-0.5 flex items-center gap-1.5">
                <span dir="ltr" className="truncate font-mono text-[#e3e5e8]">
                  {quest.id}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onCopyQuestId(quest);
                    setCopiedId(true);
                  }}
                  aria-label={t('card.copyQuestId')}
                  className="inline-flex shrink-0 cursor-pointer items-center text-[#949ba4] transition-colors hover:text-white"
                >
                  {copiedId ? (
                    <CheckGlyph className="h-3.5 w-3.5 text-[#23a55a]" />
                  ) : (
                    <CopyGlyph className="h-3.5 w-3.5" />
                  )}
                </button>
              </dd>
            </div>
            {quest.premiumOrbQuantity ? (
              <div className="col-span-2 pt-2.5">
                <dt className="text-[#7c808b]">{t('modal.nitroBonus')}</dt>
                <dd className="mt-0.5 font-medium text-[#d8b4fe]">
                  {t('modal.nitroBonusValue', { count: quest.premiumOrbQuantity })}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {quest.secondaryCtaLink ? (
              <a
                href={quest.secondaryCtaLink}
                target="_blank"
                rel="noopener noreferrer"
                className="du-btn du-btn-neutral px-4 text-[13px]"
              >
                {localizedSecondaryCta}
              </a>
            ) : null}

            {isDone ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#23a55a] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d8b4b]"
              >
                <CheckGlyph className="h-3.5 w-3.5" />
                <span>
                  {isClaimed ? t('modal.rewardClaimedCta') : t('modal.questCompletedCta')}
                </span>
              </button>
            ) : liveAccountUsername ? (
              <button
                type="button"
                onClick={() => onCompleteQuest(quest)}
                disabled={isActionDisabled}
                aria-busy={isCompleting}
                title={
                  isQueued
                    ? t('card.queuedTooltip', { position: queuePosition })
                    : isBatchActive && !isCompleting
                      ? t('card.batchDisabledTooltip')
                      : undefined
                }
                className={`du-btn du-btn-primary gap-1.5 px-4 text-[13px] ${
                  isCompleting ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
                }`}
              >
                {!isQueued && quest.taskCategory === 'launch_activity' ? (
                  <GamepadLaunchGlyph className="h-4 w-4" />
                ) : !isQueued && quest.taskCategory === 'watch_video' ? (
                  <PlayTriangleGlyph className="h-3.5 w-3.5" />
                ) : null}
                <span>{primaryButtonLabel}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onConnectAccount();
                }}
                className="du-btn du-btn-primary gap-1.5 px-4 text-[13px]"
              >
                <span>{t('modal.addAccountToComplete')}</span>
              </button>
            )}
          </div>

          <p className="pt-3 text-[11.5px] leading-relaxed text-[#7c808b]">
            {liveAccountUsername
              ? executionMode === 'local'
                ? t('modal.footerLocal', { username: liveAccountUsername })
                : t('modal.footerServer', { username: liveAccountUsername })
              : t('modal.footerStatic')}
          </p>
        </div>
      </div>
    </div>
  );
}
