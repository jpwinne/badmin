import { DoublePair, TeamMatchSetup } from '../models/match-state.model';
import { CompetitionType } from '../models/player.model';
import { isPairFilled } from './ranking-rules';
import { Message, msg } from '../i18n/message';

type DoublesCategory = 'menDoubles' | 'womenDoubles';

/** Result of checking (and, when needed, auto-fixing) S6.1 identical-match conflicts. */
export interface MatchVerificationResult {
  hasConflict: boolean;
  category: DoublesCategory | null;
  categoryPrefix: string;
  /** Which original matches clashed (S6.1), as translatable messages. */
  conflictDescriptions: Message[];
  /** The corrected away-team pairs for `category`, or null if there was nothing to fix. */
  correctedAwayPairs: DoublePair[] | null;
  /** Explanation of the swap(s) performed, shown on S6.2, as translatable messages. */
  fixExplanations: Message[];
}

const NO_CONFLICT: MatchVerificationResult = {
  hasConflict: false,
  category: null,
  categoryPrefix: '',
  conflictDescriptions: [],
  correctedAwayPairs: null,
  fixExplanations: [],
};

/**
 * S6.1: only doubles categories with 4 slots (a pure men's or women's
 * competition) can produce two identical matches; singles and mixed doubles
 * never clash since mixed only has a single slot per gender.
 */
export function verifyMatchSetup(
  homeSetup: TeamMatchSetup,
  awaySetup: TeamMatchSetup,
  competitionType: CompetitionType | null,
): MatchVerificationResult {
  if (competitionType === 'men') {
    return verifyCategory('menDoubles', 'HD', homeSetup, awaySetup);
  }
  if (competitionType === 'women') {
    return verifyCategory('womenDoubles', 'DD', homeSetup, awaySetup);
  }
  return NO_CONFLICT;
}

/**
 * S6.2: the away setup that will actually be played, i.e. with the S6.1
 * identical-match correction applied (unchanged when there is no conflict).
 */
export function correctedAwaySetup(
  homeSetup: TeamMatchSetup,
  awaySetup: TeamMatchSetup,
  competitionType: CompetitionType | null,
): TeamMatchSetup {
  const result = verifyMatchSetup(homeSetup, awaySetup, competitionType);
  if (!result.hasConflict || !result.category || !result.correctedAwayPairs) {
    return awaySetup;
  }
  return { ...awaySetup, [result.category]: result.correctedAwayPairs };
}

function verifyCategory(
  category: DoublesCategory,
  prefix: string,
  homeSetup: TeamMatchSetup,
  awaySetup: TeamMatchSetup,
): MatchVerificationResult {
  const homePairs = homeSetup[category];
  const originalAwayPairs = awaySetup[category];
  const conflictDescriptions = describeDuplicates(homePairs, originalAwayPairs, prefix);
  if (conflictDescriptions.length === 0) {
    return NO_CONFLICT;
  }
  const { awayPairs, explanations } = resolveDuplicates(homePairs, originalAwayPairs, prefix);
  return {
    hasConflict: true,
    category,
    categoryPrefix: prefix,
    conflictDescriptions,
    correctedAwayPairs: awayPairs,
    fixExplanations: explanations,
  };
}

/** Lists every slot that repeats an earlier identical match-up (S6.1). */
function describeDuplicates(
  homePairs: DoublePair[],
  awayPairs: DoublePair[],
  prefix: string,
): Message[] {
  const seen = new Map<string, number>();
  const messages: Message[] = [];
  homePairs.forEach((home, i) => {
    const key = matchKey(home, awayPairs[i]);
    if (!key) {
      return;
    }
    const earlier = seen.get(key);
    if (earlier !== undefined) {
      messages.push(
        msg('verify.identical', { first: `${prefix}${earlier + 1}`, second: `${prefix}${i + 1}` }),
      );
    } else {
      seen.set(key, i);
    }
  });
  return messages;
}

