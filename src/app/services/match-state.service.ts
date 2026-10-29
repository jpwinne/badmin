import { Injectable, computed, effect, signal } from '@angular/core';
import { CompetitionType, Gender, StoredPlayer, TeamPlayer } from '../models/player.model';
import {
  DoublePair,
  GameEvent,
  LiveMatchState,
  MatchCategory,
  MatchState,
  MixedPair,
  TeamMatchSetup,
  TeamSide,
  TeamState,
  WizardStep,
} from '../models/match-state.model';
import { effectiveDoublePair, effectiveMixedPair, effectiveSingle } from './live-match';
import { fixDoublesOrder, fixMixedDoublesOrder, fixSinglesOrder } from './ranking-rules';

const STORAGE_KEY = 'badmin-match-state';

function emptySetup(): TeamMatchSetup {
  return {
    menDoubles: [0, 1, 2, 3].map(() => ({ player1Id: null, player2Id: null })),
    menSingles: [null, null, null, null],
    womenDoubles: [0, 1, 2, 3].map(() => ({ player1Id: null, player2Id: null })),
    womenSingles: [null, null, null, null],
    mixedDoubles: [0, 1].map(() => ({ maleId: null, femaleId: null })),
    completed: false,
  };
}

function emptyTeam(defaultName: string): TeamState {
  return {
    name: defaultName,
    players: [],
    playersCompleted: false,
    setup: emptySetup(),
    originalSetup: emptySetup(),
  };
}

function emptyLive(): LiveMatchState {
  return { playedOrder: [], injuries: [], replacements: [], history: [] };
}

function defaultState(): MatchState {
  return {
    step: 1,
    competitionType: null,
    homeTeam: emptyTeam('Home team'),
    awayTeam: emptyTeam('Away team'),
    live: emptyLive(),
  };
}

function teamKey(side: TeamSide): 'homeTeam' | 'awayTeam' {
  return side === 'home' ? 'homeTeam' : 'awayTeam';
}

function playedIndicesFor(live: LiveMatchState, category: MatchCategory): Set<number> {
  return new Set(live.playedOrder.filter((m) => m.category === category).map((m) => m.index));
}

/** Sorts only the unplayed slots (by original index) of a category, leaving played ones untouched. */
function rearrangeUnplayed<T>(
  raw: T[],
  effective: T[],
  playedIndices: Set<number>,
  sort: (filtered: T[]) => T[],
): T[] {
  const unplayedIndices = raw.map((_, i) => i).filter((i) => !playedIndices.has(i));
  const sorted = sort(unplayedIndices.map((i) => effective[i]));
  const result = [...raw];
  unplayedIndices.forEach((originalIdx, k) => (result[originalIdx] = sorted[k]));
  return result;
}

/**
 * Central, signal based application state. The whole state is persisted to
 * local storage on every change, so a page refresh never loses progress.
 */
@Injectable({ providedIn: 'root' })
export class MatchStateService {
  private readonly stateSignal = signal<MatchState>(this.load());

  readonly state = this.stateSignal.asReadonly();
  readonly step = computed(() => this.stateSignal().step);
  readonly competitionType = computed(() => this.stateSignal().competitionType);
  readonly homeTeam = computed(() => this.stateSignal().homeTeam);
  readonly awayTeam = computed(() => this.stateSignal().awayTeam);
  readonly live = computed(() => this.stateSignal().live);

