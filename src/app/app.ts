import { Component, computed, inject, signal } from '@angular/core';
import { MatchStateService } from './services/match-state.service';
import { I18nService, Language, LANGUAGES } from './i18n/i18n.service';
import { TranslatePipe } from './i18n/translate.pipe';
import { ConfirmDialog } from './shared/confirm-dialog/confirm-dialog';
import { CompetitionTypeStep } from './steps/competition-type-step/competition-type-step';
import { LiveMatchStep } from './steps/live-match-step/live-match-step';
import { MatchSetupStep } from './steps/match-setup-step/match-setup-step';
import { MatchesCorrected } from './steps/matches-corrected/matches-corrected';
import { MatchesOverview } from './steps/matches-overview/matches-overview';
import { PlayOrderStep } from './steps/play-order-step/play-order-step';
import { TeamSetupStep } from './steps/team-setup-step/team-setup-step';

/**
 * Application shell: shows the wizard step matching S1-S8, the global reset
 * action, and the warning when the setup is changed while a match is in play.
 */
@Component({
  imports: [
    CompetitionTypeStep,
    TeamSetupStep,
    MatchSetupStep,
    MatchesOverview,
    MatchesCorrected,
    PlayOrderStep,
    LiveMatchStep,
    ConfirmDialog,
    TranslatePipe,
  ],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly matchState = inject(MatchStateService);
  private readonly i18n = inject(I18nService);

  /** Language switch in the header, so it is available on every page. */
  readonly languages = LANGUAGES;
  readonly language = this.i18n.language;

  readonly step = this.matchState.step;
  readonly resetConfirmOpen = signal(false);
  readonly matchInPlay = this.matchState.matchInPlay;
  readonly actionCount = computed(() => this.matchState.live().actions.length);
  readonly setupChangePending = this.matchState.setupChangePending;
  readonly setupRevision = this.matchState.setupRevision;

  setLanguage(language: Language): void {
    this.i18n.setLanguage(language);
  }

  backToMatch(): void {
    this.matchState.goToStep(9);
  }

  confirmSetupChange(): void {
    this.matchState.confirmSetupChange();
  }

  cancelSetupChange(): void {
    this.matchState.cancelSetupChange();
  }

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
