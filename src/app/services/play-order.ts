import { TeamState } from '../models/match-state.model';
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
  const rows = buildMatchRows(competitionType, home, away);
  return splitIntoBlocks(competitionType, rows).flatMap(reorderBlockForParallelPlay);
}

export function proposePlayOrderShortMsg(
  competitionType: CompetitionType | null,
  home: TeamState,
  away: TeamState,
): string {
  let matchRow: MatchRow[] = proposePlayOrder(competitionType, home, away);
  let matchOrderString = 'Proposed play order: ';
  for (let match of matchRow) {
    matchOrderString += match.label + ' ';
  }
  return matchOrderString;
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

/** Removes the element at `fromIndex` and reinserts it right at `toIndex`. */
function moveToIndex(rows: MatchRow[], fromIndex: number, toIndex: number): MatchRow[] {
  const copy = [...rows];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Tries to pair the first playable match with the next one it doesn't clash
 * with; if that fails, tries the same starting from the second match. Only
 * ever performs a single swap, per S7.
 */
function reorderPlayable(rows: MatchRow[]): MatchRow[] {
  if (rows.length < 2) {
    return rows;
  }
  const firstPartner = findCompatiblePartnerIndex(rows, 0);
  if (firstPartner !== -1) {
    return moveToIndex(rows, firstPartner, 1);
  }
  if (rows.length > 2) {
    const secondPartner = findCompatiblePartnerIndex(rows, 1);
    if (secondPartner !== -1) {
      return moveToIndex(rows, secondPartner, 2);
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
