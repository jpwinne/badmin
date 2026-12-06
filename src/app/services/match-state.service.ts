import { Injectable, computed, effect, signal } from '@angular/core';
import { CompetitionType, StoredPlayer, TeamPlayer } from '../models/player.model';
import {
  CoupleCategory,
  DoublePair,
  LiveAction,
  LiveMatchState,
  MatchCategory,
  MatchState,
  MixedPair,
  TeamMatchSetup,
  TeamSide,
  TeamState,
  WizardStep,
} from '../models/match-state.model';
import { emptySetup } from './empty-setup';
import type { ImportPlan, ImportSide } from './import-plan';
import { buildStartMatches, replayLive } from './live-replay';
import { correctedAwaySetup } from './match-verification';
import { currentTime, isFutureStart } from './current-time';

const STORAGE_KEY = 'badmin-match-state';

function emptyTeam(defaultName: string): TeamState {
  return {
    name: defaultName,
    players: [],
    playersCompleted: false,
    setup: emptySetup(),
  };
}

function emptyLive(): LiveMatchState {
  return { start: [], rosters: { home: [], away: [] }, actions: [] };
}

/** S7 -> S8: the frozen starting point of the live match, incl. the S6.1 identical-match fix. */
function startLive(s: MatchState): LiveMatchState {
  const home = s.homeTeam.setup;
  const away = correctedAwaySetup(home, s.awayTeam.setup, s.competitionType);
  return {
    start: buildStartMatches(s.competitionType, home, away),
    rosters: { home: s.homeTeam.players, away: s.awayTeam.players },
    actions: [],
  };
}

/**
 * The live start for imported line-ups: they are what was actually played, so
 * the S6.1 correction is not applied (S1.1 / S1.4).
 */
function importedLive(s: MatchState): LiveMatchState {
  return {
    start: buildStartMatches(s.competitionType, s.homeTeam.setup, s.awayTeam.setup),
    rosters: { home: s.homeTeam.players, away: s.awayTeam.players },
    actions: [],
  };
}

/**
 * Older states stored the English default team names; an empty name now means
 * "default", which the view shows in the current language (S2.1.1).
 */
function withoutDefaultNames(s: MatchState): MatchState {
  const clear = (team: TeamState, defaultName: string) =>
    team.name === defaultName ? { ...team, name: '' } : team;
  return {
    ...s,
    homeTeam: clear(s.homeTeam, 'Home team'),
    awayTeam: clear(s.awayTeam, 'Away team'),
  };
}

/** Brings a state saved by an older version of the app up to date. */
function migrate(saved: MatchState): MatchState {
  const s = withoutDefaultNames(saved);
  const live = s.live as Partial<LiveMatchState> | undefined;
  if (Array.isArray(live?.start) && Array.isArray(live?.actions)) {
    // States saved before the rosters were frozen: freeze the current ones.
    const rosters = live.rosters ?? { home: s.homeTeam.players, away: s.awayTeam.players };
    return { ...s, live: { ...(live as LiveMatchState), rosters } };
  }
  return { ...s, live: s.step === 9 ? startLive(s) : emptyLive() };
}

function importedTeam(side: ImportSide): TeamState {
  return {
    name: side.name,
    players: side.players,
    playersCompleted: !!side.setup,
    setup: side.setup ? { ...side.setup, completed: true } : emptySetup(),
  };
}

/**
 * S1.1: the state for an imported encounter. Without a line-up the user
 * continues at the home roster (S2). With both line-ups the setups are filled in
 * and the user lands on the overview (S6); when games were already played, the
 * live match starts right away with those games marked as played (S8). The
 * S6.1 correction is not applied: the line-ups are what was actually played.
 * A match that has not started yet at `now` only shows its preview (step 10).
 */
