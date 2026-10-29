import {
  DoublePair,
  InjuryRecord,
  MatchCategory,
  MatchSlotRef,
  MixedPair,
  ReplacementRecord,
  TeamMatchSetup,
  TeamSide,
} from '../models/match-state.model';
import { CompetitionType, TeamPlayer } from '../models/player.model';
import { doubleRankingKey, mixedRankingKey, singleRankingKey } from './ranking-rules';

/** The kind of game a category represents, which determines the ranking field and player cap. */
export type GameKind = 'double' | 'single' | 'mixed';

export function gameKindOf(category: MatchCategory): GameKind {
  if (category === 'mixedDoubles') {
    return 'mixed';
  }
  return category === 'menSingles' || category === 'womenSingles' ? 'single' : 'double';
}

/** S8.3.2.1: max matches of each kind a player may play (same caps as S3's setup rules). */
export function maxMatchesFor(competitionType: CompetitionType | null): Record<GameKind, number> {
  if (competitionType === 'mixed') {
    return { double: 1, single: 1, mixed: 1 };
  }
  return { double: 2, single: 1, mixed: 0 };
}

function rangeRefs(category: MatchCategory, count: number): MatchSlotRef[] {
  return Array.from({ length: count }, (_, i) => ({ category, index: i }));
}

/** S8: the full, fixed list of labelled match slots for a competition type, in natural order. */
export function allMatchSlots(competitionType: CompetitionType | null): MatchSlotRef[] {
  if (competitionType === 'men') {
    return [...rangeRefs('menDoubles', 4), ...rangeRefs('menSingles', 4)];
  }
  if (competitionType === 'women') {
    return [...rangeRefs('womenDoubles', 4), ...rangeRefs('womenSingles', 4)];
  }
  if (competitionType === 'mixed') {
    return [
      ...rangeRefs('menDoubles', 1),
      ...rangeRefs('womenDoubles', 1),
      ...rangeRefs('menSingles', 2),
      ...rangeRefs('womenSingles', 2),
      ...rangeRefs('mixedDoubles', 2),
    ];
  }
  return [];
}

const LABEL_PREFIX: Record<MatchCategory, string> = {
  menDoubles: 'HD',
  womenDoubles: 'DD',
  menSingles: 'HE',
  womenSingles: 'DE',
  mixedDoubles: 'MD',
};

/** S8: the display label for a slot, e.g. "HD2" (or plain "HD" for mixed's single HD/DD slot). */
export function labelFor(ref: MatchSlotRef, competitionType: CompetitionType | null): string {
  const prefix = LABEL_PREFIX[ref.category];
  const isSingleSlotCategory =
    competitionType === 'mixed' &&
    (ref.category === 'menDoubles' || ref.category === 'womenDoubles');
  return isSingleSlotCategory ? prefix : `${prefix}${ref.index + 1}`;
}

export function isInjured(side: TeamSide, playerId: string, injuries: InjuryRecord[]): boolean {
  return injuries.some((i) => i.side === side && i.playerId === playerId);
}

/** Looks up the chosen replacer (or null) for one injured player in one slot; undefined = not yet decided. */
export function findReplacement(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  injuredPlayerId: string,
  replacements: ReplacementRecord[],
): string | null | undefined {
  const record = replacements.find(
    (r) =>
      r.side === side &&
      r.category === category &&
      r.index === index &&
      r.injuredPlayerId === injuredPlayerId,
  );
  return record?.replacerId;
}

/** Resolves one slot position to the id that will actually play it (S8.3.2): original, replacer, or null. */
export function resolvePosition(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  originalId: string | null,
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): string | null {
  if (!originalId) {
    return null;
  }
  if (!isInjured(side, originalId, injuries)) {
    return originalId;
  }
  return findReplacement(side, category, index, originalId, replacements) ?? null;
}

export function effectiveDoublePair(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  pair: DoublePair,
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): DoublePair {
  return {
    player1Id: resolvePosition(side, category, index, pair.player1Id, injuries, replacements),
    player2Id: resolvePosition(side, category, index, pair.player2Id, injuries, replacements),
  };
}

