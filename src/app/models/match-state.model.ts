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
}

/**
 * S8: one player position of one side within a live match (a single has 1
 * position, a double/mixed has 2; for mixed: 0 = male, 1 = female).
 */
export interface LivePosition {
  /**
   * Player from the S3/S5 setup when the match started. Never changes, so the
   * UI can always show who was originally planned and how he/she got replaced.
   */
  originalId: string | null;
  /** Player who currently plays this position (null = nobody, i.e. forfeit). */
  playerId: string | null;
  /**
   * Set when the player of this position got injured and the gap is still open
   * (not yet resolved by a rearrange or join). While set, `playerId` is the
   * chosen replacer (or null), who must be ranked equal or worse (S8.3.2.1).
   */
  injuredId: string | null;
}

/** S8: one labelled match (e.g. HD2) with the live positions of both sides. */
export interface LiveMatch extends MatchSlotRef {
  home: LivePosition[];
  away: LivePosition[];
  /** Played matches are frozen: no later action changes them (S8.1). */
  played: boolean;
}

/** Categories that consist of couples (two positions per side). */
export type CoupleCategory = 'menDoubles' | 'womenDoubles' | 'mixedDoubles';

/**
 * S8: one user action. Actions only carry the user's intent (never a snapshot
 * of the previous state), so the current state is always
 * `replay(start, actions)` and undo is simply dropping the last action
 * (S8.2 / S8.4).
 */
export type LiveAction =
  | { type: 'play'; category: MatchCategory; index: number }
  | { type: 'injury'; side: TeamSide; playerId: string }
  | {
      type: 'replace';
      side: TeamSide;
      category: MatchCategory;
      index: number;
      position: number;
      /** null = "no replacer". */
      replacerId: string | null;
    }
  | { type: 'rearrange'; side: TeamSide; category: MatchCategory }
  | {
      type: 'joinCouple';
      side: TeamSide;
      category: CoupleCategory;
      keepIndex: number;
      mergeIndex: number;
    };

/** Rosters of both teams, frozen when the match starts. */
export type LiveRosters = Record<TeamSide, TeamPlayer[]>;

/** S8: the persisted live state: an immutable starting point plus the chronological action log. */
export interface LiveMatchState {
  /** All matches as they were when the match started (S7 -> S8), incl. the S6.1 correction. */
  start: LiveMatch[];
  /**
   * Both rosters as they were when the match started, so names and rankings
   * used while replaying never change afterwards (S8.3.2.1 / S8.3.2.3).
   */
  rosters: LiveRosters;
  /** Oldest first. */
  actions: LiveAction[];
}

/** S8: derived (never persisted) result of replaying all actions on top of the start. */
export interface LiveSnapshot {
  /** All matches in natural order (HD1..HE4), with their current positions. */
  matches: LiveMatch[];
  /** Injured players, in injury order. */
  injuries: { side: TeamSide; playerId: string }[];
  /** Played matches, in play order (oldest first). */
  playedOrder: MatchSlotRef[];
  /** `${side}:${category}` keys where a couple was joined and the order must be re-checked (S8.3.2.2). */
  joinedCategories: string[];
}

/**
 * The overall wizard step. 1-6 map to README S1-S6; 7 is the S6.2 "corrected
 * match" screen; 8 is S7 "started match" (proposed play order); 9 is S8
 * "play the entire competition"; 10 is the future match preview (an imported
 * match that has not started yet: its line-ups are never shown).
 */
export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/**
 * S1.3: the set scores of an imported game, only to show them (the app keeps
 * no scores itself). The players are kept too: a score is only shown while the
 * slot still has exactly these players.
 */
export interface MatchScore extends MatchSlotRef {
  homeIds: string[];
  awayIds: string[];
  /** [home, away] per set. */
  sets: [number, number][];
}

/** S1.4: the badman.app encounter a match was imported from, so it can be refreshed. */
export interface BadmanLink {
  encounterId: string;
}

/** The complete application state, persisted as a whole to local storage. */
export interface MatchState {
  step: WizardStep;
  competitionType: CompetitionType | null;
  homeTeam: TeamState;
  awayTeam: TeamState;
  live: LiveMatchState;
  /** S1.3: set scores of the imported games (empty when nothing was imported). */
  scores: MatchScore[];
  /** S1.4: set when the match was imported from badman.app. */
  badman: BadmanLink | null;
  /**
   * Start time (ISO) of an imported encounter, else null. Before this time the
   * match only shows the future match preview (step 10), never the line-ups.
   */
  startTime: string | null;
}
