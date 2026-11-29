import { Component, computed, inject } from '@angular/core';
import { TeamNamePipe, TranslatePipe } from '../../i18n/translate.pipe';
import { MatchStateService } from '../../services/match-state.service';
import { buildMatchRows } from '../../services/match-rows';
import { verifyMatchSetup } from '../../services/match-verification';

/** S6.2: shows the corrected match-up after 'Fix identical matches' was applied on S6. */
@Component({
  imports: [TranslatePipe, TeamNamePipe],
  selector: 'app-matches-corrected',
  styleUrl: './matches-corrected.css',
  templateUrl: './matches-corrected.html',
})
export class MatchesCorrected {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;

  /** Recomputed fresh each time: deterministic given the same (unchanged) team setups. */
  readonly verification = computed(() =>
    verifyMatchSetup(this.homeTeam().setup, this.awayTeam().setup, this.competitionType()),
  );

  readonly rows = computed(() => {
    const result = this.verification();
    const away = this.awayTeam();
    if (!result.hasConflict || !result.category || !result.correctedAwayPairs) {
      return buildMatchRows(this.competitionType(), this.homeTeam(), away);
    }
    const correctedAway = {
      ...away,
      setup: { ...away.setup, [result.category]: result.correctedAwayPairs },
    };
    return buildMatchRows(this.competitionType(), this.homeTeam(), correctedAway);
  });

  back(): void {
    this.matchState.goToStep(6);
  }

  startMatch(): void {
    this.matchState.goToStep(8);
  }
}
