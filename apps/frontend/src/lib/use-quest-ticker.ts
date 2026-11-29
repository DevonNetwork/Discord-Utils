'use client';

import { useEffect, useState } from 'react';
import type { NormalizedQuest } from '@discord-utils/shared';
import type { SimulatedQuestProgressEntry } from '@/lib/quest-simulated-progress';

const COMPLETED_HOLD_SECONDS = 4;

export function withProgress(quest: NormalizedQuest | null, ratio: number): NormalizedQuest | null {
  if (!quest) return null;
  const progressSeconds = Math.round(quest.taskTargetSeconds * ratio);
  return { ...quest, progressSeconds, progressPercent: Math.round(ratio * 100) };
}

export function useQuestTicker(quest: NormalizedQuest | null) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!quest) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [quest]);

  if (!quest || quest.taskTargetSeconds <= 0) return { progress: null, done: false };
  const remaining = Math.max(1, quest.taskTargetSeconds - quest.progressSeconds);
  const position = elapsed % (remaining + COMPLETED_HOLD_SECONDS);
  const done = position >= remaining;
  const seconds = done ? quest.taskTargetSeconds : quest.progressSeconds + position;
  const progress: SimulatedQuestProgressEntry = {
    realSeconds: quest.progressSeconds,
    targetSeconds: quest.taskTargetSeconds,
    anchorSeconds: quest.progressSeconds,
    anchorAtMs: 0,
    displayedSeconds: seconds,
    displayedPercent: Math.min(99, Math.floor((seconds / quest.taskTargetSeconds) * 100)),
  };
  return { progress, done };
}
