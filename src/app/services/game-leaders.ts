import { ImportedEncounter } from './competition-import';
import { matchesAllWords } from './text-search';

/**
 * S1.5: the game leader (wedstrijdleider) of today's matches. Choosing one on
 * S1 limits the badman import to that leader's matches. Pure functions only.
 */

export interface GameLeader {
  id: string;
  name: string;
}

/** A game leader to choose from, with the matches he/she leads today. */
export interface GameLeaderOption extends GameLeader {
  /** "Home – Away" per match, in the order of the data. */
  matches: string[];
}

/** S1.5: every game leader of the encounters, sorted by name (case ignored). */
export function gameLeadersOf(encounters: ImportedEncounter[]): GameLeaderOption[] {
  const byId = new Map<string, GameLeaderOption>();
  for (const e of encounters) {
    const leader = e.gameLeader;
    if (!leader?.name) continue;
    const option = byId.get(leader.id) ?? { id: leader.id, name: leader.name, matches: [] };
    option.matches.push(`${e.home.name} – ${e.away.name}`);
    byId.set(leader.id, option);
  }
  return [...byId.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

/** S1.5: does the leader match a search text? Every word must occur in the name or a match. */
export function gameLeaderMatchesFilter(option: GameLeaderOption, filter: string): boolean {
  return matchesAllWords([option.name, ...option.matches], filter);
}
