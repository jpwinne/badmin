/** Gender of a player, used throughout the app (S1). */
export type Gender = 'male' | 'female';

/** The type of competition match chosen in S1. */
export type CompetitionType = 'men' | 'women' | 'mixed';

/**
 * A player as stored in local storage under key `badmin-player-${id}` (S2.2.1 / S2.4.1).
 * The id is unique for every player: a generated UUID for players created in the
 * app, or the federation's player id for imported players (S1.1), so importing
 * the same player again updates the same entry. Names need not be unique.
 * `mixedRanking` is only relevant for mixed competitions and may be undefined.
 */
export interface StoredPlayer {
  id: string;
  name: string;
  gender: Gender;
  singleRanking?: number;
  doubleRanking?: number;
  mixedRanking?: number;
}

/**
 * A player as used inside the current match (team roster, S2.6): a copy of the
 * library entry with the same id, so the team and the library refer to the same
 * player, while removing a player from the team never touches the library.
 */
export type TeamPlayer = StoredPlayer;

/** Minimum/maximum constraints per gender for a given competition type (S1). */
export interface TeamSizeRules {
  minMale: number;
  maxMale: number;
  minFemale: number;
  maxFemale: number;
  minTotal: number;
  maxTotal: number;
}
