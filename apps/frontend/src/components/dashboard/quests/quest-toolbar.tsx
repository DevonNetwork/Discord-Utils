'use client';

import { useEffect, useRef, useState } from 'react';
import {
  countActiveQuestFilters,
  type QuestExecutionMode,
  type QuestFilterCriteria,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';
import { CheckGlyph } from '@/components/icons/nav-icons';
import {
  ChevronDownGlyph,
  FilterSlidersGlyph,
  QueueLayersGlyph,
  RefreshArrowsGlyph,
  StopSquareGlyph,
} from './quest-glyphs';
import {
  QUEST_REWARD_FILTER_OPTIONS,
  QUEST_SORT_OPTIONS,
  QUEST_TASK_FILTER_OPTIONS,
} from './static-quests';

interface QuestToolbarProps {
  sortBy: QuestSortOption;
  onSortChange: (sortBy: QuestSortOption) => void;
  filters: QuestFilterCriteria;
  onToggleRewardFilter: (reward: QuestRewardCategory) => void;
  onToggleTaskFilter: (task: QuestTaskCategory) => void;
  onToggleHideActivityQuests: () => void;
  onResetFilters: () => void;
  hiddenCount: number;
  onRestoreHidden: () => void;
  canRefresh?: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  showBackToLive?: boolean;
  onBackToLive?: () => void;
  executionMode: QuestExecutionMode;
  onExecutionModeChange: (nextMode: QuestExecutionMode) => void;
  canCompleteAll?: boolean;
  isCompleteAllActive?: boolean;
  completeAllTotalCount?: number;
  completeAllCompletedCount?: number;
  completeAllCooldownSeconds?: number | null;
  isSingleCompletionActive?: boolean;
  onToggleCompleteAll?: () => void;
}

export function QuestToolbar({
  sortBy,
  onSortChange,
  filters,
  onToggleRewardFilter,
  onToggleTaskFilter,
  onToggleHideActivityQuests,
  onResetFilters,
  hiddenCount,
  onRestoreHidden,
  canRefresh = false,
  isRefreshing = false,
  onRefresh,
  showBackToLive = false,
  onBackToLive,
  executionMode,
  onExecutionModeChange,
  canCompleteAll = false,
  isCompleteAllActive = false,
  completeAllTotalCount = 0,
  completeAllCompletedCount = 0,
  completeAllCooldownSeconds = null,
  isSingleCompletionActive = false,
  onToggleCompleteAll,
}: QuestToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'sort' | 'filters' | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (controlsRef.current && !controlsRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const activeSortLabel =
    QUEST_SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Newest';
  const activeFilterCount = countActiveQuestFilters(filters);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#f2f3f5] sm:text-[22px]">
        Available Quests
      </h1>

      <div ref={controlsRef} className="relative flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          role="switch"
          aria-checked={executionMode === 'local'}
          aria-label="Local Mode"
          onClick={() => onExecutionModeChange(executionMode === 'local' ? 'server' : 'local')}
          title={
            executionMode === 'local'
              ? 'Local Mode is on: quest requests go directly from your browser using your own IP. Click to switch to Server Mode.'
              : 'Server Mode is active: quest requests run through the backend server. Click to switch to Local Mode.'
          }
          className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
            executionMode === 'local'
              ? 'border-[#22ff73]/30 bg-[#14201a] text-[#e7fff0] hover:border-[#22ff73]/45 hover:bg-[#192921]'
              : 'border-white/[0.09] bg-[#1b1c22] text-[#dbdee1] hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full transition-colors ${
              executionMode === 'local' ? 'bg-[#22ff73]' : 'bg-[#80848e]'
            }`}
          />
          <span>{executionMode === 'local' ? 'Local Mode' : 'Server Mode'}</span>
        </button>

        {onToggleCompleteAll ? (
          <button
            type="button"
            onClick={onToggleCompleteAll}
            disabled={
              !isCompleteAllActive &&
              (!canCompleteAll || completeAllTotalCount === 0 || isSingleCompletionActive)
            }
            aria-pressed={isCompleteAllActive}
            aria-label={isCompleteAllActive ? 'Stop Complete All queue' : 'Complete All quests'}
            title={
              isCompleteAllActive
                ? 'Stop the Complete All queue immediately'
                : isSingleCompletionActive
                  ? 'Wait for the current quest completion to finish before starting Complete All.'
                  : !canCompleteAll
                    ? 'Connect a Discord account token to use Complete All.'
                    : completeAllTotalCount === 0
                      ? 'No available quests to complete.'
                      : 'Complete all available quests one by one with a 30-second safety cooldown between each quest.'
            }
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 ${
              isCompleteAllActive
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100 hover:border-rose-400/60 hover:bg-rose-500/25'
                : 'border-[#5865f2]/45 bg-[#5865f2]/18 text-[#e7e9ff] hover:border-[#5865f2]/70 hover:bg-[#5865f2]/28 hover:text-white disabled:border-white/[0.08] disabled:bg-[#1b1c22] disabled:text-[#80848e] disabled:hover:border-white/[0.08] disabled:hover:bg-[#1b1c22] disabled:hover:text-[#80848e]'
            }`}
          >
            {isCompleteAllActive ? (
              <>
                <StopSquareGlyph className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                <span>Stop All</span>
                <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px] text-rose-100 tabular-nums">
                  {completeAllCooldownSeconds !== null
                    ? `${completeAllCooldownSeconds}s`
                    : `${completeAllCompletedCount}/${completeAllTotalCount}`}
                </span>
              </>
            ) : (
              <>
                <QueueLayersGlyph className="h-3.5 w-3.5 shrink-0" />
                <span>Complete All</span>
              </>
            )}
          </button>
        ) : null}

        {showBackToLive && onBackToLive ? (
          <button
            type="button"
            onClick={onBackToLive}
            className="flex h-[34px] cursor-pointer items-center rounded-[8px] border border-white/[0.09] bg-[#1b1c22] px-3 text-[13px] font-medium text-[#dbdee1] transition-[background-color,border-color,color,transform] duration-150 hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white active:scale-[0.98]"
          >
            Back to live
          </button>
        ) : null}

        {canRefresh && onRefresh ? (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? 'Refreshing quests' : 'Refresh quests'}
            title="Fetch latest quests from Discord"
            className="flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border border-white/[0.09] bg-[#1b1c22] px-3 text-[13px] font-medium text-[#dbdee1] transition-[background-color,border-color,color,transform] duration-150 hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white active:scale-[0.98] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshArrowsGlyph
              className={`h-3.5 w-3.5 text-[#949ba4] ${
                isRefreshing ? 'animate-spin text-white motion-reduce:animate-none' : ''
              }`}
            />
            <span>Refresh</span>
          </button>
        ) : null}

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((current) => (current === 'sort' ? null : 'sort'))}
            aria-haspopup="listbox"
            aria-expanded={openMenu === 'sort'}
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
              openMenu === 'sort'
                ? 'border-white/[0.18] bg-[#262831] text-white'
                : 'border-white/[0.09] bg-[#1b1c22] text-[#dbdee1] hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white'
            }`}
          >
            <span>{activeSortLabel}</span>
            <ChevronDownGlyph
              className={`h-3.5 w-3.5 text-[#949ba4] transition-transform duration-150 ${
                openMenu === 'sort' ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {openMenu === 'sort' ? (
            <div
              role="listbox"
              aria-label="Sort quests"
              className="du-popover-in absolute top-10 right-0 z-30 w-44 overflow-hidden rounded-[10px] border border-white/[0.1] bg-[#181920] p-1 shadow-[0_18px_42px_rgba(0,0,0,0.68)]"
            >
              {QUEST_SORT_OPTIONS.map((option) => {
                const selected = option.value === sortBy;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSortChange(option.value);
                      setOpenMenu(null);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                      selected
                        ? 'bg-[#5865f2]/20 text-white'
                        : 'text-[#dbdee1] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span>{option.label}</span>
                    {selected ? <CheckGlyph className="h-3.5 w-3.5 text-[#949cf7]" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((current) => (current === 'filters' ? null : 'filters'))}
            aria-haspopup="dialog"
            aria-expanded={openMenu === 'filters'}
            aria-label={activeFilterCount > 0 ? `Filters (${activeFilterCount} active)` : 'Filters'}
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
              openMenu === 'filters' || activeFilterCount > 0
                ? 'border-[#5865f2]/55 bg-[#242636] text-white'
                : 'border-white/[0.09] bg-[#1b1c22] text-[#dbdee1] hover:border-white/[0.15] hover:bg-[#23252d] hover:text-white'
            }`}
          >
            <FilterSlidersGlyph
              className={`h-3.5 w-3.5 ${
                openMenu === 'filters' || activeFilterCount > 0
                  ? 'text-[#b3b9ff]'
                  : 'text-[#949ba4]'
              }`}
            />
            <span>Filters</span>
            {activeFilterCount > 0 ? (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#5865f2] px-1 text-[10.5px] font-semibold text-white tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          {openMenu === 'filters' ? (
            <div
              role="dialog"
              aria-label="Filter available quests"
              className="du-popover-in absolute top-10 right-0 z-30 w-64 overflow-hidden rounded-[10px] border border-white/[0.1] bg-[#181920] p-3 shadow-[0_18px_42px_rgba(0,0,0,0.68)]"
            >
              <div className="flex items-center justify-between pb-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#949ba4]">
                  Filter Quests
                </p>
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="cursor-pointer text-[11.5px] font-medium text-[#949cf7] transition-colors hover:text-white"
                  >
                    Reset
                  </button>
                ) : null}
              </div>

              <div className="space-y-3 border-t border-white/[0.07] pt-3">
                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#7c808b]">
                    Reward
                  </p>
                  <div className="space-y-1">
                    {QUEST_REWARD_FILTER_OPTIONS.map((option) => {
                      const checked = filters.rewardCategories.includes(option.value);
                      return (
                        <FilterCheckboxRow
                          key={option.value}
                          label={option.label}
                          checked={checked}
                          onToggle={() => onToggleRewardFilter(option.value)}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#7c808b]">
                    Task
                  </p>
                  <div className="space-y-1">
                    {QUEST_TASK_FILTER_OPTIONS.map((option) => {
                      const checked = filters.taskCategories.includes(option.value);
                      return (
                        <FilterCheckboxRow
                          key={option.value}
                          label={option.label}
                          checked={checked}
                          onToggle={() => onToggleTaskFilter(option.value)}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-2.5">
                  <FilterCheckboxRow
                    label="Hide activity quests"
                    checked={Boolean(filters.hideActivityQuests)}
                    onToggle={onToggleHideActivityQuests}
                  />
                </div>

                {hiddenCount > 0 ? (
                  <div className="border-t border-white/[0.07] pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreHidden();
                        setOpenMenu(null);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <span>Restore hidden quests</span>
                      <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] text-[#b5bac1]">
                        {hiddenCount}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

interface FilterCheckboxRowProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

function FilterCheckboxRow({ label, checked, onToggle }: FilterCheckboxRowProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[13px] text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors ${
          checked
            ? 'border-[#5865f2] bg-[#5865f2] text-white'
            : 'border-white/25 bg-transparent text-transparent'
        }`}
      >
        <CheckGlyph className="h-3 w-3" />
      </span>
    </button>
  );
}
