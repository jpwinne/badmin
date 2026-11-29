import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { CompetitionType } from '../models/player.model';
import { fetchBadman, leaderDayMatchesRequest } from './badman-api';
import { parseCompetitionData } from './competition-import';
import { GameLeaderService } from './game-leader.service';
import { MatchDayService } from './match-day.service';
import { competitionTypeOf, formatEncounterDate } from './import-plan';
import { ParkedMatchesService } from './parked-matches.service';

/** S1.7: one match the chosen game leader leads today. */
export interface LeaderMatch {
  id: string;
  date: string;
  home: string;
  away: string;
  teamIds: string[];
  type: CompetitionType;
}

/**
 * S1.7: the matches of the chosen game leader on the match day (S1.8), loaded
 * when the app starts and when another leader or day is chosen. With 2 or more, the header shows
 * "switch game". Parked matches of other days are dropped once known.
 */
@Injectable({ providedIn: 'root' })
export class LeaderMatchesService {
  private readonly gameLeader = inject(GameLeaderService).leader;
  private readonly parked = inject(ParkedMatchesService);
  private readonly matchDay = inject(MatchDayService);

  readonly matches = signal<LeaderMatch[]>([]);
  readonly loading = signal(false);
  /** The last load failed (offline, badman.app down). */
  readonly failed = signal(false);
  private generation = 0;

  constructor() {
    effect(() => {
      const leader = this.gameLeader();
      this.matchDay.day(); // S1.8: also reload for another match day
      untracked(() => void this.load(leader?.id ?? null));
    });
  }

  async load(leaderId: string | null, fetchFn: typeof fetch = fetch): Promise<void> {
    const generation = ++this.generation;
    this.matches.set([]);
    this.failed.set(false);
    this.loading.set(!!leaderId);
    if (!leaderId) return;
    try {
      const day = this.matchDay.day();
      const answer = await fetchBadman(leaderDayMatchesRequest(day, leaderId), fetchFn);
      if (generation !== this.generation) return;
      const matches = parseCompetitionData(answer).encounters.map((e) => ({
        id: e.id,
        date: formatEncounterDate(e.date),
        home: e.home.name,
        away: e.away.name,
        teamIds: [e.home.id, e.away.id].filter((id): id is string => !!id),
        type: competitionTypeOf(e),
      }));
      this.matches.set(matches);
      // Only today's list tells which parked matches are old (S1.7).
      if (this.matchDay.isToday()) this.parked.prune(matches.map((m) => m.id));
    } catch {
      // Offline or badman.app down: no switch button, nothing pruned.
      if (generation === this.generation) this.failed.set(true);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  /** Loads the matches of the chosen leader again (e.g. after a failure). */
  reload(): Promise<void> {
    return this.load(this.gameLeader()?.id ?? null);
  }
}
