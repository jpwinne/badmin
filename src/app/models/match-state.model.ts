import { CompetitionType, TeamPlayer } from './player.model';

/** A double pair slot (two player ids), used for men/women/mixed doubles (S3.1.1 / S3.3.1). */
export interface DoublePair {
  player1Id: string | null;
  player2Id: string | null;
}

/** A mixed double pair slot: one male id and one female id (S3.3.3). */
export interface MixedPair {
  maleId: string | null;
  femaleId: string | null;
}

/**
 * The match setup of a single team (S3 / S5): which players play which slot.
 * Not all arrays are used depending on the competition type:
 * - men: menDoubles (4), menSingles (4)
 * - women: womenDoubles (4), womenSingles (4)
 * - mixed: menDoubles (1), womenDoubles (1), menSingles (2), womenSingles (2), mixedDoubles (2)
 */
export interface TeamMatchSetup {
  menDoubles: DoublePair[];
  menSingles: (string | null)[];
  womenDoubles: DoublePair[];
  womenSingles: (string | null)[];
  mixedDoubles: MixedPair[];
  completed: boolean;
}

/** Full state of one team: its name, selected roster and match setup. */
export interface TeamState {
  name: string;
  players: TeamPlayer[];
  playersCompleted: boolean;
  setup: TeamMatchSetup;
}

/**
 * The overall wizard step. 1-6 map to README S1-S6; 7 is the S6.2 "corrected
 * match" screen; 8 is a placeholder for the future S7 "started match" screen.
 */
export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** The complete application state, persisted as a whole to local storage. */
export interface MatchState {
  step: WizardStep;
  competitionType: CompetitionType | null;
  homeTeam: TeamState;
  awayTeam: TeamState;
}

/** A single labelled match (e.g. "HD1") combining the home and away slot. */
export interface MatchLabel {
  label: string;
  kind: 'menDouble' | 'womenDouble' | 'menSingle' | 'womenSingle' | 'mixedDouble';
  index: number;
}
