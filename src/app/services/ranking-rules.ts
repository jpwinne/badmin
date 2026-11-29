import { DoublePair, MixedPair } from '../models/match-state.model';
import { TeamPlayer } from '../models/player.model';
import { Message, msg } from '../i18n/message';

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
export function validateContiguousFill(filled: boolean[]): Message[] {
  const errors: Message[] = [];
  let seenEmpty = false;
  filled.forEach((isFilled, i) => {
    if (!isFilled) {
      seenEmpty = true;
    } else if (seenEmpty) {
      errors.push(msg('rules.gap', { slot: i + 1 }));
    }
  });
  return errors;
}

/** Compares two numeric sort keys lexicographically (sum first, then best individual rank). */
export function compareRankKeys(a: number[], b: number[]): number {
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
export function validateAscendingOrder(entries: { label: string; key: number[] }[]): Message[] {
  const errors: Message[] = [];
  for (let i = 0; i < entries.length - 1; i++) {
    if (compareRankKeys(entries[i].key, entries[i + 1].key) > 0) {
      errors.push(msg('rules.order', { better: entries[i].label, worse: entries[i + 1].label }));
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
): Message[] {
  const errors: Message[] = [];
  countUsage(ids).forEach((count, id) => {
    if (count > max) {
      errors.push(msg('rules.usage', { name: nameOf(id), count, max }));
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

/**
 * S3.4 "Fix order": takes the currently filled double pairs (ignoring their
 * current slot), sorts them best-to-worst, and reassigns them starting from
 * slot 1. This also resolves any gap (non-contiguous fill) error.
 */
export function fixDoublesOrder(players: TeamPlayer[], pairs: DoublePair[]): DoublePair[] {
  const sorted = pairs
    .filter(isPairFilled)
    .sort((a, b) => compareRankKeys(doubleRankingKey(players, a)!, doubleRankingKey(players, b)!));
  const result: DoublePair[] = pairs.map(() => ({ player1Id: null, player2Id: null }));
  sorted.forEach((pair, i) => (result[i] = pair));
  return result;
}

/** S3.4 "Fix order" for the single-player slots, see {@link fixDoublesOrder}. */
export function fixSinglesOrder(
  players: TeamPlayer[],
  slots: (string | null)[],
): (string | null)[] {
  const sorted = slots
    .filter((id): id is string => !!id)
    .sort((a, b) => compareRankKeys(singleRankingKey(players, a)!, singleRankingKey(players, b)!));
  const result: (string | null)[] = slots.map(() => null);
  sorted.forEach((id, i) => (result[i] = id));
  return result;
}

/** S3.4 "Fix order" for the mixed double pairs, see {@link fixDoublesOrder}. */
export function fixMixedDoublesOrder(players: TeamPlayer[], pairs: MixedPair[]): MixedPair[] {
  const sorted = pairs
    .filter(isMixedPairFilled)
    .sort((a, b) => compareRankKeys(mixedRankingKey(players, a)!, mixedRankingKey(players, b)!));
  const result: MixedPair[] = pairs.map(() => ({ maleId: null, femaleId: null }));
  sorted.forEach((pair, i) => (result[i] = pair));
  return result;
}

/** Used for every player dropdown (S3 setup and S8.3.2.1 replacers). */
/** Best (lowest) ranking first; equal rankings alphabetically, ignoring case. */
export function sortByRankThenName(
  players: TeamPlayer[],
  field: 'singleRanking' | 'doubleRanking' | 'mixedRanking',
): TeamPlayer[] {
  return [...players].sort(
    (a, b) =>
      (a[field] ?? Number.MAX_SAFE_INTEGER) - (b[field] ?? Number.MAX_SAFE_INTEGER) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}
