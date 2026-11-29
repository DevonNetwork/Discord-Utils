'use client';

import type { NormalizedQuest } from '@discord-utils/shared';
import { QuestCard } from '@/components/dashboard/quests/quest-card';
import { STATIC_NORMALIZED_QUESTS } from '@/components/dashboard/quests/static-quests';
import { StaticPreview } from '@/components/landing/static-preview';
import { useQuestTicker, withProgress } from '@/lib/use-quest-ticker';
import { Stagger, StaggerItem } from '@/components/landing/motion';

const TIMED = STATIC_NORMALIZED_QUESTS.filter((quest) => quest.taskTargetSeconds > 0);
const [COMPLETED, RUNNING_BASE, QUEUED] = [
  TIMED[1] ?? STATIC_NORMALIZED_QUESTS[0],
  TIMED[4] ?? TIMED[0],
  TIMED[2] ?? STATIC_NORMALIZED_QUESTS[2],
];
const RUNNING = withProgress(RUNNING_BASE ?? null, 0.4);

function noop() {}

function Card(props: {
  quest: NormalizedQuest;
  state: 'available' | 'in_progress' | 'completed';
  completing?: boolean;
  progress?: ReturnType<typeof useQuestTicker>['progress'];
  queuePosition?: number | null;
}) {
  return (
    <QuestCard
      quest={props.quest}
      progressState={props.state}
      isCompleting={props.completing ?? false}
      simulatedProgress={props.progress ?? null}
      queuePosition={props.queuePosition ?? null}
      isBatchActive
      onPrimaryAction={noop}
      onSecondaryAction={noop}
      onOpenPreview={noop}
      onCopyQuestId={noop}
      onHideQuest={noop}
    />
  );
}

export function QuestsPreview() {
  const { progress, done } = useQuestTicker(RUNNING);

  return (
    <StaticPreview className="pointer-events-none">
      <Stagger gap={0.12} className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {COMPLETED ? (
          <StaggerItem lift>
            <Card quest={COMPLETED} state="completed" />
          </StaggerItem>
        ) : null}
        {RUNNING ? (
          <StaggerItem lift>
            <Card
              quest={RUNNING}
              state={done ? 'completed' : 'in_progress'}
              completing={!done}
              progress={progress}
            />
          </StaggerItem>
        ) : null}
        {QUEUED ? (
          <StaggerItem lift>
            <Card quest={QUEUED} state="available" queuePosition={1} />
          </StaggerItem>
        ) : null}
      </Stagger>
    </StaticPreview>
  );
}