export function effectiveSingle(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  playerId: string | null,
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): string | null {
  return resolvePosition(side, category, index, playerId, injuries, replacements);
}

export function effectiveMixedPair(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  pair: MixedPair,
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): MixedPair {
  return {
    maleId: resolvePosition(side, category, index, pair.maleId, injuries, replacements),
    femaleId: resolvePosition(side, category, index, pair.femaleId, injuries, replacements),
  };
}

/**
 * True when exactly one of a double/mixed pair's two original members is
 * injured-and-replaced while the other is untouched: ranking is then
 * explicitly ignored for this slot (S8.3.2.2).
 */
export function isPartiallyReplaced(
  side: TeamSide,
  originalIds: [string | null, string | null],
  injuries: InjuryRecord[],
): boolean {
  const injuredCount = originalIds.filter((id) => id && isInjured(side, id, injuries)).length;
  return injuredCount === 1;
}

/** S8.3.2.2: true when both original members of a slot are injured and have a chosen replacer. */
export function isFullyReplaced(
  side: TeamSide,
  category: MatchCategory,
  index: number,
  originalIds: [string | null, string | null],
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): boolean {
  return originalIds.every((id) => {
    if (!id || !isInjured(side, id, injuries)) {
      return false;
    }
    return findReplacement(side, category, index, id, replacements) != null;
  });
}

/** S8.3.2.2: true when exactly one position of a double/mixed slot ends up empty (no replacer chosen). */
export function isIncompleteCouple(effectiveIds: (string | null)[]): boolean {
  return effectiveIds.filter((id) => !!id).length === 1;
}

export interface AssignmentCounts {
  double: number;
  single: number;
  mixed: number;
}

function emptyCounts(): AssignmentCounts {
  return { double: 0, single: 0, mixed: 0 };
}

function incrementCount(
  counts: Map<string, AssignmentCounts>,
  playerId: string | null,
  kind: GameKind,
): void {
  if (!playerId) {
    return;
  }
  const current = counts.get(playerId) ?? emptyCounts();
  current[kind]++;
  counts.set(playerId, current);
}

function activeCategoriesFor(competitionType: CompetitionType | null): MatchCategory[] {
  if (competitionType === 'men') {
    return ['menDoubles', 'menSingles'];
  }
  if (competitionType === 'women') {
    return ['womenDoubles', 'womenSingles'];
  }
  if (competitionType === 'mixed') {
    return ['menDoubles', 'womenDoubles', 'menSingles', 'womenSingles', 'mixedDoubles'];
  }
  return [];
}

/** S8.3.2.1: counts how many matches of each kind every player is currently effectively assigned to. */
export function countEffectiveAssignments(
  side: TeamSide,
  setup: TeamMatchSetup,
  competitionType: CompetitionType | null,
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): Map<string, AssignmentCounts> {
  const counts = new Map<string, AssignmentCounts>();
  activeCategoriesFor(competitionType).forEach((category) => {
    const kind = gameKindOf(category);
    if (category === 'mixedDoubles') {
      setup.mixedDoubles.forEach((pair, i) => {
        const eff = effectiveMixedPair(side, category, i, pair, injuries, replacements);
        incrementCount(counts, eff.maleId, kind);
        incrementCount(counts, eff.femaleId, kind);
      });
    } else if (category === 'menDoubles' || category === 'womenDoubles') {
      setup[category].forEach((pair, i) => {
        const eff = effectiveDoublePair(side, category, i, pair, injuries, replacements);
        incrementCount(counts, eff.player1Id, kind);
        incrementCount(counts, eff.player2Id, kind);
      });
    } else {
      setup[category].forEach((id, i) => {
        incrementCount(
          counts,
          effectiveSingle(side, category, i, id, injuries, replacements),
          kind,
        );
      });
    }
  });
  return counts;
}

function rankingField(kind: GameKind): 'singleRanking' | 'doubleRanking' | 'mixedRanking' {
  if (kind === 'single') {
    return 'singleRanking';
  }
  return kind === 'mixed' ? 'mixedRanking' : 'doubleRanking';
}

