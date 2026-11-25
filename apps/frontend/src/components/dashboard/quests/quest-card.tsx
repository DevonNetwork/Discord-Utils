'use client';

import { useEffect, useRef, useState } from 'react';
import { formatQuestDuration, type NormalizedQuest } from '@discord-utils/shared';
import { CheckGlyph } from '@/components/icons/nav-icons';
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
}: QuestCardProps) {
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

  const progressStatusLabel = isClaimed
    ? 'Reward claimed'
    : isCompleted
      ? 'Completed'
      : isCompleting
        ? 'Completing...'
        : isQueued
          ? `Queued (${queuePosition})`
          : quest.progressSeconds > 0
            ? 'In progress'
            : 'Enrolled';

  const actionButtonLabel = isCompleting
    ? 'Completing...'
    : isQueued
      ? `Queued (${queuePosition})`
      : isInProgress
        ? 'Continue Quest'
        : quest.primaryCtaLabel;

  return (
    <article className="flex flex-col rounded-[12px] border border-white/[0.08] bg-[#111216]">
      <div className="relative h-[146px] shrink-0">
        <div className="absolute inset-0 overflow-hidden rounded-t-[11px] bg-[#181920]">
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

        <div
          ref={menuContainerRef}
          className="absolute top-3 right-3 z-20 flex items-center gap-1.5"
        >
          {quest.hasVideoPreview ? (
            <button
              type="button"
              onClick={() => onOpenPreview(quest)}
              aria-label={`View ${quest.questName} details`}
              title="Quest details"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/[0.14] bg-black/55 text-white/95 backdrop-blur-sm transition-[background-color,transform] duration-150 hover:bg-black/80 active:scale-95"
            >
              <PlayTriangleGlyph className="h-3.5 w-3.5 translate-x-[0.5px]" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            aria-label={`More options for ${quest.questName}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/[0.14] bg-black/55 text-white/95 backdrop-blur-sm transition-[background-color,transform] duration-150 hover:bg-black/80 active:scale-95"
          >
            <OverflowDotsGlyph className="h-4 w-4" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={`${quest.questName} actions`}
              className="du-popover-in absolute top-9 right-0 z-30 w-44 overflow-hidden rounded-[10px] border border-white/[0.1] bg-[#181920] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenPreview(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-[#5865f2] hover:text-white"
              >
                Quest Details
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onCopyQuestId(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-[#5865f2] hover:text-white"
              >
                Copy Quest ID
              </button>
              <div role="separator" className="my-1 h-px bg-white/[0.07]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onHideQuest(quest);
                }}
                className="flex w-full cursor-pointer items-center rounded-[6px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#f27474] transition-colors hover:bg-[#da373c] hover:text-white"
              >
                Hide Quest
              </button>
            </div>
          ) : null}
        </div>

        <div className="absolute inset-x-4 bottom-0 z-10 flex flex-col gap-1.5 pb-0.5">
          <QuestLogotype quest={quest} />

          <div className="flex items-center justify-between gap-2 text-[12px] leading-tight">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-[#949ba4]">Promoted by</span>
              <VerifiedPartnerBadge className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate font-medium text-[#f2f3f5]">{quest.sponsor}</span>
            </div>

            <span className="shrink-0 text-[#949ba4] tabular-nums">Ends {quest.endsLabel}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-start gap-3.5 px-4 pt-3.5 pb-3.5">
        <QuestRewardArtwork quest={quest} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold uppercase leading-[1.3] tracking-[0.025em] text-[#949cf7]">
            {quest.eyebrow}
          </p>

          {quest.rewardCategory === 'orbs' ? (
            <h2 className="mt-1 flex items-center gap-1.5 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#f2f3f5]">
              <span>Claim</span>
              <DiscordOrbInlineGlyph className="h-[15px] w-[15px] shrink-0 text-[#f2f3f5]" />
              <span className="truncate">{quest.rewardName}</span>
            </h2>
          ) : (
            <h2 className="mt-1 line-clamp-1 text-[15px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#f2f3f5]">
              {quest.rewardHeading}
            </h2>
          )}

          <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.45] text-[#949ba4]">
            {quest.descriptionBeforeHighlight}
            {quest.highlightText ? (
              <span className="font-medium text-[#00a8fc]">{quest.highlightText}</span>
            ) : null}
            {quest.descriptionAfterHighlight}
          </p>
        </div>
      </div>

      {showProgressBar ? (
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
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
              <span>{progressStatusLabel}</span>
            </span>
            <span className="font-mono text-[#949ba4] tabular-nums">
              {formatQuestDuration(displayedProgressSeconds)} /{' '}
              {formatQuestDuration(quest.taskTargetSeconds)} · {displayedPercent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`${quest.questName} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={displayedPercent}
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
          >
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isDone ? 'bg-[#23a55a]' : 'bg-[#5865f2]'
              }`}
              style={{ transform: `scaleX(${displayedProgressRatio})` }}
            />
          </div>
        </div>
      ) : null}

      <div className="mt-auto grid grid-cols-2 gap-2.5 px-4 pb-4 pt-0.5">
        <button
          type="button"
          onClick={() => onSecondaryAction(quest)}
          className="flex h-9 cursor-pointer items-center justify-center rounded-[8px] border border-white/[0.06] bg-[#24262d] px-3 text-[13px] font-medium text-[#f2f3f5] transition-[background-color,transform] duration-150 hover:bg-[#2f323b] active:scale-[0.98]"
        >
          <span className="truncate">{quest.secondaryCtaLabel}</span>
        </button>

        {isDone ? (
          <button
            type="button"
            onClick={() => onOpenPreview(quest)}
            className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[#23a55a]/40 bg-[#23a55a]/20 px-3 text-[13px] font-medium text-[#46d984] transition-[background-color,transform] duration-150 hover:bg-[#23a55a]/30 active:scale-[0.98]"
          >
            <CheckGlyph className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isClaimed ? 'Claimed' : 'Completed'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onPrimaryAction(quest)}
            disabled={isActionDisabled}
            aria-busy={isCompleting}
            title={
              isQueued
                ? `Queued (#${queuePosition}) in Complete All. Waiting for earlier quests and the 30-second cooldown.`
                : isBatchActive && !isCompleting
                  ? 'Disabled while Complete All is running.'
                  : undefined
            }
            className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] bg-[#5865f2] px-3 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-[background-color,transform] duration-150 hover:bg-[#4752c4] active:scale-[0.98] disabled:opacity-65 disabled:hover:bg-[#5865f2] ${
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
    </article>
  );
}
