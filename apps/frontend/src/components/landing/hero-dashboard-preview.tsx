'use client';

import Image from 'next/image';
import { useT } from 'next-i18next/client';
import { DASHBOARD_NAV_GROUPS } from '@/components/dashboard/navigation';
import { QuestCard } from '@/components/dashboard/quests/quest-card';
import { STATIC_NORMALIZED_QUESTS } from '@/components/dashboard/quests/static-quests';
import { useQuestTicker, withProgress } from '@/lib/use-quest-ticker';

const PREVIEW_QUEST = withProgress(
  STATIC_NORMALIZED_QUESTS.find((item) => item.taskTargetSeconds > 0) ?? null,
  0.62,
);

function noop() {}

export function HeroDashboardPreview() {
  const { t } = useT(['dashboard', 'common']);
  const { progress, done } = useQuestTicker(PREVIEW_QUEST);

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="hidden flex-col bg-[#121318] sm:flex">
        <div className="flex h-[60px] shrink-0 items-center gap-2.5 px-4">
          <Image
            src="/discord-utils-icon.png"
            alt=""
            width={30}
            height={30}
            className="size-[30px]"
          />
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold leading-tight tracking-[-0.025em] text-white">
              {t('brand.slug', { ns: 'common' })}
            </span>
            <span className="block truncate text-[10.5px] leading-tight text-[#787384]">
              {t('brand.personalWorkspace', { ns: 'common' })}
            </span>
          </span>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-hidden px-2.5 pt-1">
          {DASHBOARD_NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <p className="flex h-6 items-center px-2.5 text-[10px] font-medium tracking-[0.09em] text-[#666272] uppercase">
                {t(`groups.${group.id}`, { defaultValue: group.label })}
              </p>
              <ul className="space-y-0.5">
                {group.items.slice(0, 4).map((item) => {
                  const Icon = item.icon;
                  const active = item.id === 'quests';
                  return (
                    <li
                      key={item.id}
                      className={`flex h-8 items-center gap-2.5 rounded-[9px] px-2.5 text-[12.5px] font-medium ${
                        active ? 'bg-[#24252e] text-white' : 'text-[#aba6b8]'
                      }`}
                    >
                      <Icon
                        className={`size-4 shrink-0 ${active ? 'text-white' : 'text-[#757082]'}`}
                      />
                      <span className="truncate">
                        {t(`navItems.${item.id}.label`, { defaultValue: item.label })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0 overflow-hidden bg-[#16171d] px-5 pt-5">
        <p className="text-[19px] font-medium tracking-[-0.03em] text-white">
          {t('navItems.quests.label')}
        </p>
        <div className="pointer-events-none mt-4 w-full max-w-[22rem] select-none">
          {PREVIEW_QUEST ? (
            <QuestCard
              quest={PREVIEW_QUEST}
              progressState={done ? 'completed' : 'in_progress'}
              isCompleting={!done}
              simulatedProgress={progress}
              onPrimaryAction={noop}
              onSecondaryAction={noop}
              onOpenPreview={noop}
              onCopyQuestId={noop}
              onHideQuest={noop}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