/**
 * S8.3.2.1: eligible replacer options for one injured player in one slot:
 * same gender, team roster member, equal-or-worse ranking for that game
 * kind, not currently injured themselves, and not already at their max
 * number of matches of that kind.
 */
export function computeReplacerOptions(
  roster: TeamPlayer[],
  injuredPlayer: TeamPlayer,
  category: MatchCategory,
  counts: Map<string, AssignmentCounts>,
  maxCounts: Record<GameKind, number>,
  side: TeamSide,
  injuries: InjuryRecord[],
  selectedReplacerId: string | null,
): TeamPlayer[] {
  const kind = gameKindOf(category);
  const field = rankingField(kind);
  const injuredRank = injuredPlayer[field];
  if (injuredRank == null) {
    return [];
  }
  return roster.filter((candidate) => {
    if (candidate.id === injuredPlayer.id || candidate.gender !== injuredPlayer.gender) {
      return false;
    }
    if (isInjured(side, candidate.id, injuries)) {
      return false;
    }
    const candidateRank = candidate[field];
    if (candidateRank == null || candidateRank < injuredRank) {
      return false;
    }
    if (kind == 'double' || kind == 'mixed') {
      // TODO need to verify that we don't replace with the other team member
    }
    if (selectedReplacerId == candidate.id) {
      // already selected, allow as otherwise it disappears due to maxCounts check
      return true;
    }
    return (counts.get(candidate.id)?.[kind] ?? 0) < maxCounts[kind];
  });
}

/**
 * S8.3.2.2: order-check entries for the unplayed slots of a doubles category,
 * excluding slots that are only partially replaced (ranking ignored there).
 */
export function doublesOrderCheckEntries(
  side: TeamSide,
  category: 'menDoubles' | 'womenDoubles',
  pairs: DoublePair[],
  playedIndices: Set<number>,
  players: TeamPlayer[],
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
  labelPrefix: string,
): { label: string; key: number[] }[] {
  const entries: { label: string; key: number[] }[] = [];
  pairs.forEach((pair, i) => {
    if (
      playedIndices.has(i) ||
      isPartiallyReplaced(side, [pair.player1Id, pair.player2Id], injuries)
    ) {
      return;
    }
    const key = doubleRankingKey(
      players,
      effectiveDoublePair(side, category, i, pair, injuries, replacements),
    );
    if (key) {
      entries.push({ label: `${labelPrefix}${i + 1}`, key });
    }
  });
  return entries;
}

/** S8.3.2.3: order-check entries for the unplayed slots of a singles category (never exempted). */
export function singlesOrderCheckEntries(
  side: TeamSide,
  category: 'menSingles' | 'womenSingles',
  slots: (string | null)[],
  playedIndices: Set<number>,
  players: TeamPlayer[],
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
  labelPrefix: string,
): { label: string; key: number[] }[] {
  const entries: { label: string; key: number[] }[] = [];
  slots.forEach((id, i) => {
    if (playedIndices.has(i)) {
      return;
    }
    const effId = effectiveSingle(side, category, i, id, injuries, replacements);
    const key = singleRankingKey(players, effId);
    if (key) {
      entries.push({ label: `${labelPrefix}${i + 1}`, key });
    }
  });
  return entries;
}

/** S8.3.2.2: order-check entries for the unplayed mixed-double slots (same exemption as doubles). */
export function mixedOrderCheckEntries(
  side: TeamSide,
  pairs: MixedPair[],
  playedIndices: Set<number>,
  players: TeamPlayer[],
  injuries: InjuryRecord[],
  replacements: ReplacementRecord[],
): { label: string; key: number[] }[] {
  const entries: { label: string; key: number[] }[] = [];
  pairs.forEach((pair, i) => {
    if (playedIndices.has(i) || isPartiallyReplaced(side, [pair.maleId, pair.femaleId], injuries)) {
      return;
    }
    const key = mixedRankingKey(
      players,
      effectiveMixedPair(side, 'mixedDoubles', i, pair, injuries, replacements),
    );
    if (key) {
      entries.push({ label: `MD${i + 1}`, key });
    }
  });
  return entries;
}
