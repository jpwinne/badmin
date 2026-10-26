import { DoublePair, MixedPair } from '../models/match-state.model';
import { TeamPlayer } from '../models/player.model';

/**
 * How many slots must be filled given the available player count (S3.1.1 / S3.1.2).
 * `minPlayersPerSlot` is 2 for doubles (need a pair) and 1 for singles/mixed-double-half.
 * Each player may play at most twice in doubles / once in singles, so with N
 * players at most N slots are achievable (capped at the number of slots that exist).
 */
export function mandatorySlotCount(
  playerCount: number,
  maxSlots: number,
  minPlayersPerSlot = 1,
): number {
  if (playerCount < minPlayersPerSlot) {
    return 0;
  }
  return Math.min(playerCount, maxSlots);
}

/** Slots must be filled from top to bottom, without leaving a gap before a filled slot (S3.1.1). */
export function validateContiguousFill(filled: boolean[]): string[] {
  const errors: string[] = [];
  let seenEmpty = false;
  filled.forEach((isFilled, i) => {
    if (!isFilled) {
      seenEmpty = true;
    } else if (seenEmpty) {
      errors.push(
        `Slot ${i + 1} is filled while an earlier slot is still empty; fill slots in order.`,
      );
    }
  });
  return errors;
}

/** Compares two numeric sort keys lexicographically (sum first, then best individual rank). */
function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return 0;
}

/**
 * Validates that filled slots are ordered best-to-worst by ascending sort key
 * (S3.1.1 / S3.1.2: lowest ranking sum first, ties broken by best individual rank).
 */
export function validateAscendingOrder(entries: { label: string; key: number[] }[]): string[] {
  const errors: string[] = [];
  for (let i = 0; i < entries.length - 1; i++) {
    if (compareKeys(entries[i].key, entries[i + 1].key) > 0) {
      errors.push(
        `${entries[i].label} must be ranked equal to or better than ${entries[i + 1].label}.`,
      );
    }
  }
  return errors;
}

/** Counts how often each player id occurs among the given (possibly null) ids. */
export function countUsage(ids: (string | null | undefined)[]): Map<string, number> {
  const usage = new Map<string, number>();
  for (const id of ids) {
    if (!id) {
      continue;
    }
    usage.set(id, (usage.get(id) ?? 0) + 1);
  }
  return usage;
}

/** Reports players that are used more often than allowed in a category (S3.1.1 / S3.1.2). */
export function validateUsageLimit(
  ids: (string | null | undefined)[],
  max: number,
  nameOf: (id: string) => string,
): string[] {
  const errors: string[] = [];
  countUsage(ids).forEach((count, id) => {
    if (count > max) {
      errors.push(`${nameOf(id)} is selected ${count} times, but may play at most ${max}.`);
    }
  });
  return errors;
}

export function doubleRankingKey(players: TeamPlayer[], pair: DoublePair): number[] | null {
  const p1 = players.find((p) => p.id === pair.player1Id);
  const p2 = players.find((p) => p.id === pair.player2Id);
  if (!p1 || !p2 || p1.doubleRanking == null || p2.doubleRanking == null) {
    return null;
  }
  const sum = p1.doubleRanking + p2.doubleRanking;
  const best = Math.min(p1.doubleRanking, p2.doubleRanking);
  return [sum, best];
}

export function singleRankingKey(players: TeamPlayer[], playerId: string | null): number[] | null {
  const p = players.find((pl) => pl.id === playerId);
  if (!p || p.singleRanking == null) {
    return null;
  }
  return [p.singleRanking];
}

export function mixedRankingKey(players: TeamPlayer[], pair: MixedPair): number[] | null {
  const male = players.find((p) => p.id === pair.maleId);
  const female = players.find((p) => p.id === pair.femaleId);
  if (!male || !female || male.mixedRanking == null || female.mixedRanking == null) {
    return null;
  }
  const sum = male.mixedRanking + female.mixedRanking;
  const best = Math.min(male.mixedRanking, female.mixedRanking);
  return [sum, best];
}

export function isPairFilled(pair: DoublePair): boolean {
  return !!pair.player1Id && !!pair.player2Id;
}

export function isMixedPairFilled(pair: MixedPair): boolean {
  return !!pair.maleId && !!pair.femaleId;
}
