import { describe, expect, it } from 'vitest';
import {
  advanceSimulatedQuestProgress,
  computeSimulatedProgressPercent,
  createSimulatedQuestProgress,
  getSimulatedProgressCeiling,
  reconcileSimulatedQuestProgress,
} from '@/lib/quest-simulated-progress';

describe('quest-simulated-progress', () => {
  it('initializes from real Discord progress and clamps out-of-range inputs', () => {
    const playQuest = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 900,
      nowMs: 1_000,
    });
    expect(playQuest).toEqual({
      realSeconds: 0,
      targetSeconds: 900,
      anchorSeconds: 0,
      anchorAtMs: 1_000,
      displayedSeconds: 0,
      displayedPercent: 0,
    });

    const partialQuest = createSimulatedQuestProgress({
      realSeconds: 300,
      targetSeconds: 900,
      nowMs: 5_000,
    });
    expect(partialQuest.displayedSeconds).toBe(300);
    expect(partialQuest.displayedPercent).toBe(33);

    const invalidInputs = createSimulatedQuestProgress({
      realSeconds: -50,
      targetSeconds: Number.NaN,
      nowMs: 1_000,
    });
    expect(invalidInputs.realSeconds).toBe(0);
    expect(invalidInputs.targetSeconds).toBe(0);
    expect(invalidInputs.displayedPercent).toBe(0);
  });

  it('advances every second for both play quests and watch video quests', () => {
    const playEntry = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 900,
      nowMs: 10_000,
    });

    // Sub-second elapsed time preserves object reference.
    expect(advanceSimulatedQuestProgress(playEntry, 10_500)).toBe(playEntry);

    const after1s = advanceSimulatedQuestProgress(playEntry, 11_000);
    expect(after1s.displayedSeconds).toBe(1);
    expect(after1s.displayedPercent).toBe(0);

    const after9s = advanceSimulatedQuestProgress(after1s, 19_000);
    expect(after9s.displayedSeconds).toBe(9);
    expect(after9s.displayedPercent).toBe(1);

    const videoEntry = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 30,
      nowMs: 20_000,
    });

    const videoAfter1s = advanceSimulatedQuestProgress(videoEntry, 21_000);
    expect(videoAfter1s.displayedSeconds).toBe(1);
    expect(videoAfter1s.displayedPercent).toBe(3);

    const videoAfter15s = advanceSimulatedQuestProgress(videoAfter1s, 35_000);
    expect(videoAfter15s.displayedSeconds).toBe(15);
    expect(videoAfter15s.displayedPercent).toBe(50);
  });

  it('holds 1 second short of the target and caps percentage at 99% until real progress reaches target', () => {
    expect(getSimulatedProgressCeiling(900, 0)).toBe(899);
    expect(getSimulatedProgressCeiling(30, 0)).toBe(29);
    expect(getSimulatedProgressCeiling(900, 900)).toBe(900);

    // 899 / 900 rounds to 100%, so simulated percent must cap at 99%.
    expect(computeSimulatedProgressPercent(899, 900, 0)).toBe(99);
    expect(computeSimulatedProgressPercent(900, 900, 900)).toBe(100);

    const entry = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 900,
      nowMs: 0,
    });

    const atCeiling = advanceSimulatedQuestProgress(entry, 950_000);
    expect(atCeiling.displayedSeconds).toBe(899);
    expect(atCeiling.displayedPercent).toBe(99);

    // Further ticks stay referentially identical once capped.
    expect(advanceSimulatedQuestProgress(atCeiling, 1_000_000)).toBe(atCeiling);
  });

  it('keeps simulated progress and timer cadence intact when real progress equals fake progress', () => {
    const start = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 900,
      nowMs: 1_000,
    });

    // 30.4 seconds elapsed -> displayedSeconds is 30.
    const reconciled = reconcileSimulatedQuestProgress(start, 30, 31_400);
    expect(reconciled.realSeconds).toBe(30);
    expect(reconciled.displayedSeconds).toBe(30);
    // Anchor and start timestamp are preserved so the 1s cadence does not stutter.
    expect(reconciled.anchorSeconds).toBe(0);
    expect(reconciled.anchorAtMs).toBe(1_000);

    // 600ms later (at 32_000ms), it ticks smoothly to 31s.
    const nextTick = advanceSimulatedQuestProgress(reconciled, 32_000);
    expect(nextTick.displayedSeconds).toBe(31);
  });

  it('syncs simulated progress back down when fake progress is beyond real Discord progress', () => {
    const start = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 900,
      nowMs: 1_000,
    });

    // 35 seconds elapsed locally, but Discord only credited 28 seconds.
    const reconciled = reconcileSimulatedQuestProgress(start, 28, 36_000);
    expect(reconciled.realSeconds).toBe(28);
    expect(reconciled.displayedSeconds).toBe(28);
    expect(reconciled.anchorSeconds).toBe(28);
    expect(reconciled.anchorAtMs).toBe(36_000);
    expect(reconciled.displayedPercent).toBe(3);

    // Continues ticking cleanly forward from synced real progress.
    const afterTwoSeconds = advanceSimulatedQuestProgress(reconciled, 38_000);
    expect(afterTwoSeconds.displayedSeconds).toBe(30);
  });

  it('syncs simulated progress up when real Discord progress is ahead of fake progress', () => {
    const start = createSimulatedQuestProgress({
      realSeconds: 0,
      targetSeconds: 30,
      nowMs: 1_000,
    });

    // 1 second elapsed locally, Discord accepted a 7s video lookahead step.
    const reconciled = reconcileSimulatedQuestProgress(start, 7, 2_000);
    expect(reconciled.realSeconds).toBe(7);
    expect(reconciled.displayedSeconds).toBe(7);
    expect(reconciled.anchorSeconds).toBe(7);
    expect(reconciled.anchorAtMs).toBe(2_000);
    expect(reconciled.displayedPercent).toBe(23);

    // Continues ticking every second from 7s.
    expect(advanceSimulatedQuestProgress(reconciled, 3_000).displayedSeconds).toBe(8);
    expect(advanceSimulatedQuestProgress(reconciled, 5_000).displayedSeconds).toBe(10);
  });
});
