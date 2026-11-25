'use client';

import { useEffect, useState } from 'react';
import {
  formatQuestDuration,
  type NormalizedQuest,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { CheckGlyph, CloseCrossGlyph, CopyGlyph } from '@/components/icons/nav-icons';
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
    ? 'Reward claimed'
    : isCompleted
      ? 'Quest completed'
      : isCompleting
        ? 'Completing quest...'
        : isQueued
          ? `Queued (${queuePosition})`
          : isInProgress
            ? quest.progressSeconds > 0
              ? 'In progress'
              : 'Enrolled'
            : 'Not started';

  const primaryButtonLabel = isCompleting
    ? 'Completing...'
    : isQueued
      ? `Queued (${queuePosition})`
      : isInProgress
        ? 'Continue Quest'
        : quest.primaryCtaLabel;

  const taskSummary =
    quest.taskCategory === 'watch_video'
      ? `Watch ${formatQuestDuration(quest.taskTargetSeconds)} video${quest.mobileOnlyVideo ? ' (mobile)' : ''}`
      : quest.taskCategory === 'launch_activity'
        ? `Launch Discord Activity (${formatQuestDuration(quest.taskTargetSeconds)})`
        : `Play ${quest.gameTitle} for ${formatQuestDuration(quest.taskTargetSeconds)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close quest dialog"
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[3px]"
      />

      <div className="du-popover-in relative z-10 w-full max-w-[520px] overflow-hidden rounded-[14px] border border-white/[0.1] bg-[#111216] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="relative h-44 overflow-hidden bg-[#181920]">
          <QuestBannerMedia quest={quest} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-[#111216]/35 to-[#111216]"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-3 right-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/[0.14] bg-black/60 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/85 active:scale-95"
          >
            <CloseCrossGlyph className="h-4 w-4" />
          </button>

          <div className="absolute inset-x-5 bottom-0 z-10 flex flex-col gap-1.5 pb-1">
            <QuestLogotype quest={quest} />
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-[#949ba4]">Promoted by</span>
                <VerifiedPartnerBadge className="h-[14px] w-[14px] shrink-0" />
                <span className="truncate font-medium text-[#f2f3f5]">{quest.sponsor}</span>
              </div>
              <span className="shrink-0 text-[#949ba4] tabular-nums">Ends {quest.endsLabel}</span>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-5 pt-4 pb-5">
          <div className="flex items-start gap-4">
            <QuestRewardArtwork quest={quest} size="modal" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.03em] text-[#949cf7]">
                {quest.eyebrow}
              </p>
              <h2
                id="quest-detail-title"
                className="mt-1 flex items-center gap-1.5 text-[17px] font-semibold text-[#f2f3f5]"
              >
                {quest.rewardCategory === 'orbs' ? (
                  <>
                    <span>Claim</span>
                    <DiscordOrbInlineGlyph className="h-4 w-4 shrink-0 text-[#f2f3f5]" />
                    <span>{quest.rewardName}</span>
                  </>
                ) : (
                  <span>{quest.rewardHeading}</span>
                )}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[#b5bac1]">
                {quest.descriptionBeforeHighlight}
                {quest.highlightText ? (
                  <span className="font-medium text-[#00a8fc]">{quest.highlightText}</span>
                ) : null}
                {quest.descriptionAfterHighlight}
              </p>
            </div>
          </div>

          <div className="rounded-[10px] border border-white/[0.08] bg-[#181920] p-3.5">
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
              <span className="font-mono text-[#949ba4] tabular-nums">
                {formatQuestDuration(displayedProgressSeconds)} /{' '}
                {formatQuestDuration(quest.taskTargetSeconds)} ({displayedPercent}%)
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={`${quest.questName} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={displayedPercent}
              className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/[0.08]"
            >
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isDone ? 'bg-[#23a55a]' : 'bg-[#5865f2]'
                }`}
                style={{ transform: `scaleX(${displayedProgressRatio})` }}
              />
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-[10px] border border-white/[0.07] bg-[#181920] p-3.5 text-xs">
            <div>
              <dt className="text-[#7c808b]">Requirement</dt>
              <dd className="mt-0.5 font-medium text-[#e3e5e8]">{taskSummary}</dd>
            </div>
            <div>
              <dt className="text-[#7c808b]">Quest ID</dt>
              <dd className="mt-0.5 flex items-center gap-1.5">
                <span className="truncate font-mono text-[#e3e5e8]">{quest.id}</span>
                <button
                  type="button"
                  onClick={() => {
                    onCopyQuestId(quest);
                    setCopiedId(true);
                  }}
                  aria-label="Copy Quest ID"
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
              <div className="col-span-2 border-t border-white/[0.06] pt-2.5">
                <dt className="text-[#7c808b]">Nitro Bonus</dt>
                <dd className="mt-0.5 font-medium text-[#d8b4fe]">
                  {quest.premiumOrbQuantity} Orbs with active Nitro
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
                className="inline-flex h-9 items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
              >
                {quest.secondaryCtaLabel}
              </a>
            ) : null}

            {isDone ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#23a55a] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d8b4b]"
              >
                <CheckGlyph className="h-3.5 w-3.5" />
                <span>{isClaimed ? 'Reward Claimed' : 'Quest Completed'}</span>
              </button>
            ) : liveAccountUsername ? (
              <button
                type="button"
                onClick={() => onCompleteQuest(quest)}
                disabled={isActionDisabled}
                aria-busy={isCompleting}
                title={
                  isQueued
                    ? `Queued (#${queuePosition}) in Complete All. Waiting for earlier quests and the 30-second cooldown.`
                    : isBatchActive && !isCompleting
                      ? 'Disabled while Complete All is running.'
                      : undefined
                }
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98] disabled:opacity-65 disabled:hover:bg-[#5865f2] ${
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
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98]"
              >
                <span>Add account to complete</span>
              </button>
            )}
          </div>

          <p className="border-t border-white/[0.06] pt-3 text-[11.5px] leading-relaxed text-[#7c808b]">
            {liveAccountUsername
              ? executionMode === 'local'
                ? `Loaded directly from Discord in your browser (Local Mode) for @${liveAccountUsername}.`
                : `Loaded live via the backend server (Server Mode) for @${liveAccountUsername}.`
              : 'Showing static preview quests. Add a Discord account token in the account switcher to load live quests.'}
          </p>
        </div>
      </div>
    </div>
  );
}
