import { DoublePair, MatchSlotRef, TeamMatchSetup } from '../models/match-state.model';
import { CompetitionType } from '../models/player.model';
import { labelFor } from './live-match';

/**
 * Future match preview: badman.app exposes the line-ups of matches that have
 * not started yet. For such a match the app never shows the line-up; it only
 * tells, per team on its own, which two doubles could be played at the same
 * time (no common player). So the captains can plan parallel courts without
 * learning who the other team fields.
 */

/** 'yes' = no common player, 'no' = a common player, 'unknown' = not every player is known. */
export type ParallelVerdict = 'yes' | 'no' | 'unknown';

export interface ParallelRow {
  first: string;
  second: string;
  home: ParallelVerdict;
  away: ParallelVerdict;
}

/** Can these two doubles of one team be played at the same time? */
export function parallelVerdict(a: DoublePair, b: DoublePair): ParallelVerdict {
  const first = [a.player1Id, a.player2Id];
  const second = [b.player1Id, b.player2Id];
  if (first.some((id) => id !== null && second.includes(id))) return 'no';
  return [...first, ...second].includes(null) ? 'unknown' : 'yes';
}

/** Every pair of doubles (HD1 & HD2, HD1 & HD3, ...); only for men or women competitions. */
export function parallelDoublesRows(
  type: CompetitionType | null,
  home: TeamMatchSetup,
  away: TeamMatchSetup,
): ParallelRow[] {
  if (type !== 'men' && type !== 'women') return [];
  const category = type === 'men' ? 'menDoubles' : 'womenDoubles';
  const rows: ParallelRow[] = [];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const ref = (index: number): MatchSlotRef => ({ category, index });
      const pair = (setup: TeamMatchSetup, index: number): DoublePair =>
        setup[category][index] ?? { player1Id: null, player2Id: null };
      rows.push({
        first: labelFor(ref(i), type),
        second: labelFor(ref(j), type),
        home: parallelVerdict(pair(home, i), pair(home, j)),
        away: parallelVerdict(pair(away, i), pair(away, j)),
      });
    }
  }
  return rows;
}