  constructor() {
    effect(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stateSignal()));
      console.log(JSON.stringify(this.stateSignal(), null, 2));
    });
  }

  private load(): MatchState {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaultState();
    }
    try {
      return { ...defaultState(), ...(JSON.parse(raw) as MatchState) };
    } catch {
      return defaultState();
    }
  }

  // ----- S1: competition type -----------------------------------------

  /** Selecting a different competition type clears both rosters/setups (S1). */
  setCompetitionType(type: CompetitionType): void {
    this.stateSignal.update((s) => {
      if (s.competitionType === type) {
        return s;
      }
      return {
        ...s,
        competitionType: type,
        homeTeam: emptyTeam(s.homeTeam.name),
        awayTeam: emptyTeam(s.awayTeam.name),
      };
    });
  }

  continueFromStep1(): void {
    this.stateSignal.update((s) => (s.competitionType ? { ...s, step: 2 } : s));
  }

  /** Jumps back to any earlier, already visited step without discarding data (undo navigation). */
  goToStep(step: WizardStep): void {
    this.stateSignal.update((s) => ({ ...s, step }));
  }

  startMatch() {
    this.stateSignal.update((s) => ({
      ...s,
      step: 9,
      homeTeam: { ...s.homeTeam, originalSetup: s.homeTeam.setup },
      awayTeam: { ...s.awayTeam, originalSetup: s.awayTeam.setup },
    }));
  }

  resetAll(): void {
    this.stateSignal.set(defaultState());
  }

  // ----- S2 / S4: team name & roster ------------------------------------

  setTeamName(side: TeamSide, name: string): void {
    this.updateTeam(side, (team) => ({ ...team, name }));
  }

  addPlayer(side: TeamSide, player: StoredPlayer): void {
    const teamPlayer: TeamPlayer = { ...player, id: crypto.randomUUID() };
    this.updateTeam(side, (team) => ({ ...team, players: [...team.players, teamPlayer] }));
  }

  removePlayer(side: TeamSide, id: string): void {
    this.updateTeam(side, (team) => ({
      ...team,
      players: team.players.filter((p) => p.id !== id),
    }));
  }

  updatePlayer(side: TeamSide, id: string, changes: Partial<TeamPlayer>): void {
    this.updateTeam(side, (team) => ({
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
    this.updateSetup(side, (setup) => {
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
    this.updateSetup(side, (setup) => {
      const list = [...setup[category]];
      list[index] = playerId;
      return { ...setup, [category]: list };
    });
  }

  setMixedPair(side: TeamSide, index: number, pair: MixedPair): void {
    this.updateSetup(side, (setup) => {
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
    this.updateSetup(side, (setup) => {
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
    this.updateSetup(side, (setup) => {
      const list = [...setup[category]];
      newSlots.forEach((id, i) => (list[i] = id));
      return { ...setup, [category]: list };
    });
  }

  /** S3.4 "Fix order": bulk-replaces the mixed doubles with a re-ordered array. */
  setMixedDoublesOrder(side: TeamSide, newPairs: MixedPair[]): void {
    this.updateSetup(side, (setup) => {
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

  /**
   * S8.1: plays a match, bubbling it to the top of the played list. The ids
   * that actually played (after any live replacement) are snapshotted so
   * later injuries never retroactively change this match's display.
   */
  playMatch(category: MatchCategory, index: number): void {
    this.stateSignal.update((s) => {
      const record = {
        category,
        index,
        homeIds: this.effectiveIdsFor('home', category, index, s),
        awayIds: this.effectiveIdsFor('away', category, index, s),
      };
      return {
        ...s,
        live: {
          ...s.live,
          playedOrder: [record, ...s.live.playedOrder],
          history: [...s.live.history, { type: 'play', category, index }],
        },
      };
    });
  }

  /** S8.3: records a new injury; the popup only offers non-injured roster players. */
  addInjury(side: TeamSide, playerId: string): void {
    const injuryId = crypto.randomUUID();
    this.updateLive((live) => ({
      ...live,
      injuries: [...live.injuries, { id: injuryId, side, playerId }],
      history: [...live.history, { type: 'injury', injuryId }],
    }));
  }

  /** S8.3.2: sets (or clears, with `replacerId: null`) the chosen replacer for an injured player. */
  setReplacement(
    side: TeamSide,
    category: MatchCategory,
    index: number,
    injuredPlayerId: string,
    replacerId: string | null,
  ): void {
    this.updateLive((live) => {
      const replacements = [...live.replacements];
      const i = replacements.findIndex(
        (r) =>
          r.side === side &&
          r.category === category &&
          r.index === index &&
          r.injuredPlayerId === injuredPlayerId,
      );
      const record = { side, category, index, injuredPlayerId, replacerId };
      if (i >= 0) {
        replacements[i] = record;
      } else {
        replacements.push(record);
      }
      return { ...live, replacements };
    });
  }

  /** S8.3.2.2: re-sorts the still-unplayed slots of a doubles category by rank (undoable). */
  rearrangeDoubles(side: TeamSide, category: 'menDoubles' | 'womenDoubles'): void {
    this.stateSignal.update((s) => {
      const team = s[teamKey(side)];
      const rawPairs = team.setup[category];
      const playedIndices = playedIndicesFor(s.live, category);
      const effective = rawPairs.map((pair, i) =>
        effectiveDoublePair(side, category, i, pair, s.live.injuries, s.live.replacements),
      );
      const newPairs = rearrangeUnplayed(rawPairs, effective, playedIndices, (filtered) =>
        fixDoublesOrder(team.players, filtered),
      );
      const event: GameEvent = { type: 'rearrangeDoubles', side, category, previous: rawPairs };
      return this.withTeamAndHistory(s, side, { ...team.setup, [category]: newPairs }, event);
    });
  }

  /** S8.3.2.2: re-sorts the still-unplayed mixed-double slots by rank (undoable). */
  rearrangeMixedDoubles(side: TeamSide): void {
    this.stateSignal.update((s) => {
      const team = s[teamKey(side)];
      const rawPairs = team.setup.mixedDoubles;
      const playedIndices = playedIndicesFor(s.live, 'mixedDoubles');
      const allPlayers = [...team.players];
      const effective = rawPairs.map((pair, i) =>
        effectiveMixedPair(side, 'mixedDoubles', i, pair, s.live.injuries, s.live.replacements),
      );
      const newPairs = rearrangeUnplayed(rawPairs, effective, playedIndices, (filtered) =>
        fixMixedDoublesOrder(allPlayers, filtered),
      );
      const event: GameEvent = { type: 'rearrangeMixed', side, previous: rawPairs };
      return this.withTeamAndHistory(s, side, { ...team.setup, mixedDoubles: newPairs }, event);
    });
  }

  /** S8.3.2.3: re-sorts the still-unplayed slots of a singles category by rank (undoable). */
  rearrangeSingles(side: TeamSide, category: 'menSingles' | 'womenSingles'): void {
    this.stateSignal.update((s) => {
      const team = s[teamKey(side)];
      const rawSlots = team.setup[category];
      const playedIndices = playedIndicesFor(s.live, category);
      const effective = rawSlots.map((id, i) =>
        effectiveSingle(side, category, i, id, s.live.injuries, s.live.replacements),
      );
      const newSlots = rearrangeUnplayed(rawSlots, effective, playedIndices, (filtered) =>
        fixSinglesOrder(team.players, filtered),
      );
      const event: GameEvent = { type: 'rearrangeSingles', side, category, previous: rawSlots };
      return this.withTeamAndHistory(s, side, { ...team.setup, [category]: newSlots }, event);
    });
  }

  /**
   * S8.3.2.2 "join couple": merges the two left-over players of two
   * incomplete double/mixed slots into the better-ranked (lower index) one,
   * fully emptying the other (it becomes a forfeit).
   */
  joinCouple(
    side: TeamSide,
    category: 'menDoubles' | 'womenDoubles' | 'mixedDoubles',
    indexA: number,
    indexB: number,
  ): void {
    const keepIndex = Math.min(indexA, indexB);
    const mergeIndex = Math.max(indexA, indexB);
    this.stateSignal.update((s) => {
      const team = s[teamKey(side)];
      const list = [...team.setup[category]] as (DoublePair | MixedPair)[];
      const previousKeep = list[keepIndex];
      const previousMerge = list[mergeIndex];
      list[keepIndex] = this.mergePairs(side, category, keepIndex, mergeIndex, team, s.live);
      list[mergeIndex] =
        category === 'mixedDoubles'
          ? { maleId: null, femaleId: null }
          : { player1Id: null, player2Id: null };
      const event: GameEvent = {
        type: 'joinCouple',
        side,
        category,
        keepIndex,
        mergeIndex,
        previousKeep,
        previousMerge,
      };
      return this.withTeamAndHistory(s, side, { ...team.setup, [category]: list }, event);
    });
  }

  /** S8.2 / S8.4: reverses the single most recent action, whatever its type. */
  undoLast(): void {
    this.stateSignal.update((s) => {
      const last = s.live.history.at(-1);
      if (!last) {
        return s;
      }
      const history = s.live.history.slice(0, -1);
      if (last.type === 'play') {
        return { ...s, live: { ...s.live, playedOrder: s.live.playedOrder.slice(1), history } };
      }
      if (last.type === 'injury') {
        return this.undoInjury(s, last.injuryId, history);
      }
      if (last.type === 'rearrangeDoubles' || last.type === 'rearrangeSingles') {
        const team = s[teamKey(last.side)];
        const setup = { ...team.setup, [last.category]: last.previous };
        return { ...s, [teamKey(last.side)]: { ...team, setup }, live: { ...s.live, history } };
      }
      if (last.type === 'rearrangeMixed') {
        const team = s[teamKey(last.side)];
        const setup = { ...team.setup, mixedDoubles: last.previous };
        return { ...s, [teamKey(last.side)]: { ...team, setup }, live: { ...s.live, history } };
      }
      const team = s[teamKey(last.side)];
      const list = [...team.setup[last.category]] as (DoublePair | MixedPair)[];
      list[last.keepIndex] = last.previousKeep;
      list[last.mergeIndex] = last.previousMerge;
      const setup = { ...team.setup, [last.category]: list };
      return { ...s, [teamKey(last.side)]: { ...team, setup }, live: { ...s.live, history } };
    });
  }

  // ----- private helpers --------------------------------------------------

  /** S8.1: resolves the ids that actually play a slot right now (snapshotted when played). */
  private effectiveIdsFor(
    side: TeamSide,
    category: MatchCategory,
    index: number,
    s: MatchState,
  ): (string | null)[] {
    const team = s[teamKey(side)];
    const { injuries, replacements } = s.live;
    if (category === 'mixedDoubles') {
      const pair = effectiveMixedPair(
        side,
        category,
        index,
        team.setup.mixedDoubles[index],
        injuries,
        replacements,
      );
      return [pair.maleId, pair.femaleId];
    }
    if (category === 'menDoubles' || category === 'womenDoubles') {
      const pair = effectiveDoublePair(
        side,
        category,
        index,
        team.setup[category][index],
        injuries,
        replacements,
      );
      return [pair.player1Id, pair.player2Id];
    }
    return [
      effectiveSingle(side, category, index, team.setup[category][index], injuries, replacements),
    ];
  }

  private updateTeam(side: TeamSide, updater: (team: TeamState) => TeamState): void {
    const key = side === 'home' ? 'homeTeam' : 'awayTeam';
    this.stateSignal.update((s) => ({ ...s, [key]: updater(s[key]) }));
  }

  private updateSetup(side: TeamSide, updater: (setup: TeamMatchSetup) => TeamMatchSetup): void {
    this.updateTeam(side, (team) => ({ ...team, setup: updater(team.setup) }));
  }

  private updateLive(updater: (live: LiveMatchState) => LiveMatchState): void {
    this.stateSignal.update((s) => ({ ...s, live: updater(s.live) }));
  }

  /** Writes a category's new setup for one side and appends a history entry, in one state update. */
  private withTeamAndHistory(
    s: MatchState,
    side: TeamSide,
    setup: TeamMatchSetup,
    event: GameEvent,
  ): MatchState {
    const team = s[teamKey(side)];
    return {
      ...s,
      [teamKey(side)]: { ...team, setup },
      live: { ...s.live, history: [...s.live.history, event] },
    };
  }

  /** S8.3.2.2 "join couple": combines the two incomplete slots' surviving players into one pair. */
  private mergePairs(
    side: TeamSide,
    category: 'menDoubles' | 'womenDoubles' | 'mixedDoubles',
    keepIndex: number,
    mergeIndex: number,
    team: TeamState,
    live: LiveMatchState,
  ): DoublePair | MixedPair {
    if (category === 'mixedDoubles') {
      const keep = effectiveMixedPair(
        side,
        category,
        keepIndex,
        team.setup.mixedDoubles[keepIndex],
        live.injuries,
        live.replacements,
      );
      const merge = effectiveMixedPair(
        side,
        category,
        mergeIndex,
        team.setup.mixedDoubles[mergeIndex],
        live.injuries,
        live.replacements,
      );
      return { maleId: keep.maleId ?? merge.maleId, femaleId: keep.femaleId ?? merge.femaleId };
    }
    const keep = effectiveDoublePair(
      side,
      category,
      keepIndex,
      team.setup[category][keepIndex],
      live.injuries,
      live.replacements,
    );
    const merge = effectiveDoublePair(
      side,
      category,
      mergeIndex,
      team.setup[category][mergeIndex],
      live.injuries,
      live.replacements,
    );
    return {
      player1Id: keep.player1Id ?? keep.player2Id,
      player2Id: merge.player1Id ?? merge.player2Id,
    };
  }

  /** S8.4: undoes an injury, cascading to remove any replacement chosen under it. */
  private undoInjury(s: MatchState, injuryId: string, history: GameEvent[]): MatchState {
    const removed = s.live.injuries.find((i) => i.id === injuryId);
    const injuries = s.live.injuries.filter((i) => i.id !== injuryId);
    const replacements = removed
      ? s.live.replacements.filter(
          (r) => !(r.side === removed.side && r.injuredPlayerId === removed.playerId),
        )
      : s.live.replacements;
    return { ...s, live: { ...s.live, injuries, replacements, history } };
  }
}
