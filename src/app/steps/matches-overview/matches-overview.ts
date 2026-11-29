import { Component, computed, inject } from '@angular/core';
import { TeamNamePipe, TranslatePipe } from '../../i18n/translate.pipe';
import { MatchStateService } from '../../services/match-state.service';
import { buildMatchRows } from '../../services/match-rows';
import { scoreText } from '../../services/match-scores';
import { ScoreDisplayService } from '../../services/score-display.service';
import { verifyMatchSetup } from '../../services/match-verification';

/** S6: read-only overview of all 8 labelled matches, combining both teams' setups. */
@Component({
  imports: [TranslatePipe, TeamNamePipe],
  selector: 'app-matches-overview',
  styleUrl: './matches-overview.css',
  templateUrl: './matches-overview.html',
})
export class MatchesOverview {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;

  private readonly scoresHidden = inject(ScoreDisplayService).hidden;

  /** S6 rows, with the set scores of imported games (S1.3) unless hidden. */
  readonly rows = computed(() =>
    buildMatchRows(this.competitionType(), this.homeTeam(), this.awayTeam()).map((row) => ({
      ...row,
      score: this.scoresHidden()
        ? null
        : scoreText(this.matchState.scores(), row.ref, row.homeIds, row.awayIds),
    })),
  );

  /** S6.1: detect identical home/away double match-ups before allowing play to start. */
  readonly verification = computed(() =>
    verifyMatchSetup(this.homeTeam().setup, this.awayTeam().setup, this.competitionType()),
  );

  back(): void {
    this.matchState.goToStep(5);
  }

  /** S6.1: navigate to S6.2, which recomputes and displays the corrected matches. */
  fixIdenticalMatches(): void {
    this.matchState.goToStep(7);
  }

  startMatch(): void {
    this.matchState.goToStep(8);
  }
}
