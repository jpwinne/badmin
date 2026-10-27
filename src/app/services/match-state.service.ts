import { Injectable, computed, effect, signal } from '@angular/core';
import { CompetitionType, Gender, StoredPlayer, TeamPlayer } from '../models/player.model';
import {
  DoublePair,
  MatchState,
  MixedPair,
  TeamMatchSetup,
  TeamState,
  WizardStep,
} from '../models/match-state.model';

const STORAGE_KEY = 'badmin-match-state';
type TeamSide = 'home' | 'away';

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
  return { name: defaultName, players: [], playersCompleted: false, setup: emptySetup() };
}

function defaultState(): MatchState {
  return {
    step: 1,
    competitionType: null,
    homeTeam: emptyTeam('Home team'),
    awayTeam: emptyTeam('Away team'),
  };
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

  constructor() {
    effect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stateSignal())));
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

  // ----- private helpers --------------------------------------------------

  private updateTeam(side: TeamSide, updater: (team: TeamState) => TeamState): void {
    const key = side === 'home' ? 'homeTeam' : 'awayTeam';
    this.stateSignal.update((s) => ({ ...s, [key]: updater(s[key]) }));
  }

  private updateSetup(side: TeamSide, updater: (setup: TeamMatchSetup) => TeamMatchSetup): void {
    this.updateTeam(side, (team) => ({ ...team, setup: updater(team.setup) }));
  }
}
