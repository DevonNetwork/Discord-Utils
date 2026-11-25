export const SIMULATED_PROGRESS_TICK_MS = 1_000;

const PROGRESS_EQUALITY_EPSILON = 1e-3;

export interface SimulatedQuestProgressEntry {
  /** Last confirmed real progress from Discord, in seconds. */
  readonly realSeconds: number;
  /** Target duration of the quest task, in seconds. */
  readonly targetSeconds: number;
  /** Baseline progress value (seconds) that the local 1s timer counts up from. */
  readonly anchorSeconds: number;
  /** Timestamp (ms) when `anchorSeconds` was recorded. */
  readonly anchorAtMs: number;
  /** Current locally simulated progress (seconds) shown in the UI. */
  readonly displayedSeconds: number;
  /** Current displayed percentage (capped at 99% until real progress reaches target). */
  readonly displayedPercent: number;
}

function sanitizeTargetSeconds(targetSeconds: number): number {
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0) {
    return 0;
  }
  return targetSeconds;
}

function clampProgressSeconds(seconds: number, targetSeconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0 || targetSeconds <= 0) {
    return 0;
  }
  return Math.min(targetSeconds, seconds);
}

/**
 * Computes the maximum seconds local simulated progress may advance to before
 * Discord confirms actual completion. Holding 1 second short of the target
 * prevents showing `15m / 15m` while the completion request is still in flight.
 */
export function getSimulatedProgressCeiling(targetSeconds: number, realSeconds: number): number {
  const safeTarget = sanitizeTargetSeconds(targetSeconds);
  if (safeTarget <= 0) {
    return 0;
  }
  const safeReal = clampProgressSeconds(realSeconds, safeTarget);
  if (safeReal >= safeTarget) {
    return safeTarget;
  }
  return Math.max(safeReal, Math.max(0, safeTarget - 1));
}

/**
 * Computes the displayed progress percentage. While Discord has not confirmed
 * reaching the target, caps simulated display at 99% so rounding (e.g. 899/900)
 * does not prematurely show 100%.
 */
export function computeSimulatedProgressPercent(
  displayedSeconds: number,
  targetSeconds: number,
  realSeconds: number,
): number {
  const safeTarget = sanitizeTargetSeconds(targetSeconds);
  if (safeTarget <= 0) {
    return 0;
  }
  const safeReal = clampProgressSeconds(realSeconds, safeTarget);
  if (safeReal >= safeTarget) {
    return 100;
  }
  const safeDisplayed = clampProgressSeconds(displayedSeconds, safeTarget);
  const rounded = Math.min(100, Math.max(0, Math.round((safeDisplayed / safeTarget) * 100)));
  return Math.min(99, rounded);
}

/**
 * Creates an initial local-only simulated progress tracker anchored at the
 * quest's current real Discord progress.
 */
export function createSimulatedQuestProgress(params: {
  realSeconds: number;
  targetSeconds: number;
  nowMs?: number;
}): SimulatedQuestProgressEntry {
  const nowMs = params.nowMs ?? Date.now();
  const targetSeconds = sanitizeTargetSeconds(params.targetSeconds);
  const realSeconds = clampProgressSeconds(params.realSeconds, targetSeconds);

  return {
    realSeconds,
    targetSeconds,
    anchorSeconds: realSeconds,
    anchorAtMs: nowMs,
    displayedSeconds: realSeconds,
    displayedPercent: computeSimulatedProgressPercent(realSeconds, targetSeconds, realSeconds),
  };
}

/**
 * Advances a simulated progress entry by 1 second per elapsed wall-clock second,
 * clamped to the pre-completion ceiling. Returns the original reference when no
 * visible value changed so store snapshots avoid redundant renders.
 */
export function advanceSimulatedQuestProgress(
  entry: SimulatedQuestProgressEntry,
  nowMs: number = Date.now(),
): SimulatedQuestProgressEntry {
  if (entry.targetSeconds <= 0) {
    return entry;
  }

  const elapsedSeconds = Math.max(0, Math.floor((nowMs - entry.anchorAtMs) / 1_000));
  const ceiling = getSimulatedProgressCeiling(entry.targetSeconds, entry.realSeconds);
  const nextDisplayed = Math.min(ceiling, entry.anchorSeconds + elapsedSeconds);
  const nextPercent = computeSimulatedProgressPercent(
    nextDisplayed,
    entry.targetSeconds,
    entry.realSeconds,
  );

  if (
    Math.abs(nextDisplayed - entry.displayedSeconds) < PROGRESS_EQUALITY_EPSILON &&
    nextPercent === entry.displayedPercent
  ) {
    return entry;
  }

  return {
    ...entry,
    displayedSeconds: nextDisplayed,
    displayedPercent: nextPercent,
  };
}

/**
 * Reconciles local simulated progress against a real progress update from Discord:
 * - If simulated progress equals real progress, keeps the simulated state and
 *   timer phase intact while recording the confirmed `realSeconds`.
 * - If simulated progress is ahead of (beyond) real progress, pulls it back to
 *   match Discord's real progress and re-anchors the timer.
 * - If simulated progress is behind real progress (for example after an initial
 *   video lookahead step or manual refresh), syncs it up to match real progress.
 */
export function reconcileSimulatedQuestProgress(
  entry: SimulatedQuestProgressEntry,
  nextRealSeconds: number,
  nowMs: number = Date.now(),
  nextTargetSeconds?: number,
): SimulatedQuestProgressEntry {
  const targetSeconds =
    nextTargetSeconds !== undefined && sanitizeTargetSeconds(nextTargetSeconds) > 0
      ? sanitizeTargetSeconds(nextTargetSeconds)
      : entry.targetSeconds;
  const sanitizedReal = clampProgressSeconds(nextRealSeconds, targetSeconds);

  const baseline: SimulatedQuestProgressEntry =
    targetSeconds === entry.targetSeconds ? entry : { ...entry, targetSeconds };
  const current = advanceSimulatedQuestProgress(baseline, nowMs);

  const isEqualToReal =
    Math.abs(current.displayedSeconds - sanitizedReal) < PROGRESS_EQUALITY_EPSILON;
  if (isEqualToReal) {
    const nextPercent = computeSimulatedProgressPercent(
      current.displayedSeconds,
      targetSeconds,
      sanitizedReal,
    );
    if (
      Math.abs(entry.realSeconds - sanitizedReal) < PROGRESS_EQUALITY_EPSILON &&
      entry.targetSeconds === targetSeconds &&
      Math.abs(entry.displayedSeconds - current.displayedSeconds) < PROGRESS_EQUALITY_EPSILON &&
      entry.displayedPercent === nextPercent
    ) {
      return entry;
    }
    return {
      ...current,
      realSeconds: sanitizedReal,
      displayedPercent: nextPercent,
    };
  }

  // Simulated progress is either beyond real progress (must sync back to real)
  // or behind real progress (sync up to real), and re-anchor at `nowMs`.
  return {
    realSeconds: sanitizedReal,
    targetSeconds,
    anchorSeconds: sanitizedReal,
    anchorAtMs: nowMs,
    displayedSeconds: sanitizedReal,
    displayedPercent: computeSimulatedProgressPercent(sanitizedReal, targetSeconds, sanitizedReal),
  };
}
