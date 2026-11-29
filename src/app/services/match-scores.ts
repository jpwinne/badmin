import { MatchScore, MatchSlotRef } from '../models/match-state.model';

/**
 * S1.3: shows the set scores of imported games. The app keeps no scores of
 * its own; these only come with an import. Pure functions only.
 */

function sameIds(a: string[], b: (string | null)[]): boolean {
  const ids = b.filter((id): id is string => !!id);
  return a.length === ids.length && a.every((id) => ids.includes(id));
}

/**
 * The set scores of a slot as text ("21-15 18-21 21-19", home first), or null.
 * Only shown while the slot has exactly the players who played that game, so a
 * changed setup, a replacement or a rearrangement never shows a wrong score.
 */
export function scoreText(
  scores: MatchScore[],
  ref: MatchSlotRef,
  homeIds: (string | null)[],
  awayIds: (string | null)[],
): string | null {
  const score = scores.find((s) => s.category === ref.category && s.index === ref.index);
  if (!score || !sameIds(score.homeIds, homeIds) || !sameIds(score.awayIds, awayIds)) {
    return null;
  }
  return score.sets.map(([home, away]) => `${home}-${away}`).join(' ');
}
