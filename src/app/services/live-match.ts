import {
  LiveMatch,
  LivePosition,
  LiveSnapshot,
  MatchCategory,
  MatchSlotRef,
  TeamSide,
} from '../models/match-state.model';
import { CompetitionType, TeamPlayer } from '../models/player.model';
import { sortByRankThenName } from './ranking-rules';

/** The kind of game a category represents, which determines the ranking field and player cap. */
export type GameKind = 'double' | 'single' | 'mixed';

export function gameKindOf(category: MatchCategory): GameKind {
  if (category === 'mixedDoubles') {
    return 'mixed';
  }
  return category === 'menSingles' || category === 'womenSingles' ? 'single' : 'double';
}

export function isSinglesCategory(category: MatchCategory): boolean {
  return gameKindOf(category) === 'single';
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

export function sameSlot(a: MatchSlotRef, b: MatchSlotRef): boolean {
  return a.category === b.category && a.index === b.index;
}

export function findMatch(matches: LiveMatch[], ref: MatchSlotRef): LiveMatch | undefined {
  return matches.find((m) => sameSlot(m, ref));
}

/** The still-unplayed matches of one category, in natural (index) order. */
export function unplayedMatchesOf(matches: LiveMatch[], category: MatchCategory): LiveMatch[] {
  return matches.filter((m) => m.category === category && !m.played);
}

export function isInjured(snapshot: LiveSnapshot, side: TeamSide, playerId: string): boolean {
  return snapshot.injuries.some((i) => i.side === side && i.playerId === playerId);
}

/** S8.3.2.2: true when exactly one position of a couple is filled. */
export function isIncompleteCouple(positions: LivePosition[]): boolean {
  return positions.length === 2 && positions.filter((p) => !!p.playerId).length === 1;
}

/**
 * S8.3.2.2: a couple whose two original members both dropped out and which
 * got two replacers, so the remaining order is affected.
 * (A single replaced member never triggers a rearrange: ranking is ignored then.)
 */
export function isCoupleFullyChanged(positions: LivePosition[]): boolean {
  return positions.length === 2 && positions.every((p) => p.injuredId && p.playerId);
}

export function joinedKey(side: TeamSide, category: MatchCategory): string {
  return `${side}:${category}`;
}

/** S8.3.2: an injured position for which no replacer is chosen (yet). */
export function isOpenGap(position: LivePosition | undefined): boolean {
  return !!position?.injuredId && !position.playerId;
}

function filledCount(positions: LivePosition[]): number {
  return positions.filter((p) => !!p.playerId).length;
}

/**
 * S8.3.2.2 / S8.3.2.3: a match with an open gap (no replacer) is followed by
 * an unplayed match with more players. The incomplete match must then move
 * down, as if it had a worse ranking than any complete one (e.g. 37).
 */
export function hasGapToMoveDown(unplayed: LiveMatch[], side: TeamSide): boolean {
  return unplayed.some(
    (m, k) =>
      m[side].some(isOpenGap) &&
      unplayed.slice(k + 1).some((later) => filledCount(later[side]) > filledCount(m[side])),
  );
}

/**
 * S8.3.2.2 / S8.3.2.3: whether the remaining (unplayed) matches of one
 * category for one side must be rearranged, derived from the replayed state:
 * - every category: a match without replacer that still has a more complete match below it;
 * - singles: a chosen replacer;
 * - doubles / mixed: a fully replaced couple, or joined couples (not mixed).
 */
export function needsRearrange(
  snapshot: LiveSnapshot,
  side: TeamSide,
  category: MatchCategory,
): boolean {
  const unplayed = unplayedMatchesOf(snapshot.matches, category);
  if (unplayed.length === 0) {
    return false;
  }
  if (hasGapToMoveDown(unplayed, side)) {
    return true;
  }
  if (isSinglesCategory(category)) {
    return unplayed.some((m) => !!m[side][0]?.injuredId && !!m[side][0]?.playerId);
  }
  if (
    category !== 'mixedDoubles' &&
    snapshot.joinedCategories.includes(joinedKey(side, category))
  ) {
    return true;
  }
  return unplayed.some((m) => isCoupleFullyChanged(m[side]));
}

/**
 * Categories that can need a live rearrange (S8.3.2.2 / S8.3.2.3). The
 * single-slot HD / DD of a mixed competition have nothing to rearrange.
 */
export function rearrangeableCategories(competitionType: CompetitionType | null): MatchCategory[] {
  if (competitionType === 'men') {
    return ['menDoubles', 'menSingles'];
  }
  if (competitionType === 'women') {
    return ['womenDoubles', 'womenSingles'];
  }
  return competitionType === 'mixed' ? ['menSingles', 'womenSingles', 'mixedDoubles'] : [];
}

/**
 * S8.3.2.2 / S8.3.2.3: the sides that first have to rearrange this category
 * before any of its remaining matches may be played (empty = play allowed).
 */
export function sidesBlockingPlay(
  snapshot: LiveSnapshot,
  competitionType: CompetitionType | null,
  category: MatchCategory,
): TeamSide[] {
  if (!rearrangeableCategories(competitionType).includes(category)) {
    return [];
  }
  return (['home', 'away'] as TeamSide[]).filter((side) =>
    needsRearrange(snapshot, side, category),
  );
}

/**
 * S7 / S8: the usual play order is all doubles first, then all singles, and
 * (mixed competition) the mixed doubles last. Lower phase = played earlier.
 */
export function playPhaseOf(category: MatchCategory): number {
  const kind = gameKindOf(category);
  return kind === 'double' ? 0 : kind === 'single' ? 1 : 2;
}

/**
 * S8.1: unplayed matches of an earlier phase than this category. When not
 * empty, playing this match breaks the usual order (only a warning).
 */
export function unplayedEarlierMatches(
  snapshot: LiveSnapshot,
  category: MatchCategory,
): LiveMatch[] {
  const phase = playPhaseOf(category);
  return snapshot.matches.filter((m) => !m.played && playPhaseOf(m.category) < phase);
}

export interface AssignmentCounts {
  double: number;
  single: number;
  mixed: number;
}

/** S8.3.2.1: counts how many matches (played or not) of each kind every player of a side plays. */
export function countAssignments(
  matches: LiveMatch[],
  side: TeamSide,
): Map<string, AssignmentCounts> {
  const counts = new Map<string, AssignmentCounts>();
  matches.forEach((m) => {
    const kind = gameKindOf(m.category);
    m[side].forEach((pos) => {
      if (!pos.playerId) {
        return;
      }
      const current = counts.get(pos.playerId) ?? { double: 0, single: 0, mixed: 0 };
      current[kind]++;
      counts.set(pos.playerId, current);
    });
  });
  return counts;
}

export function rankingField(kind: GameKind): 'singleRanking' | 'doubleRanking' | 'mixedRanking' {
  if (kind === 'single') {
    return 'singleRanking';
  }
  return kind === 'mixed' ? 'mixedRanking' : 'doubleRanking';
}

/** Input for {@link computeReplacerOptions}: one open (injured) position of one side. */
export interface ReplacerQuery {
  roster: TeamPlayer[];
  injuredPlayer: TeamPlayer;
  match: LiveMatch;
  side: TeamSide;
  position: number;
  snapshot: LiveSnapshot;
  maxCounts: Record<GameKind, number>;
}

/**
 * S8.3.2.1: eligible replacers for one injured position: same gender, team
 * roster member, equal-or-worse ranking for that game kind, not injured, not
 * already the partner in this same match, and not yet at the max number of
 * matches of that kind. The currently selected replacer always stays listed.
 * Ordered best ranking first, then by name (case insensitive).
 */
export function computeReplacerOptions(q: ReplacerQuery): TeamPlayer[] {
  const kind = gameKindOf(q.match.category);
  const field = rankingField(kind);
  const injuredRank = q.injuredPlayer[field];
  if (injuredRank == null) {
    return [];
  }
  const selectedId = q.match[q.side][q.position]?.playerId ?? null;
  const partnerIds = q.match[q.side].filter((_, i) => i !== q.position).map((p) => p.playerId);
  const counts = countAssignments(q.snapshot.matches, q.side);
  const eligible = q.roster.filter((candidate) => {
    if (candidate.id === selectedId) {
      return true;
    }
    const candidateRank = candidate[field];
    return (
      candidate.id !== q.injuredPlayer.id &&
      candidate.gender === q.injuredPlayer.gender &&
      !isInjured(q.snapshot, q.side, candidate.id) &&
      !partnerIds.includes(candidate.id) &&
      candidateRank != null &&
      candidateRank >= injuredRank &&
      (counts.get(candidate.id)?.[kind] ?? 0) < q.maxCounts[kind]
    );
  });
  return sortByRankThenName(eligible, field);
}
