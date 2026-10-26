/** Gender of a player, used throughout the app (S1). */
export type Gender = 'male' | 'female';

/** The type of competition match chosen in S1. */
export type CompetitionType = 'men' | 'women' | 'mixed';

/**
 * A player as stored in local storage under key `${gender}-${name}` (S2.2.1 / S2.4.1).
 * `mixedRanking` is only relevant for mixed competitions and may be undefined.
 */
export interface StoredPlayer {
  name: string;
  gender: Gender;
  singleRanking?: number;
  doubleRanking?: number;
  mixedRanking?: number;
}

/**
 * A player as used inside the current match (team roster, S2.6).
 * Carries a locally generated id so the same player name could theoretically
 * be edited/removed without touching the local storage library.
 */
export interface TeamPlayer extends StoredPlayer {
  id: string;
}

/** Minimum/maximum constraints per gender for a given competition type (S1). */
export interface TeamSizeRules {
  minMale: number;
  maxMale: number;
  minFemale: number;
  maxFemale: number;
  minTotal: number;
  maxTotal: number;
}
