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
import { useT } from 'next-i18next/client';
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
import { Tooltip } from '@/components/ui/tooltip';
import type { QuestView } from '@/lib/quest-view-preference';
import { LayoutGrid, List } from 'lucide-react';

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
  view?: QuestView;
  onViewChange?: (view: QuestView) => void;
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
  view = 'grid',
  onViewChange,
}: QuestToolbarProps) {
  const { t } = useT(['quests', 'common']);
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

  const activeSortLabel = t(`toolbar.sortOptions.${sortBy}`, {
    defaultValue: QUEST_SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Newest',
  });
  const activeFilterCount = countActiveQuestFilters(filters);

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#f2f3f5] sm:text-[22px]">
        {t('toolbar.heading')}
      </h1>

      <div ref={controlsRef} className="relative flex flex-wrap items-center gap-2.5">
        <div
          role="radiogroup"
          aria-label={t('toolbar.modeAria')}
          className="relative flex h-[34px] items-center rounded-[9px] bg-[#16171d] p-[3px] ring-1 ring-white/[0.06]"
        >
          {(['local', 'server'] as const).map((mode) => {
            const active = executionMode === mode;
            const isLocal = mode === 'local';
            return (
              <Tooltip
                key={mode}
                content={t(isLocal ? 'toolbar.localModeHint' : 'toolbar.serverModeHint')}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    if (!active) onExecutionModeChange(mode);
                  }}
                  className={`flex h-7 cursor-pointer items-center gap-2 rounded-[7px] px-2.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 ${
                    active
                      ? isLocal
                        ? 'bg-[#14231b] text-[#e7fff0] shadow-[inset_0_0_0_1px_rgba(34,255,115,0.3)]'
                        : 'bg-[#1d2045] text-white shadow-[inset_0_0_0_1px_rgba(88,101,242,0.5)]'
                      : 'text-[#949ba4] hover:text-[#dbdee1]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full transition-colors ${
                      active ? (isLocal ? 'bg-[#22ff73]' : 'bg-[#949cf7]') : 'bg-[#4e5058]'
                    }`}
                  />
                  {t(isLocal ? 'toolbar.localMode' : 'toolbar.serverMode')}
                </button>
              </Tooltip>
            );
          })}
        </div>

        {onToggleCompleteAll ? (
          <button
            type="button"
            onClick={onToggleCompleteAll}
            disabled={
              !isCompleteAllActive &&
              (!canCompleteAll || completeAllTotalCount === 0 || isSingleCompletionActive)
            }
            aria-pressed={isCompleteAllActive}
            aria-label={
              isCompleteAllActive ? t('toolbar.stopCompleteAllAria') : t('toolbar.completeAllAria')
            }
            title={
              isCompleteAllActive
                ? t('toolbar.stopQueueTitle')
                : isSingleCompletionActive
                  ? t('toolbar.waitSingleTitle')
                  : !canCompleteAll
                    ? t('toolbar.connectTokenCompleteAllTitle')
                    : completeAllTotalCount === 0
                      ? t('toolbar.noQuestsCompleteTitle')
                      : t('toolbar.completeAllHintTitle')
            }
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 ${
              isCompleteAllActive
                ? 'bg-rose-500/15 text-rose-100 hover:bg-rose-500/25'
                : 'bg-[#5865f2]/18 text-[#e7e9ff] hover:bg-[#5865f2]/28 hover:text-white disabled:bg-[#1b1c22] disabled:text-[#80848e] disabled:hover:bg-[#1b1c22] disabled:hover:text-[#80848e]'
            }`}
          >
            {isCompleteAllActive ? (
              <>
                <StopSquareGlyph className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                <span>{t('toolbar.stopAll')}</span>
                <span
                  dir="ltr"
                  className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px] text-rose-100 tabular-nums"
                >
                  {completeAllCooldownSeconds !== null
                    ? t('card.durationCompact.seconds', { seconds: completeAllCooldownSeconds })
                    : `${completeAllCompletedCount}/${completeAllTotalCount}`}
                </span>
              </>
            ) : (
              <>
                <QueueLayersGlyph className="h-3.5 w-3.5 shrink-0" />
                <span>{t('toolbar.completeAll')}</span>
              </>
            )}
          </button>
        ) : null}

        {showBackToLive && onBackToLive ? (
          <button
            type="button"
            onClick={onBackToLive}
            className="flex h-[34px] cursor-pointer items-center rounded-[8px] bg-[#1b1c22] px-3 text-[13px] font-medium text-[#dbdee1] transition-[background-color,border-color,color,transform] duration-150 hover:bg-[#23252d] hover:text-white active:scale-[0.98]"
          >
            {t('toolbar.backToLive')}
          </button>
        ) : null}

        {canRefresh && onRefresh ? (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? t('toolbar.refreshingAria') : t('toolbar.refreshAria')}
            title={t('toolbar.refreshTitle')}
            className="flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] bg-[#1b1c22] px-3 text-[13px] font-medium text-[#dbdee1] transition-[background-color,border-color,color,transform] duration-150 hover:bg-[#23252d] hover:text-white active:scale-[0.98] disabled:cursor-wait disabled:opacity-65"
          >
            <RefreshArrowsGlyph
              className={`h-3.5 w-3.5 text-[#949ba4] ${
                isRefreshing ? 'animate-spin text-white motion-reduce:animate-none' : ''
              }`}
            />
            <span>{t('toolbar.refresh')}</span>
          </button>
        ) : null}

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((current) => (current === 'sort' ? null : 'sort'))}
            aria-haspopup="listbox"
            aria-expanded={openMenu === 'sort'}
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
              openMenu === 'sort'
                ? 'bg-[#262831] text-white'
                : 'bg-[#1b1c22] text-[#dbdee1] hover:bg-[#23252d] hover:text-white'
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
              aria-label={t('toolbar.sortQuestsAria')}
              className="du-popover-in absolute top-10 end-0 z-30 w-44 overflow-hidden rounded-[10px] bg-[#181920] p-1 shadow-[0_18px_42px_rgba(0,0,0,0.68)]"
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
                    className={`flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 py-2 text-start text-[13px] font-medium transition-colors ${
                      selected
                        ? 'bg-[#5865f2]/20 text-white'
                        : 'text-[#dbdee1] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span>
                      {t(`toolbar.sortOptions.${option.value}`, { defaultValue: option.label })}
                    </span>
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
            aria-label={
              activeFilterCount > 0
                ? t('toolbar.filtersActiveAria', { count: activeFilterCount })
                : t('toolbar.filters')
            }
            className={`flex h-[34px] cursor-pointer items-center gap-2 rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
              openMenu === 'filters' || activeFilterCount > 0
                ? 'bg-[#242636] text-white'
                : 'bg-[#1b1c22] text-[#dbdee1] hover:bg-[#23252d] hover:text-white'
            }`}
          >
            <FilterSlidersGlyph
              className={`h-3.5 w-3.5 ${
                openMenu === 'filters' || activeFilterCount > 0
                  ? 'text-[#b3b9ff]'
                  : 'text-[#949ba4]'
              }`}
            />
            <span>{t('toolbar.filters')}</span>
            {activeFilterCount > 0 ? (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#5865f2] px-1 text-[10.5px] font-semibold text-white tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          {openMenu === 'filters' ? (
            <div
              role="dialog"
              aria-label={t('toolbar.filterQuestsAria')}
              className="du-popover-in absolute top-10 end-0 z-30 w-64 overflow-hidden rounded-[10px] bg-[#181920] p-3 shadow-[0_18px_42px_rgba(0,0,0,0.68)]"
            >
              <div className="flex items-center justify-between pb-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#949ba4]">
                  {t('toolbar.filterQuestsHeading')}
                </p>
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="cursor-pointer text-[11.5px] font-medium text-[#949cf7] transition-colors hover:text-white"
                  >
                    {t('actions.reset', { ns: 'common' })}
                  </button>
                ) : null}
              </div>

              <div className="space-y-3 pt-3">
                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#7c808b]">
                    {t('toolbar.reward')}
                  </p>
                  <div className="space-y-1">
                    {QUEST_REWARD_FILTER_OPTIONS.map((option) => {
                      const checked = filters.rewardCategories.includes(option.value);
                      return (
                        <FilterCheckboxRow
                          key={option.value}
                          label={t(`toolbar.rewardOptions.${option.value}`, {
                            defaultValue: option.label,
                          })}
                          checked={checked}
                          onToggle={() => onToggleRewardFilter(option.value)}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#7c808b]">
                    {t('toolbar.task')}
                  </p>
                  <div className="space-y-1">
                    {QUEST_TASK_FILTER_OPTIONS.map((option) => {
                      const checked = filters.taskCategories.includes(option.value);
                      return (
                        <FilterCheckboxRow
                          key={option.value}
                          label={t(`toolbar.taskOptions.${option.value}`, {
                            defaultValue: option.label,
                          })}
                          checked={checked}
                          onToggle={() => onToggleTaskFilter(option.value)}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2.5">
                  <FilterCheckboxRow
                    label={t('toolbar.hideActivityQuests')}
                    checked={Boolean(filters.hideActivityQuests)}
                    onToggle={onToggleHideActivityQuests}
                  />
                </div>

                {hiddenCount > 0 ? (
                  <div className="pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreHidden();
                        setOpenMenu(null);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <span>{t('toolbar.restoreHidden')}</span>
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

        {onViewChange ? (
          <div
            role="radiogroup"
            aria-label={t('toolbar.viewAria')}
            className="flex h-[34px] items-center rounded-[9px] bg-[#16171d] p-[3px] ring-1 ring-white/[0.06]"
          >
            {(['grid', 'list'] as const).map((option) => {
              const active = view === option;
              const Icon = option === 'grid' ? LayoutGrid : List;
              return (
                <Tooltip
                  key={option}
                  align="end"
                  content={t(option === 'grid' ? 'toolbar.gridViewHint' : 'toolbar.listViewHint')}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={t(option === 'grid' ? 'toolbar.gridView' : 'toolbar.listView')}
                    onClick={() => onViewChange(option)}
                    className={`flex size-7 cursor-pointer items-center justify-center rounded-[7px] transition-colors duration-150 ${
                      active ? 'bg-[#24252e] text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" />
                  </button>
                </Tooltip>
              );
            })}
          </div>
        ) : null}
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
      className="flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 text-start text-[13px] text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 items-center justify-center rounded-[4px] transition-colors ${
          checked ? 'bg-[#5865f2] text-white' : 'bg-white/[0.12] text-transparent'
        }`}
      >
        <CheckGlyph className="h-3 w-3" />
      </span>
    </button>
  );
}
