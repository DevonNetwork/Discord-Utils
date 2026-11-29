'use client';

import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { LANGUAGE_METADATA, type NormalizedQuest } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { CheckGlyph } from '@/components/icons/nav-icons';
import { useNow } from '@/components/landing/discord-chat';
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
import {
  DiscordOrbInlineGlyph,
  GamepadLaunchGlyph,
  OverflowDotsGlyph,
  PlayTriangleGlyph,
  VerifiedPartnerBadge,
} from './quest-glyphs';

export type QuestProgressState = 'available' | 'in_progress' | 'completed' | 'claimed';

interface QuestCardProps {
  quest: NormalizedQuest;
  progressState: QuestProgressState;
  isCompleting?: boolean;
  simulatedProgress?: SimulatedQuestProgressEntry | null;
  queuePosition?: number | null;
  isBatchActive?: boolean;
  onPrimaryAction: (quest: NormalizedQuest) => void;
  onSecondaryAction: (quest: NormalizedQuest) => void;
  onOpenPreview: (quest: NormalizedQuest) => void;
  onCopyQuestId: (quest: NormalizedQuest) => void;
  onHideQuest: (quest: NormalizedQuest) => void;
  layout?: 'grid' | 'list';
}

export function QuestCard({
  quest,
  progressState,
  isCompleting = false,
  simulatedProgress = null,
  queuePosition = null,
  isBatchActive = false,
  onPrimaryAction,
  onSecondaryAction,
  onOpenPreview,
  onCopyQuestId,
  onHideQuest,
  layout = 'grid',
}: QuestCardProps) {
  const isList = layout === 'list';
  const { t } = useT('quests');
  const language = useAppLanguage();
  const translateQuest = (key: string, options: Record<string, unknown>) => t(key, options);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const isClaimed = progressState === 'claimed';
  const isCompleted = progressState === 'completed';
  const isDone = isClaimed || isCompleted;
  const isInProgress = progressState === 'in_progress';
  const isQueued = queuePosition !== null && queuePosition !== undefined;
  const isActionDisabled = isCompleting || isQueued || isBatchActive;
  const hasSimulatedProgress = !isDone && isCompleting && simulatedProgress !== null;
  const showProgressBar = isDone || isInProgress || isCompleting || quest.progressSeconds > 0;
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

  const now = useNow();
  const remainingSeconds = Math.max(0, quest.taskTargetSeconds - displayedProgressSeconds);
  const remainingLabel = formatLocalizedQuestDuration(remainingSeconds, translateQuest);
  const etaLabel =
    now !== null && remainingSeconds > 0
      ? new Intl.DateTimeFormat(LANGUAGE_METADATA[language].intlLocale, {
          hour: 'numeric',
          minute: '2-digit',
        }).format(now + remainingSeconds * 1000)
      : null;
  const barRatio = Math.max(displayedProgressRatio, isCompleting && !isDone ? 0.02 : 0);

  const progressStatusLabel = isClaimed
    ? t('card.rewardClaimed')
    : isCompleted
      ? t('card.completed')
      : isCompleting
        ? t('card.completing')
        : isQueued
          ? t('card.queued', { position: queuePosition })
          : quest.progressSeconds > 0
            ? t('card.inProgress')
            : t('card.enrolled');

  const localizedEyebrow = getLocalizedQuestEyebrow(quest, translateQuest);
  const localizedRewardHeading = getLocalizedQuestRewardHeading(quest, language, translateQuest);
  const localizedDescription = getLocalizedQuestDescription(quest, language, translateQuest);
  const localizedPrimaryCta = getLocalizedQuestPrimaryCta(quest, translateQuest);
  const localizedSecondaryCta = getLocalizedQuestSecondaryCta(quest, translateQuest);

  const actionButtonLabel = isCompleting
    ? t('card.completing')
    : isQueued
      ? t('card.queued', { position: queuePosition })
      : isInProgress
        ? t('card.continueQuest')
        : localizedPrimaryCta;

  return (
    <article className={`flex flex-col rounded-[12px] bg-[#111216] ${isList ? 'md:flex-row' : ''}`}>
      <div
        className={`relative h-[146px] shrink-0 ${isList ? 'md:h-auto md:min-h-[168px] md:w-[300px]' : ''}`}
      >
        <div
          className={`absolute inset-0 overflow-hidden bg-[#181920] ${
            isList ? 'rounded-t-[11px] md:rounded-e-none md:rounded-s-[11px]' : 'rounded-t-[11px]'
          }`}
        >
          <div className="absolute inset-0">
            <QuestBannerMedia quest={quest} />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-[#111216]/30 to-[#111216]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#111216] via-[#111216]/85 to-transparent"
          />
        </div>

        <div ref={menuContainerRef} className="absolute top-3 end-3 z-20 flex items-center gap-1.5">
          {quest.hasVideoPreview ? (
            <button
              type="button"
              onClick={() => onOpenPreview(quest)}
              aria-label={t('card.viewDetailsAria', { name: quest.questName })}
              title={t('card.questDetailsTitle')}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white/95 backdrop-blur-sm transition-[background-color,transform] duration-150 hover:bg-black/80 active:scale-95"
            >
              <PlayTriangleGlyph className="h-3.5 w-3.5 translate-x-[0.5px]" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            aria-label={t('card.moreOptionsAria', { name: quest.questName })}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white/95 backdrop-blur-sm transition-[background-color,transform] duration-150 hover:bg-black/80 active:scale-95"
          >
            <OverflowDotsGlyph className="h-4 w-4" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={t('card.actionsMenuAria', { name: quest.questName })}
              className="du-popover-in absolute top-9 end-0 z-30 w-44 overflow-hidden rounded-[10px] bg-[#181920] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenPreview(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-start text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-[#5865f2] hover:text-white"
              >
                {t('card.questDetails')}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onCopyQuestId(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-start text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-[#5865f2] hover:text-white"
              >
                {t('card.copyQuestId')}
              </button>
              <div role="separator" className="my-1 h-px bg-white/[0.07]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onHideQuest(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-start text-[12.5px] font-medium text-[#f27474] transition-colors hover:bg-[#da373c] hover:text-white"
              >
                {t('card.hideQuest')}
              </button>
            </div>
          ) : null}
        </div>

        <div className="absolute inset-x-4 bottom-0 z-10 flex flex-col gap-1.5 pb-0.5">
          <QuestLogotype quest={quest} />

          <div className="flex items-center justify-between gap-2 text-[12px] leading-tight">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-[#949ba4]">{t('card.promotedBy')}</span>
              <VerifiedPartnerBadge className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate font-medium text-[#f2f3f5]">{quest.sponsor}</span>
            </div>

            <span className="shrink-0 text-[#949ba4] tabular-nums">
              {t('card.ends', { date: quest.endsLabel })}
            </span>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-1 items-start gap-3.5 px-4 pt-3.5 pb-3.5">
          <QuestRewardArtwork quest={quest} />

          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-bold uppercase leading-[1.3] tracking-[0.025em] text-[#949cf7]">
              {localizedEyebrow}
            </p>

            {quest.rewardCategory === 'orbs' ? (
              <h2 className="mt-1 flex items-center gap-1.5 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#f2f3f5]">
                <span>{t('card.claim')}</span>
                <DiscordOrbInlineGlyph className="h-[15px] w-[15px] shrink-0 text-[#f2f3f5]" />
                <span dir="ltr" className="truncate">
                  {quest.rewardName}
                </span>
              </h2>
            ) : (
              <h2 className="mt-1 line-clamp-1 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#f2f3f5]">
                {localizedRewardHeading}
              </h2>
            )}

            <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.45] text-[#949ba4]">
              {localizedDescription.before}
              {localizedDescription.highlight ? (
                <span className="font-medium text-[#00a8fc]">{localizedDescription.highlight}</span>
              ) : null}
              {localizedDescription.after}
            </p>
          </div>
        </div>

        {showProgressBar ? (
          <div className="px-4 pb-3.5">
            <div
              className={`rounded-[10px] px-3 py-2.5 ring-1 transition-colors duration-300 ${
                isDone
                  ? 'bg-[#23a55a]/[0.06] ring-[#23a55a]/15'
                  : isCompleting
                    ? 'bg-[#5865f2]/[0.06] ring-[#5865f2]/20'
                    : 'bg-white/[0.025] ring-white/[0.05]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`inline-flex min-w-0 items-center gap-1.5 text-[12px] font-semibold ${
                    isDone ? 'text-[#46d984]' : 'text-[#dbdee1]'
                  }`}
                >
                  {isDone ? (
                    <CheckGlyph className="h-3 w-3 shrink-0" />
                  ) : isCompleting ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3.5 shrink-0 animate-spin text-[#949cf7] motion-reduce:animate-none"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full bg-[#80848e]"
                    />
                  )}
                  <span className="truncate">{progressStatusLabel}</span>
                </span>
                <span
                  className={`rounded-[5px] px-1.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums ${
                    isDone ? 'bg-[#23a55a]/15 text-[#46d984]' : 'bg-[#5865f2]/15 text-[#c9cdfb]'
                  }`}
                >
                  {displayedPercent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-label={t('card.progressAria', { name: quest.questName })}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={displayedPercent}
                className="relative mt-2.5 h-2.5 rounded-full bg-black/40 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
              >
                <div className="absolute inset-0 overflow-hidden rounded-full">
                  <div
                    className={`relative h-full w-full origin-left overflow-hidden rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:origin-right ${
                      isDone ? 'bg-[#23a55a]' : 'bg-[#5865f2]'
                    }`}
                    style={{ transform: `scaleX(${barRatio})` }}
                  >
                    {isCompleting && !isDone ? (
                      <span aria-hidden="true" className="du-progress-sheen absolute inset-0" />
                    ) : null}
                  </div>
                  {[0.25, 0.5, 0.75].map((mark) => (
                    <span
                      key={mark}
                      aria-hidden="true"
                      className="absolute inset-y-0 w-px bg-black/35"
                      style={{ insetInlineStart: `${mark * 100}%` }}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between gap-3 text-[11.5px] text-[#949ba4]">
                <span dir={language === 'ar' ? 'rtl' : 'ltr'} className="font-mono tabular-nums">
                  {formatLocalizedQuestDuration(displayedProgressSeconds, translateQuest)} /{' '}
                  {formatLocalizedQuestDuration(quest.taskTargetSeconds, translateQuest)}
                </span>
                <span className="truncate">
                  {isDone
                    ? null
                    : isCompleting && etaLabel
                      ? t('card.eta', { time: etaLabel })
                      : t('card.timeLeft', { time: remainingLabel })}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <div
          className={`mt-auto grid grid-cols-2 gap-2.5 px-4 pb-4 pt-0.5 ${isList ? 'md:max-w-md md:self-end' : ''}`}
        >
          <button
            type="button"
            onClick={() => onSecondaryAction(quest)}
            className="du-btn du-btn-neutral w-full px-3 text-[13px]"
          >
            <span className="truncate">{localizedSecondaryCta}</span>
          </button>

          {isDone ? (
            <button
              type="button"
              onClick={() => onOpenPreview(quest)}
              className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] bg-[#23a55a]/20 px-3 text-[13px] font-medium text-[#46d984] transition-[background-color,transform] duration-150 hover:bg-[#23a55a]/30 active:scale-[0.98]"
            >
              <CheckGlyph className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isClaimed ? t('card.claimed') : t('card.completed')}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onPrimaryAction(quest)}
              disabled={isActionDisabled}
              aria-busy={isCompleting}
              title={
                isQueued
                  ? t('card.queuedTooltip', { position: queuePosition })
                  : isBatchActive && !isCompleting
                    ? t('card.batchDisabledTooltip')
                    : undefined
              }
              className={`du-btn du-btn-primary w-full gap-1.5 px-3 text-[13px] ${
                isCompleting ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
              }`}
            >
              {!isQueued && quest.taskCategory === 'launch_activity' ? (
                <GamepadLaunchGlyph className="h-4 w-4 shrink-0" />
              ) : !isQueued && quest.taskCategory === 'watch_video' ? (
                <PlayTriangleGlyph className="h-3.5 w-3.5 shrink-0" />
              ) : null}
              <span className="truncate">{actionButtonLabel}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
