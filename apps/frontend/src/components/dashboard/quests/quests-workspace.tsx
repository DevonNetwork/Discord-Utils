'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  countActiveQuestFilters,
  filterAndSortQuests,
  type NormalizedQuest,
  type QuestFilterCriteria,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';
import { CloseCrossGlyph } from '@/components/icons/nav-icons';
import { QuestCard, type LocalQuestProgressState } from './quest-card';
import { QuestDetailModal } from './quest-detail-modal';
import { QuestToolbar } from './quest-toolbar';
import {
  QUEST_REWARD_FILTER_OPTIONS,
  QUEST_TASK_FILTER_OPTIONS,
  STATIC_NORMALIZED_QUESTS,
} from './static-quests';

interface ActiveToast {
  message: string;
  undoHiddenQuestId?: string;
}

export function QuestsWorkspace() {
  const [sortBy, setSortBy] = useState<QuestSortOption>('suggested');
  const [rewardFilters, setRewardFilters] = useState<QuestRewardCategory[]>([]);
  const [taskFilters, setTaskFilters] = useState<QuestTaskCategory[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [progressById, setProgressById] = useState<Record<string, LocalQuestProgressState>>({});
  const [selectedQuest, setSelectedQuest] = useState<{
    quest: NormalizedQuest;
    autoStartVideo: boolean;
  } | null>(null);
  const [toast, setToast] = useState<ActiveToast | null>(null);

  const filterCriteria = useMemo<QuestFilterCriteria>(
    () => ({
      rewardCategories: rewardFilters,
      taskCategories: taskFilters,
      hiddenIds,
    }),
    [rewardFilters, taskFilters, hiddenIds],
  );

  const visibleQuests = useMemo(
    () => filterAndSortQuests(STATIC_NORMALIZED_QUESTS, filterCriteria, sortBy),
    [filterCriteria, sortBy],
  );

  const activeFilterCount = countActiveQuestFilters(filterCriteria);

  const showToast = useCallback((nextToast: ActiveToast) => {
    setToast(nextToast);
  }, []);

  const toggleRewardFilter = useCallback((reward: QuestRewardCategory) => {
    setRewardFilters((current) =>
      current.includes(reward) ? current.filter((item) => item !== reward) : [...current, reward],
    );
  }, []);

  const toggleTaskFilter = useCallback((task: QuestTaskCategory) => {
    setTaskFilters((current) =>
      current.includes(task) ? current.filter((item) => item !== task) : [...current, task],
    );
  }, []);

  const resetFilters = useCallback(() => {
    setRewardFilters([]);
    setTaskFilters([]);
  }, []);

  const restoreHiddenQuests = useCallback(() => {
    setHiddenIds(new Set());
    setToast(null);
  }, []);

  const handleAcceptQuest = useCallback(
    (quest: NormalizedQuest) => {
      setProgressById((current) => ({ ...current, [quest.id]: 'accepted' }));
      showToast({ message: `Accepted ${quest.questName}.` });
    },
    [showToast],
  );

  const handleCompleteQuest = useCallback(
    (quest: NormalizedQuest) => {
      setProgressById((current) => ({ ...current, [quest.id]: 'completed' }));
      showToast({ message: `Claimed ${quest.rewardName} preview reward.` });
    },
    [showToast],
  );

  const handlePrimaryAction = useCallback(
    (quest: NormalizedQuest) => {
      if (quest.taskCategory === 'watch_video') {
        setSelectedQuest({ quest, autoStartVideo: true });
        return;
      }

      if (quest.taskCategory === 'launch_activity') {
        handleAcceptQuest(quest);
        setSelectedQuest({ quest, autoStartVideo: false });
        return;
      }

      handleAcceptQuest(quest);
    },
    [handleAcceptQuest],
  );

  const handleOpenPreview = useCallback((quest: NormalizedQuest) => {
    setSelectedQuest({ quest, autoStartVideo: false });
  }, []);

  const handleCopyQuestId = useCallback(
    (quest: NormalizedQuest) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(quest.id).catch(() => {
          // Clipboard API may be unavailable in restricted contexts.
        });
      }
      showToast({ message: `Copied quest ID ${quest.id}.` });
    },
    [showToast],
  );

  const handleHideQuest = useCallback(
    (quest: NormalizedQuest) => {
      setHiddenIds((current) => {
        const next = new Set(current);
        next.add(quest.id);
        return next;
      });
      showToast({
        message: `Hidden ${quest.questName}.`,
        undoHiddenQuestId: quest.id,
      });
    },
    [showToast],
  );

  const handleUndoHide = useCallback((questId: string) => {
    setHiddenIds((current) => {
      const next = new Set(current);
      next.delete(questId);
      return next;
    });
    setToast(null);
  }, []);

  return (
    <div className="w-full space-y-5">
      <QuestToolbar
        sortBy={sortBy}
        onSortChange={setSortBy}
        filters={filterCriteria}
        onToggleRewardFilter={toggleRewardFilter}
        onToggleTaskFilter={toggleTaskFilter}
        onResetFilters={resetFilters}
        hiddenCount={hiddenIds.size}
        onRestoreHidden={restoreHiddenQuests}
      />

      {activeFilterCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {rewardFilters.map((reward) => {
            const label =
              QUEST_REWARD_FILTER_OPTIONS.find((item) => item.value === reward)?.label ?? reward;
            return (
              <button
                key={reward}
                type="button"
                onClick={() => toggleRewardFilter(reward)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#5865f2]/45 bg-[#5865f2]/15 px-2.5 py-1 text-xs font-medium text-[#d4d8ff] transition-colors hover:bg-[#5865f2]/25"
              >
                <span>{label}</span>
                <CloseCrossGlyph className="h-3 w-3" />
              </button>
            );
          })}

          {taskFilters.map((task) => {
            const label =
              QUEST_TASK_FILTER_OPTIONS.find((item) => item.value === task)?.label ?? task;
            return (
              <button
                key={task}
                type="button"
                onClick={() => toggleTaskFilter(task)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#5865f2]/45 bg-[#5865f2]/15 px-2.5 py-1 text-xs font-medium text-[#d4d8ff] transition-colors hover:bg-[#5865f2]/25"
              >
                <span>{label}</span>
                <CloseCrossGlyph className="h-3 w-3" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={resetFilters}
            className="cursor-pointer px-1.5 text-xs font-medium text-[#949ba4] transition-colors hover:text-white"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {visibleQuests.length > 0 ? (
        <section
          aria-label="Available quests grid"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {visibleQuests.map((quest) => (
            <QuestCard
              key={quest.id}
              quest={quest}
              progressState={progressById[quest.id] ?? 'available'}
              onPrimaryAction={handlePrimaryAction}
              onSecondaryAction={handleOpenPreview}
              onOpenPreview={handleOpenPreview}
              onCopyQuestId={handleCopyQuestId}
              onHideQuest={handleHideQuest}
            />
          ))}
        </section>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-[12px] border border-white/[0.08] bg-[#111216] px-6 py-16 text-center">
          <p className="text-base font-semibold text-[#f2f3f5]">No quests match your filters</p>
          <p className="mt-1.5 max-w-sm text-sm text-[#949ba4]">
            Try clearing your active filters or restoring any quests you hid to view all available
            quests.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
              >
                Reset filters
              </button>
            ) : null}
            {hiddenIds.size > 0 ? (
              <button
                type="button"
                onClick={restoreHiddenQuests}
                className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
              >
                Restore hidden ({hiddenIds.size})
              </button>
            ) : null}
          </div>
        </section>
      )}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="du-popover-in fixed right-6 bottom-6 z-40 flex items-center gap-3 rounded-[10px] border border-white/[0.1] bg-[#181920] px-4 py-2.5 text-[13px] text-[#f2f3f5] shadow-[0_16px_42px_rgba(0,0,0,0.65)]"
        >
          <span>{toast.message}</span>
          {toast.undoHiddenQuestId ? (
            <button
              type="button"
              onClick={() => {
                if (toast.undoHiddenQuestId) {
                  handleUndoHide(toast.undoHiddenQuestId);
                }
              }}
              className="cursor-pointer font-semibold text-[#949cf7] transition-colors hover:text-white"
            >
              Undo
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer text-[#949ba4] transition-colors hover:text-white"
          >
            <CloseCrossGlyph className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <QuestDetailModal
        quest={selectedQuest?.quest ?? null}
        progressState={
          selectedQuest ? (progressById[selectedQuest.quest.id] ?? 'available') : 'available'
        }
        autoStartVideo={selectedQuest?.autoStartVideo ?? false}
        onClose={() => setSelectedQuest(null)}
        onAcceptQuest={handleAcceptQuest}
        onCompleteQuest={handleCompleteQuest}
        onCopyQuestId={handleCopyQuestId}
      />
    </div>
  );
}
