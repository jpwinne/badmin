import { Component, computed, inject } from '@angular/core';
import { TranslationKey } from '../../i18n/message';
import { TeamNamePipe, TranslatePipe } from '../../i18n/translate.pipe';
import { formatEncounterDate } from '../../services/import-plan';
import { MatchStateService } from '../../services/match-state.service';
import { parallelDoublesRows, ParallelVerdict } from '../../services/parallel-play';

const VERDICT_TEXT: Record<ParallelVerdict, TranslationKey> = {
  yes: 'future.yes',
  no: 'future.no',
  unknown: 'future.unknown',
};

/**
 * Future match preview (step 10): an imported match that has not started yet.
 * badman.app exposes its line-ups, but they are never shown: per team on its
 * own, only which two doubles could be played at the same time (men or women
 * competitions only).
 */
@Component({
  imports: [TranslatePipe, TeamNamePipe],
  selector: 'app-future-match-step',
  styleUrl: './future-match-step.css',
  templateUrl: './future-match-step.html',
})
export class FutureMatchStep {
  private readonly matchState = inject(MatchStateService);

  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;
  readonly startText = computed(() => formatEncounterDate(this.matchState.state().startTime));
  readonly isMixed = computed(() => this.matchState.competitionType() === 'mixed');
  readonly verdictText = VERDICT_TEXT;

  readonly rows = computed(() =>
    parallelDoublesRows(
      this.matchState.competitionType(),
      this.homeTeam().setup,
      this.awayTeam().setup,
    ),
  );

  back(): void {
    this.matchState.goToStep(1);
  }
}
