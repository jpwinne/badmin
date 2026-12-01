import { TeamState } from '../models/match-state.model';
import { Message, msg } from '../i18n/message';
import { CompetitionType } from '../models/player.model';
import { buildMatchRows, MatchRow } from './match-rows';

/**
 * S7: builds the suggested play order.
 *
 * Matches are grouped into sequential blocks that must be played strictly in
 * order (doubles before singles; for mixed competitions, doubles before
 * singles before mixed doubles). Within a block, at most one swap is applied
 * so the first two playable matches can be played in parallel on the two
 * available courts, if possible; the rest of the block keeps its original
 * (already rank-ordered) sequence.
 */
export function proposePlayOrder(
  competitionType: CompetitionType | null,
  home: TeamState,
  away: TeamState,
): MatchRow[] {
  return proposePlayOrderOfRows(competitionType, buildMatchRows(competitionType, home, away));
}

/** S7 / S8: the same proposal for ready-made rows (e.g. the frozen live start). */
export function proposePlayOrderOfRows(
  competitionType: CompetitionType | null,
  rows: MatchRow[],
): MatchRow[] {
  return splitIntoBlocks(competitionType, rows).flatMap(reorderBlockForParallelPlay);
}

export function proposePlayOrderShortMsg(
  competitionType: CompetitionType | null,
  home: TeamState,
  away: TeamState,
): Message {
  const labels = proposePlayOrder(competitionType, home, away).map((match) => match.label);
  return msg('order.proposed', { order: labels.join(' ') });
}

/** Doubles must be played before singles; for mixed, singles before mixed doubles too. */
function splitIntoBlocks(competitionType: CompetitionType | null, rows: MatchRow[]): MatchRow[][] {
  if (competitionType === 'mixed') {
    return [
      rows.filter((r) => r.label === 'HD' || r.label === 'DD'),
      rows.filter((r) => r.label.startsWith('HE') || r.label.startsWith('DE')),
      rows.filter((r) => r.label.startsWith('MD')),
    ];
  }
  const doublesPrefix = competitionType === 'women' ? 'DD' : 'HD';
  return [
    rows.filter((r) => r.label.startsWith(doublesPrefix)),
    rows.filter((r) => !r.label.startsWith(doublesPrefix)),
  ];
}

function isPlayable(row: MatchRow): boolean {
  return row.homeIds.length > 0 && row.awayIds.length > 0;
}

/** Shares a player on either side? Matches can never run in parallel if so. */
function clashes(a: MatchRow, b: MatchRow): boolean {
  return (
    a.homeIds.some((id) => b.homeIds.includes(id)) || a.awayIds.some((id) => b.awayIds.includes(id))
  );
}

function findCompatiblePartnerIndex(rows: MatchRow[], anchorIndex: number): number {
  for (let i = anchorIndex + 1; i < rows.length; i++) {
    if (!clashes(rows[anchorIndex], rows[i])) {
      return i;
    }
  }
  return -1;
}

/**
 * Finds the first match that can be paired with a later one (that later match
 * being the first it doesn't clash with) and plays that pair first. Matches
 * skipped because they had no partner follow the pair, then the remaining
 * matches, each in their original order.
 */
function reorderPlayable(rows: MatchRow[]): MatchRow[] {
  for (let anchor = 0; anchor < rows.length - 1; anchor++) {
    const partner = findCompatiblePartnerIndex(rows, anchor);
    if (partner !== -1) {
      const rest = rows.filter((_, i) => i !== anchor && i !== partner);
      return [rows[anchor], rows[partner], ...rest];
    }
  }
  return rows;
}

/** Forfeited (unplayable) matches are left out of the swap logic and reinserted at their original spot. */
function reorderBlockForParallelPlay(block: MatchRow[]): MatchRow[] {
  const playableIndices: number[] = [];
  const forfeitedIndices: number[] = [];
  block.forEach((row, i) => (isPlayable(row) ? playableIndices : forfeitedIndices).push(i));

  const reorderedPlayable = reorderPlayable(playableIndices.map((i) => block[i]));
  const result = [...reorderedPlayable];
  forfeitedIndices.forEach((originalIndex) => {
    result.splice(Math.min(originalIndex, result.length), 0, block[originalIndex]);
  });
  return result;
}