/** Iteratively applies the swap-priority fix logic until no duplicates remain (S6.1). */
function resolveDuplicates(
  homePairs: DoublePair[],
  originalAwayPairs: DoublePair[],
  prefix: string,
): { awayPairs: DoublePair[]; explanations: Message[] } {
  let awayPairs = [...originalAwayPairs];
  const explanations: Message[] = [];
  let index = findFirstDuplicateIndex(homePairs, awayPairs);
  let guard = 0;
  while (index !== -1 && guard < 10) {
    const fix = fixOneDuplicate(homePairs, awayPairs, index, prefix);
    if (!fix) {
      break;
    }
    awayPairs = fix.awayPairs;
    explanations.push(fix.explanation);
    index = findFirstDuplicateIndex(homePairs, awayPairs);
    guard++;
  }
  return { awayPairs, explanations };
}

function pairKey(pair: DoublePair): string | null {
  if (!isPairFilled(pair)) {
    return null;
  }
  return [pair.player1Id, pair.player2Id].sort().join('|');
}

function matchKey(home: DoublePair, away: DoublePair): string | null {
  const h = pairKey(home);
  const a = pairKey(away);
  return h && a ? `${h}::${a}` : null;
}

/** First slot (both home & away filled) whose match-up repeats an earlier playable slot. */
function findFirstDuplicateIndex(homePairs: DoublePair[], awayPairs: DoublePair[]): number {
  const seen = new Set<string>();
  for (let i = 0; i < homePairs.length; i++) {
    const key = matchKey(homePairs[i], awayPairs[i]);
    if (!key) {
      continue;
    }
    if (seen.has(key)) {
      return i;
    }
    seen.add(key);
  }
  return -1;
}

function playableIndices(homePairs: DoublePair[], awayPairs: DoublePair[]): number[] {
  return homePairs
    .map((h, i) => (isPairFilled(h) && isPairFilled(awayPairs[i]) ? i : -1))
    .filter((i) => i >= 0);
}

/** Priority swap partners per slot index, per S6.1 (HD2->[HD3,HD4,HD1], HD3->[HD4,HD2,HD1], ...). */
const SWAP_PRIORITY: Record<number, number[]> = {
  1: [2, 3, 0],
  2: [3, 1, 0],
  3: [2, 1, 0],
};

function swap(arr: DoublePair[], i: number, j: number): DoublePair[] {
  const copy = [...arr];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

function fixOneDuplicate(
  homePairs: DoublePair[],
  awayPairs: DoublePair[],
  index: number,
  prefix: string,
): { awayPairs: DoublePair[]; explanation: Message } | null {
  const playable = playableIndices(homePairs, awayPairs);
  const priorities = (SWAP_PRIORITY[index] ?? []).filter((j) => playable.includes(j));
  for (const j of priorities) {
    const attempt = swap(awayPairs, index, j);
    if (findFirstDuplicateIndex(homePairs, attempt) === -1) {
      return {
        awayPairs: attempt,
        explanation: msg('verify.switched', {
          first: `${prefix}${index + 1}`,
          second: `${prefix}${j + 1}`,
        }),
      };
    }
  }
  const perm = findAnyFixingPermutation(homePairs, awayPairs, playable);
  if (perm) {
    return {
      awayPairs: perm,
      explanation: msg('verify.rearranged', { prefix }),
    };
  }
  return null;
}

function findAnyFixingPermutation(
  homePairs: DoublePair[],
  awayPairs: DoublePair[],
  indices: number[],
): DoublePair[] | null {
  for (const perm of permutationsOf(indices)) {
    const attempt = [...awayPairs];
    indices.forEach((originalIdx, k) => (attempt[originalIdx] = awayPairs[perm[k]]));
    if (findFirstDuplicateIndex(homePairs, attempt) === -1) {
      return attempt;
    }
  }
  return null;
}

function permutationsOf(values: number[]): number[][] {
  if (values.length <= 1) {
    return [values];
  }
  const result: number[][] = [];
  values.forEach((item, i) => {
    const rest = [...values.slice(0, i), ...values.slice(i + 1)];
    for (const perm of permutationsOf(rest)) {
      result.push([item, ...perm]);
    }
  });
  return result;
}
