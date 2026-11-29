import { computed, inject, Injectable, signal } from '@angular/core';
import { Message, msg } from '../i18n/message';
import { encounterRequest, fetchBadman } from './badman-api';
import { parseCompetitionData } from './competition-import';
import { buildImportPlan, withKnownPlayers } from './import-plan';
import { MatchStateService } from './match-state.service';

/**
 * S1.4: "refresh from badman": loads only the imported encounter again from
 * badman.app (by its id) and hands the new scores and played games to the match state
 * (`applyBadmanRefresh`), which keeps every action already recorded.
 */
@Injectable({ providedIn: 'root' })
export class BadmanRefreshService {
  private readonly matchState = inject(MatchStateService);

  readonly available = computed(() => !!this.matchState.state().badman);
  readonly refreshing = signal(false);
  private readonly lastResult = signal<{ encounterId: string; message: Message } | null>(null);
  /** What the last refresh of the current match did (or why it failed). */
  readonly result = computed(() => {
    const last = this.lastResult();
    return last && last.encounterId === this.matchState.state().badman?.encounterId
      ? last.message
      : null;
  });

  async refresh(fetchFn: typeof fetch = fetch): Promise<void> {
    const link = this.matchState.state().badman;
    if (!link || this.refreshing()) return;
    this.refreshing.set(true);
    this.lastResult.set(null);
    const report = (message: Message) =>
      this.lastResult.set({ encounterId: link.encounterId, message });
    try {
      const answer = await fetchBadman(encounterRequest(link.encounterId), fetchFn);
      // Another match may have been imported meanwhile: then this answer is stale.
      if (this.matchState.state().badman?.encounterId !== link.encounterId) return;
      const state = this.matchState.state();
      const known = [...state.homeTeam.players, ...state.awayTeam.players];
      const data = withKnownPlayers(parseCompetitionData(answer), known);
      const encounter = data.encounters.find((e) => e.id === link.encounterId);
      if (!encounter) {
        report(msg('app.refreshNotFound'));
        return;
      }
      const added = this.matchState.applyBadmanRefresh(buildImportPlan(data, encounter));
      report(added ? msg('app.refreshNew', { count: added }) : msg('app.refreshNone'));
    } catch {
      report(msg('app.refreshFailed'));
    } finally {
      this.refreshing.set(false);
    }
  }
}
