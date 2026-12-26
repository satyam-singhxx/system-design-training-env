export type Sm2Quality = 1 | 3 | 4 | 5;

export interface Sm2CardState {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: string; // ISO-8601 UTC timestamp
  lastReviewedAt: string; // ISO-8601 UTC timestamp
  lastQuality: Sm2Quality;
}

export const SM2_DEFAULT_EASE = 2.5;
export const SM2_MIN_EASE = 1.3;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function createInitialSm2State(now: Date = new Date()): Omit<Sm2CardState, 'lastReviewedAt' | 'lastQuality'> {
  return {
    repetitions: 0,
    intervalDays: 0,
    easeFactor: SM2_DEFAULT_EASE,
    dueAt: now.toISOString(),
  };
}

/**
 * Pure SuperMemo-2 (SM-2) update.
 * Quality scale:
 *   1 = Again (lapse: reset repetitions, interval = 1 day)
 *   3 = Hard  (pass with reduced ease factor)
 *   4 = Good  (standard SM-2 pass)
 *   5 = Easy  (pass with ease boost and 1.3x interval bonus)
 */
export function reviewSm2Card(
  previous: Sm2CardState | undefined,
  quality: Sm2Quality,
  now: Date = new Date()
): Sm2CardState {
  const prevReps = previous?.repetitions ?? 0;
  const prevInterval = previous?.intervalDays ?? 0;
  const prevEase = previous?.easeFactor ?? SM2_DEFAULT_EASE;

  const qDelta = 5 - quality;
  const nextEaseRaw = prevEase + (0.1 - qDelta * (0.08 + qDelta * 0.02));
  const easeFactor = Math.max(SM2_MIN_EASE, Number(nextEaseRaw.toFixed(4)));

  let repetitions: number;
  let intervalDays: number;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions = prevReps + 1;
    if (prevReps === 0) {
      intervalDays = quality === 5 ? 4 : 1;
    } else if (prevReps === 1) {
      intervalDays = quality === 5 ? 8 : quality === 3 ? 4 : 6;
    } else {
      const multiplier = quality === 5 ? easeFactor * 1.3 : quality === 3 ? Math.max(1.2, easeFactor * 0.8) : easeFactor;
      intervalDays = Math.max(1, Math.round(prevInterval * multiplier));
    }
  }

  const dueDate = new Date(now.getTime() + intervalDays * MS_PER_DAY);

  return {
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: dueDate.toISOString(),
    lastReviewedAt: now.toISOString(),
    lastQuality: quality,
  };
}

export function isCardDue(state: Sm2CardState | undefined, now: Date = new Date()): boolean {
  if (!state) return true; // New cards are immediately due
  return Date.parse(state.dueAt) <= now.getTime();
}

export function previewNextIntervals(
  previous: Sm2CardState | undefined,
  now: Date = new Date()
): Record<Sm2Quality, number> {
  return {
    1: reviewSm2Card(previous, 1, now).intervalDays,
    3: reviewSm2Card(previous, 3, now).intervalDays,
    4: reviewSm2Card(previous, 4, now).intervalDays,
    5: reviewSm2Card(previous, 5, now).intervalDays,
  };
}

export function formatIntervalLabel(days: number): string {
  if (days <= 0) return 'now';
  if (days === 1) return '1d';
  if (days < 30) return `${days}d`;
  const months = Math.round((days / 30) * 10) / 10;
  return `${months}mo`;
}

export function getSm2Bucket(state: Sm2CardState | undefined, now: Date = new Date()): 'new' | 'due' | 'learning' | 'mastered' {
  if (!state) return 'new';
  if (isCardDue(state, now)) return 'due';
  if (state.intervalDays >= 21) return 'mastered';
  return 'learning';
}