function importedState(plan: ImportPlan, now: Date): MatchState {
  const homeTeam = importedTeam(plan.home);
  const awayTeam = importedTeam(plan.away);
  const s: MatchState = {
    step: 2,
    competitionType: plan.competitionType,
    homeTeam,
    awayTeam,
    live: emptyLive(),
    scores: plan.scores,
    badman: plan.badman ?? null,
    startTime: plan.startTime,
  };
  if (isFutureStart(s.startTime, now)) {
    return { ...s, step: 10 };
  }
  if (!plan.home.setup || !plan.away.setup) {
    return s;
  }
  if (!plan.playedSlots.length) {
    return { ...s, step: 6 };
  }
  const live: LiveMatchState = {
    ...importedLive(s),
    actions: plan.playedSlots.map((ref) => ({ type: 'play', ...ref })),
  };
  return { ...s, step: 9, live };
}

function defaultState(): MatchState {
  return {
    step: 1,
    competitionType: null,
    // Empty = default name, shown in the chosen language: the state stays language independent.
    homeTeam: emptyTeam(''),
    awayTeam: emptyTeam(''),
    live: emptyLive(),
    scores: [],
    badman: null,
    startTime: null,
  };
}

/**
 * The step to show: while the match has not started yet, every step after S1
 * shows the future match preview (step 10) instead, so its line-ups stay hidden.
 */
export function visibleStep(s: MatchState, now: Date): WizardStep {
  return s.step > 1 && isFutureStart(s.startTime, now) ? 10 : s.step;
}

/**
 * Central, signal based application state. The whole state is persisted to
 * local storage on every change, so a page refresh never loses progress.
 */
@Injectable({ providedIn: 'root' })
export class MatchStateService {
  private readonly stateSignal = signal<MatchState>(this.load());

  readonly state = this.stateSignal.asReadonly();
  /** The step on screen: a match that has not started yet only shows its preview (step 10). */
  readonly step = computed(() => visibleStep(this.stateSignal(), currentTime()));
  readonly competitionType = computed(() => this.stateSignal().competitionType);
  readonly homeTeam = computed(() => this.stateSignal().homeTeam);
  readonly awayTeam = computed(() => this.stateSignal().awayTeam);
  readonly live = computed(() => this.stateSignal().live);
  /** S1.3: set scores of imported games, only shown, never kept up to date by the app. */
  readonly scores = computed(() => this.stateSignal().scores);

  /** S8: the current live situation, always derived by replaying all actions on the start. */
  readonly liveSnapshot = computed(() => {
    const live = this.stateSignal().live;
    return replayLive(live.start, live.actions, live.rosters);
  });

  /**
   * True once anything happened in the match play (S8). From then on the
   * setup (S1-S5) may still be looked at, but changing it erases the match
   * play, since the recorded actions would no longer fit the setup.
   */
  readonly matchInPlay = computed(() => this.stateSignal().live.actions.length > 0);

  /** Setup changes held back until the user confirms erasing the match play. */
  private readonly pendingSetupChanges = signal<(() => void)[]>([]);
  readonly setupChangePending = computed(() => this.pendingSetupChanges().length > 0);

  /** Bumped when a held-back setup change is cancelled, so the setup views re-render unchanged. */
  readonly setupRevision = signal(0);

