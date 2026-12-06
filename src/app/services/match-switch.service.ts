import { inject, Injectable, signal } from '@angular/core';
import { MatchState, WizardStep } from '../models/match-state.model';
import { Message, msg } from '../i18n/message';
import { fetchBadman, teamEncountersRequest } from './badman-api';
import { BadmanRefreshService } from './badman-refresh.service';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan, ImportPlan } from './import-plan';
import { currentTime, isFutureStart } from './current-time';
import { LeaderMatch } from './leader-matches.service';
import { MatchStateService } from './match-state.service';
import { ParkedMatchesService } from './parked-matches.service';
import { PlayerStorageService } from './player-storage.service';

/**
 * S1.7: switching between the matches a game leader follows. The active badman
 * match is parked with everything recorded; the chosen match comes back from
 * the parking (and is refreshed from badman.app: new scores and played
 * matches, injuries kept) or, when not opened before, is imported.
 */
@Injectable({ providedIn: 'root' })
export class MatchSwitchService {
  private readonly matchState = inject(MatchStateService);
  private readonly parked = inject(ParkedMatchesService);
  private readonly playerStorage = inject(PlayerStorageService);
  private readonly refresher = inject(BadmanRefreshService);

  readonly switching = signal(false);
  readonly error = signal<Message | null>(null);

  /** The id of the active badman match, if any. */
  currentId(): string | null {
    return this.matchState.state().badman?.encounterId ?? null;
  }

  /** True when the active match has data but cannot be parked (not imported from badman.app). */
  wouldLoseCurrent(): boolean {
    const s = this.matchState.state();
    return !s.badman && (s.homeTeam.players.length > 0 || s.awayTeam.players.length > 0);
  }

  /** Resolves true when the switch is done. */
  async switchTo(match: LeaderMatch, fetchFn: typeof fetch = fetch): Promise<boolean> {
    if (this.switching() || match.id === this.currentId()) return false;
    this.switching.set(true);
    this.error.set(null);
    try {
      if (this.parked.has(match.id)) {
        this.parked.park(this.matchState.state());
        this.matchState.replaceState(this.parked.take(match.id)!);
        await this.refresher.refresh(fetchFn);
      } else {
        // Load first: when badman.app cannot be reached, the active match stays.
        const plan = await this.loadPlan(match, fetchFn);
        this.parked.park(this.matchState.state());
        this.savePlayers(plan);
        this.matchState.replaceWithImport(plan);
      }
      return true;
    } catch (e) {
      this.error.set(msg(e instanceof NotFound ? 'app.refreshNotFound' : 'import.errNetwork'));
      return false;
    } finally {
      this.switching.set(false);
    }
  }

  /**
   * S1.5: opens a match of the game leader from S1: the active one is refreshed,
   * another one is switched to (restored or imported). A match that was left
   * on S1 continues where its setup or play stands (see resumeStep).
   */
  async open(match: LeaderMatch, fetchFn: typeof fetch = fetch): Promise<boolean> {
    if (match.id !== this.currentId()) {
      if (!(await this.switchTo(match, fetchFn))) return false;
    } else {
      if (this.switching()) return false;
      this.switching.set(true);
      try {
        await this.refresher.refresh(fetchFn);
      } finally {
        this.switching.set(false);
      }
    }
    const state = this.matchState.state();
    if (state.step === 1) this.matchState.goToStep(resumeStep(state));
    return true;
  }

  /**
   * S1.1 / S1.7: applies an import from the S1 popup. Its players go to the
   * library; an active badman match (another one) is parked instead of erased.
   */
  importPlan(plan: ImportPlan): void {
    this.savePlayers(plan);
    const current = this.currentId();
    if (plan.badman && current && current !== plan.badman.encounterId) {
      this.parked.park(this.matchState.state());
      this.matchState.replaceWithImport(plan);
    } else {
      this.matchState.importMatch(plan);
    }
  }

  /** Imported players go to the library (by id), so they can be loaded again later. */
  private savePlayers(plan: ImportPlan): void {
    [...plan.home.players, ...plan.away.players].forEach((p) => this.playerStorage.save(p));
  }

  /** As the import popup does: the season of both teams, so reserves are known too. */
  private async loadPlan(match: LeaderMatch, fetchFn: typeof fetch): Promise<ImportPlan> {
    const data = parseCompetitionData(
      await fetchBadman(teamEncountersRequest(match.teamIds), fetchFn),
    );
    const encounter = data.encounters.find((e) => e.id === match.id);
    if (!encounter) throw new NotFound();
    return { ...buildImportPlan(data, encounter), badman: { encounterId: match.id } };
  }
}

class NotFound extends Error {}

/**
 * S1.5: where an opened match continues: its preview (not started yet), its
 * live play, its overview or its rosters.
 */
export function resumeStep(s: MatchState): WizardStep {
  if (isFutureStart(s.startTime, currentTime())) return 10;
  if (s.live.actions.length > 0) return 9;
  if (s.homeTeam.setup.completed && s.awayTeam.setup.completed) return 6;
  return 2;
}
