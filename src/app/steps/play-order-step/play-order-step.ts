import { Component, computed, inject } from '@angular/core';
import { TeamNamePipe, TranslatePipe } from '../../i18n/translate.pipe';
import { Message } from '../../i18n/message';
import { MatchStateService } from '../../services/match-state.service';
import { proposePlayOrder, proposePlayOrderShortMsg } from '../../services/play-order';
import { correctedAwaySetup } from '../../services/match-verification';

/** S7: shows the suggested play order once both team setups are finalised. */
@Component({
  imports: [TranslatePipe, TeamNamePipe],
  selector: 'app-play-order-step',
  styleUrl: './play-order-step.css',
  templateUrl: './play-order-step.html',
})
export class PlayOrderStep {
  private readonly matchState = inject(MatchStateService);

  readonly competitionType = this.matchState.competitionType;
  readonly homeTeam = this.matchState.homeTeam;
  readonly awayTeam = this.matchState.awayTeam;

  /** Uses the same S6.1-corrected away setup (if a fix was needed) that will actually be played. */
  private readonly effectiveAwayTeam = computed(() => {
    const away = this.awayTeam();
    const setup = correctedAwaySetup(this.homeTeam().setup, away.setup, this.competitionType());
    return setup === away.setup ? away : { ...away, setup };
  });

  readonly rows = computed(() =>
    proposePlayOrder(this.competitionType(), this.homeTeam(), this.effectiveAwayTeam()),
  );

  back(): void {
    this.matchState.goToStep(6);
  }

  beginPlay(): void {
    this.matchState.startMatch();
  }

  proposedPlayOrderMsg(): Message {
    return proposePlayOrderShortMsg(
      this.competitionType(),
      this.homeTeam(),
      this.effectiveAwayTeam(),
    );
  }
}