  constructor() {
    effect(() => {
      let matchStateSignal = this.stateSignal();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(matchStateSignal));
      console.log(JSON.stringify(matchStateSignal, null, 2));
    });
  }

  private load(): MatchState {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaultState();
    }
    try {
      return migrate({ ...defaultState(), ...(JSON.parse(raw) as MatchState) });
    } catch {
      return defaultState();
    }
  }

  // ----- S1: competition type -----------------------------------------

  /** Selecting a different competition type (or none, null) clears both rosters/setups (S1). */
  setCompetitionType(type: CompetitionType | null): void {
    this.guardSetupChange(() =>
      this.stateSignal.update((s) => {
        if (s.competitionType === type) {
          return s;
        }
        return {
          ...s,
          competitionType: type,
          homeTeam: emptyTeam(s.homeTeam.name),
          awayTeam: emptyTeam(s.awayTeam.name),
          live: emptyLive(),
          scores: [],
          badman: null,
          startTime: null,
        };
      }),
    );
  }

  /**
   * S1.1: replaces the whole setup by an imported encounter (see
   * `importedState`). With a match in play, the user must first confirm erasing it.
   */
  importMatch(plan: ImportPlan): void {
    this.guardSetupChange(() => this.stateSignal.set(importedState(plan, currentTime())));
  }

  /**
   * S1.4: applies a refresh from badman.app. The scores are replaced, and the
   * games badman shows as played are marked as played, after all earlier
   * actions: injuries, replacements and rearrangements stay. Nothing is ever
   * unmarked. When the live match had not started yet, it starts (S8).
   * Returns how many matches were newly marked as played.
   */
  applyBadmanRefresh(plan: ImportPlan): number {
    let added = 0;
    this.stateSignal.update((s) => {
      const started = s.live.start.length > 0;
      const live = started ? s.live : importedLive(s);
      const played = replayLive(live.start, live.actions, live.rosters).matches.filter(
        (m) => m.played,
      );
      const newPlays = plan.playedSlots.filter(
        (ref) => !played.some((m) => m.category === ref.category && m.index === ref.index),
      );
      added = newPlays.length;
      // A rescheduled match gets its new start time.
      const startTime = plan.startTime ?? s.startTime;
      if (!added) return { ...s, scores: plan.scores, startTime };
      const actions = [
        ...live.actions,
        ...newPlays.map((ref) => ({ type: 'play' as const, ...ref })),
      ];
      return {
        ...s,
        scores: plan.scores,
        startTime,
        live: { ...live, actions },
        step: started ? s.step : 9,
      };
    });
    return added;
  }

  /**
   * S1.7: makes another (parked) match the active one, as it was saved. Only
   * for switching matches: the active match must have been parked first.
   */
  replaceState(saved: MatchState): void {
    this.pendingSetupChanges.set([]);
    this.stateSignal.set(migrate({ ...defaultState(), ...saved }));
  }

  /**
   * S1.7: imports a match without asking to erase the match play, because the
   * active match was parked first (see MatchSwitchService).
   */
  replaceWithImport(plan: ImportPlan): void {
    this.pendingSetupChanges.set([]);
    this.stateSignal.set(importedState(plan, currentTime()));
  }

  continueFromStep1(): void {
    // A match that has not started yet only shows its preview (step 10).
    this.stateSignal.update((s) =>
      s.competitionType ? { ...s, step: isFutureStart(s.startTime, currentTime()) ? 10 : 2 } : s,
    );
  }

  /** Jumps back to any earlier, already visited step without discarding data (undo navigation). */
  goToStep(step: WizardStep): void {
    this.stateSignal.update((s) => ({ ...s, step }));
  }

  /**
   * S7 -> S8: freezes the setups into the live start. When live play already
   * has actions (the user went back to S7 and returns), it simply continues.
   */
  startMatch(): void {
    this.stateSignal.update((s) => ({
      ...s,
      step: 9,
      live: s.live.actions.length > 0 ? s.live : startLive(s),
    }));
  }

  resetAll(): void {
    this.pendingSetupChanges.set([]);
    this.stateSignal.set(defaultState());
  }

  /** The user accepted erasing the match play: drop it and apply the held-back setup change(s). */
  confirmSetupChange(): void {
    const changes = this.pendingSetupChanges();
    this.pendingSetupChanges.set([]);
    this.stateSignal.update((s) => ({ ...s, live: emptyLive() }));
    changes.forEach((apply) => apply());
  }

  /** The user kept the match play: forget the setup change(s) and restore the setup views. */
  cancelSetupChange(): void {
    this.pendingSetupChanges.set([]);
    this.setupRevision.update((r) => r + 1);
  }

  // ----- S2 / S4: team name & roster ------------------------------------

  setTeamName(side: TeamSide, name: string): void {
    this.updateTeam(side, (team) => ({ ...team, name }));
  }

  /**
   * Adds a library player to the team, keeping its library id (S2.2 / S2.3).
   * Adding a player who is already on the team updates that player instead.
   */
  addPlayer(side: TeamSide, player: Omit<StoredPlayer, 'id'> & { id?: string }): void {
    const teamPlayer: TeamPlayer = { ...player, id: player.id ?? crypto.randomUUID() };
    this.changeTeam(side, (team) => {
      const at = team.players.findIndex((p) => p.id === teamPlayer.id);
      const players = [...team.players];
      players.splice(at < 0 ? players.length : at, at < 0 ? 0 : 1, teamPlayer);
      return { ...team, players };
    });
  }

  removePlayer(side: TeamSide, id: string): void {
    this.changeTeam(side, (team) => ({
      ...team,
      players: team.players.filter((p) => p.id !== id),
    }));
  }

  updatePlayer(side: TeamSide, id: string, changes: Partial<TeamPlayer>): void {
    this.changeTeam(side, (team) => ({
      ...team,
      players: team.players.map((p) => (p.id === id ? { ...p, ...changes } : p)),
    }));
  }

  completeHomePlayers(): void {
    this.updateTeam('home', (team) => ({ ...team, playersCompleted: true }));
    this.goToStep(3);
  }

  completeAwayPlayers(): void {
    this.updateTeam('away', (team) => ({ ...team, playersCompleted: true }));
    this.goToStep(5);
  }

  // ----- S3 / S5: match setup -------------------------------------------

  setDoublePair(
    side: TeamSide,
    category: 'menDoubles' | 'womenDoubles',
    index: number,
    pair: DoublePair,
  ): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup[category]];
      list[index] = pair;
      return { ...setup, [category]: list };
    });
  }

  setSingle(
    side: TeamSide,
    category: 'menSingles' | 'womenSingles',
    index: number,
    playerId: string | null,
  ): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup[category]];
      list[index] = playerId;
      return { ...setup, [category]: list };
    });
  }

  setMixedPair(side: TeamSide, index: number, pair: MixedPair): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup.mixedDoubles];
      list[index] = pair;
      return { ...setup, mixedDoubles: list };
    });
  }

  /** S3.4 "Fix order": bulk-replaces a doubles category with a re-ordered array. */
  setDoublesOrder(
    side: TeamSide,
    category: 'menDoubles' | 'womenDoubles',
    newPairs: DoublePair[],
  ): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup[category]];
      newPairs.forEach((pair, i) => (list[i] = pair));
      return { ...setup, [category]: list };
    });
  }

  /** S3.4 "Fix order": bulk-replaces a singles category with a re-ordered array. */
  setSinglesOrder(
    side: TeamSide,
    category: 'menSingles' | 'womenSingles',
    newSlots: (string | null)[],
  ): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup[category]];
      newSlots.forEach((id, i) => (list[i] = id));
      return { ...setup, [category]: list };
    });
  }

  /** S3.4 "Fix order": bulk-replaces the mixed doubles with a re-ordered array. */
  setMixedDoublesOrder(side: TeamSide, newPairs: MixedPair[]): void {
    this.changeSetup(side, (setup) => {
      const list = [...setup.mixedDoubles];
      newPairs.forEach((pair, i) => (list[i] = pair));
      return { ...setup, mixedDoubles: list };
    });
  }

  completeHomeSetup(): void {
    this.updateSetup('home', (setup) => ({ ...setup, completed: true }));
    this.goToStep(4);
  }

  completeAwaySetup(): void {
    this.updateSetup('away', (setup) => ({ ...setup, completed: true }));
    this.goToStep(6);
  }

  // ----- S8: play the entire competition ---------------------------------
  // The live state is event sourced: `live.start` (frozen at S7 -> S8) plus the
  // chronological `live.actions`. The current situation is always derived by
  // replaying all actions, and undo just drops the last action.

  /** S8.1: plays a match, it moves to the played list and is frozen from now on. */
  playMatch(category: MatchCategory, index: number): void {
    this.pushAction({ type: 'play', category, index });
  }

  /** S8.3: records a new injury; the popup only offers non-injured roster players. */
  addInjury(side: TeamSide, playerId: string): void {
    this.pushAction({ type: 'injury', side, playerId });
  }

  /**
   * S8.3.2: sets (or clears, with `replacerId: null`) the replacer of an open
   * injured position. Changing the same dropdown again right away overwrites
   * the previous choice instead of stacking a new undo step.
   */
  setReplacement(
    side: TeamSide,
    category: MatchCategory,
    index: number,
    position: number,
    replacerId: string | null,
  ): void {
    const action: LiveAction = { type: 'replace', side, category, index, position, replacerId };
    this.updateLive((live) => {
      const last = live.actions.at(-1);
      const sameTarget =
        last?.type === 'replace' &&
        last.side === side &&
        last.category === category &&
        last.index === index &&
        last.position === position;
      const kept = sameTarget ? live.actions.slice(0, -1) : live.actions;
      return { ...live, actions: [...kept, action] };
    });
  }

  /** S8.3.2.2 / S8.3.2.3: re-sorts the still-unplayed matches of one category by rank (undoable). */
  rearrange(side: TeamSide, category: MatchCategory): void {
    this.pushAction({ type: 'rearrange', side, category });
  }

  /**
   * S8.3.2.2 "join couple": merges the two left-over players of two
   * incomplete couples into the better-ranked (lower index) match.
   */
  joinCouple(side: TeamSide, category: CoupleCategory, indexA: number, indexB: number): void {
    this.pushAction({
      type: 'joinCouple',
      side,
      category,
      keepIndex: Math.min(indexA, indexB),
      mergeIndex: Math.max(indexA, indexB),
    });
  }

  /** S8.2 / S8.4: reverses the single most recent action, whatever its type. */
  undoLast(): void {
    this.updateLive((live) => ({ ...live, actions: live.actions.slice(0, -1) }));
  }

  // ----- private helpers --------------------------------------------------

  private pushAction(action: LiveAction): void {
    this.updateLive((live) => ({ ...live, actions: [...live.actions, action] }));
  }

  private updateTeam(side: TeamSide, updater: (team: TeamState) => TeamState): void {
    const key = side === 'home' ? 'homeTeam' : 'awayTeam';
    this.stateSignal.update((s) => ({ ...s, [key]: updater(s[key]) }));
  }

  private updateSetup(side: TeamSide, updater: (setup: TeamMatchSetup) => TeamMatchSetup): void {
    this.updateTeam(side, (team) => ({ ...team, setup: updater(team.setup) }));
  }

  /**
   * Applies a change to the setup data (S1-S5) right away, unless match play
   * exists: then it is held back until the user confirms erasing the match play.
   */
  private guardSetupChange(apply: () => void): void {
    if (!this.matchInPlay()) {
      apply();
      return;
    }
    this.pendingSetupChanges.update((changes) => [...changes, apply]);
  }

  /** Guarded roster change (S2 / S4). */
  private changeTeam(side: TeamSide, updater: (team: TeamState) => TeamState): void {
    this.guardSetupChange(() => this.updateTeam(side, updater));
  }

  /** Guarded match setup change (S3 / S5). */
  private changeSetup(side: TeamSide, updater: (setup: TeamMatchSetup) => TeamMatchSetup): void {
    this.guardSetupChange(() => this.updateSetup(side, updater));
  }

  private updateLive(updater: (live: LiveMatchState) => LiveMatchState): void {
    this.stateSignal.update((s) => ({ ...s, live: updater(s.live) }));
  }
}
