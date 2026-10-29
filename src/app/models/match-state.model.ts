import { CompetitionType, TeamPlayer } from './player.model';

/** Which side of the match a team is on. */
export type TeamSide = 'home' | 'away';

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

/** The 5 possible match categories a slot can belong to. */
export type MatchCategory =
  'menDoubles' | 'womenDoubles' | 'menSingles' | 'womenSingles' | 'mixedDoubles';

/** Refers to one labelled match slot shared by both teams, e.g. category=menDoubles, index=1 => HD2. */
export interface MatchSlotRef {
  category: MatchCategory;
  index: number;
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
  // keep track of the original TeamMatchSetup to be able to strike through players
  originalSetup: TeamMatchSetup;
}

/** S8.3: one recorded player injury. */
export interface InjuryRecord {
  id: string;
  side: TeamSide;
  playerId: string;
}

/** S8.3.2: the chosen replacer (or null = "no replacer") for one injured player in one slot. */
export interface ReplacementRecord {
  side: TeamSide;
  category: MatchCategory;
  index: number;
  injuredPlayerId: string;
  replacerId: string | null;
}

/**
 * S8.1: a played match, snapshotting the ids that actually played on each
 * side at the moment it was played, so later injuries never retroactively
 * change an already-played match's display.
 */
export interface PlayedMatchRecord extends MatchSlotRef {
  homeIds: (string | null)[];
  awayIds: (string | null)[];
}

/** One entry in the unified undo history (S8.2 / S8.3.2.1 / S8.4): only the last entry is undoable. */
export type GameEvent =
  | { type: 'play'; category: MatchCategory; index: number }
  | { type: 'injury'; injuryId: string }
  | {
      type: 'rearrangeDoubles';
      side: TeamSide;
      category: 'menDoubles' | 'womenDoubles';
      previous: DoublePair[];
    }
  | {
      type: 'rearrangeMixed';
      side: TeamSide;
      previous: MixedPair[];
    }
  | {
      type: 'rearrangeSingles';
      side: TeamSide;
      category: 'menSingles' | 'womenSingles';
      previous: (string | null)[];
    }
  | {
      type: 'joinCouple';
      side: TeamSide;
      category: 'menDoubles' | 'womenDoubles' | 'mixedDoubles';
      keepIndex: number;
      mergeIndex: number;
      previousKeep: DoublePair | MixedPair;
      previousMerge: DoublePair | MixedPair;
    };

/** S8: all live-play state layered on top of the static S3/S5 setups. */
export interface LiveMatchState {
  /** Newest-played first (S8.1 "moves the match to the top"). */
  playedOrder: PlayedMatchRecord[];
  /** Chronological, oldest first. */
  injuries: InjuryRecord[];
  replacements: ReplacementRecord[];
  /** Chronological; undo always reverses the last entry (unified undo, S8.2 / S8.4). */
  history: GameEvent[];
}

/**
 * The overall wizard step. 1-6 map to README S1-S6; 7 is the S6.2 "corrected
 * match" screen; 8 is S7 "started match" (proposed play order); 9 is S8
 * "play the entire competition".
 */
export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** The complete application state, persisted as a whole to local storage. */
export interface MatchState {
  step: WizardStep;
  competitionType: CompetitionType | null;
  homeTeam: TeamState;
  awayTeam: TeamState;
  live: LiveMatchState;
}
