import { Component, inject, signal } from '@angular/core';
import { MatchStateService } from './services/match-state.service';
import { ConfirmDialog } from './shared/confirm-dialog/confirm-dialog';
import { CompetitionTypeStep } from './steps/competition-type-step/competition-type-step';
import { MatchPlayPlaceholder } from './steps/match-play-placeholder/match-play-placeholder';
import { MatchSetupStep } from './steps/match-setup-step/match-setup-step';
import { MatchesCorrected } from './steps/matches-corrected/matches-corrected';
import { MatchesOverview } from './steps/matches-overview/matches-overview';
import { TeamSetupStep } from './steps/team-setup-step/team-setup-step';

/** Application shell: shows the wizard step matching S1-S6+ and the global reset action. */
@Component({
  imports: [
    CompetitionTypeStep,
    TeamSetupStep,
    MatchSetupStep,
    MatchesOverview,
    MatchesCorrected,
    MatchPlayPlaceholder,
    ConfirmDialog,
  ],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly matchState = inject(MatchStateService);

  readonly step = this.matchState.step;
  readonly resetConfirmOpen = signal(false);

  openResetConfirm(): void {
    this.resetConfirmOpen.set(true);
  }

  confirmReset(): void {
    this.matchState.resetAll();
    this.resetConfirmOpen.set(false);
  }

  cancelReset(): void {
    this.resetConfirmOpen.set(false);
  }
}
